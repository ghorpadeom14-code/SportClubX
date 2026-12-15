from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from secrets import token_urlsafe
from threading import Barrier
from types import SimpleNamespace

from django.contrib.auth.models import Group
from django.core.cache import cache
from django.db import close_old_connections, connections
from django.test import Client, TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from rest_framework.exceptions import AuthenticationFailed
from rest_framework_simplejwt.backends import TokenBackend
from rest_framework_simplejwt.settings import api_settings
from rest_framework_simplejwt.token_blacklist.models import BlacklistedToken
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from .api_common import ADMIN_GROUP
from .jwt_tokens import REFRESH_COOKIE, rotate
from .models import Member, User


class JwtAuthenticationTests(TestCase):
    base = "/api/v1/auth/"
    email = "member@example.com"
    password = "test-valid-password"

    def setUp(self):
        cache.clear()
        self.user = User.objects.create_user(email=self.email, password=self.password)
        Member.objects.create(user=self.user, display_name="Member")
        self.client = Client(enforce_csrf_checks=True)

    def post(self, resource, data=None, *, csrf=True, client=None, **headers):
        client = client or self.client
        if csrf:
            client.get(self.base + "csrf/")
            headers["HTTP_X_CSRFTOKEN"] = client.cookies["csrftoken"].value
        return client.post(self.base + resource + "/", data or {}, content_type="application/json", **headers)

    def sign_in(self):
        result = self.post("login", {"email": self.email, "password": self.password})
        self.assertEqual(result.status_code, 200, result.content)
        return result

    def access_request(self, token, path="auth/session/"):
        return Client().get("/api/v1/" + path, HTTP_AUTHORIZATION="Bearer " + str(token))

    @override_settings(SESSION_COOKIE_SECURE=True)
    def test_login_access_and_cookie_and_session_compatibility(self):
        response = self.sign_in()
        data = response.json()
        self.assertEqual(data["portals"], ["member"])
        self.assertNotIn("refresh", data)
        access = AccessToken(data["access"])
        cookie = response.cookies[REFRESH_COOKIE]
        refresh = RefreshToken(cookie.value)
        self.assertEqual(access["exp"] - access["iat"], 900)
        self.assertEqual(refresh["exp"] - refresh["iat"], 604800)
        self.assertEqual(cookie["max-age"], 604800)
        self.assertTrue(cookie["httponly"])
        self.assertTrue(cookie["secure"])
        self.assertEqual(cookie["samesite"], "Lax")
        self.assertEqual(cookie["path"], "/api/v1/auth/")
        self.assertFalse(cookie["domain"])
        self.assertEqual(response.headers["Cache-Control"], "no-store")
        self.assertEqual(self.access_request(access).json()["userId"], str(self.user.pk))
        self.assertEqual(self.client.get(self.base + "session/").json()["userId"], str(self.user.pk))

    def test_wrong_password_and_inactive_user_cannot_obtain_tokens(self):
        self.assertEqual(self.post("login", {"email": self.email, "password": "wrong"}).status_code, 401)
        self.user.is_active = False
        self.user.save(update_fields=["is_active"])
        result = self.post("login", {"email": self.email, "password": self.password})
        self.assertEqual(result.status_code, 401)
        self.assertNotIn(REFRESH_COOKIE, result.cookies)

    def test_access_rejects_expiry_type_signature_and_malformed_tokens(self):
        response = self.sign_in()
        access = AccessToken(response.json()["access"])
        invalid_signature = TokenBackend("HS256", signing_key=token_urlsafe(64), issuer=api_settings.ISSUER).encode(access.payload)
        access.set_exp(lifetime=timedelta(seconds=-1))
        for invalid in [access, response.cookies[REFRESH_COOKIE].value, invalid_signature, "not-a-token"]:
            with self.subTest(kind=type(invalid).__name__):
                self.assertEqual(self.access_request(invalid).status_code, 401)

    def test_refresh_rotation_rejects_reuse_and_works_without_session(self):
        self.sign_in()
        old = self.client.cookies[REFRESH_COOKIE].value
        refresh_only = Client(enforce_csrf_checks=True)
        refresh_only.cookies[REFRESH_COOKIE] = old
        rotated = self.post("refresh", client=refresh_only)
        self.assertEqual(rotated.status_code, 200, rotated.content)
        self.assertNotIn("refresh", rotated.json())
        current = rotated.cookies[REFRESH_COOKIE].value
        self.assertNotEqual(old, current)
        self.assertTrue(BlacklistedToken.objects.filter(token__jti=RefreshToken(old, verify=False)["jti"]).exists())
        self.assertEqual(self.access_request(rotated.json()["access"]).status_code, 200)
        refresh_only.cookies[REFRESH_COOKIE] = old
        self.assertEqual(self.post("refresh", client=refresh_only).status_code, 401)
        refresh_only.cookies[REFRESH_COOKIE] = current
        self.assertEqual(self.post("refresh", client=refresh_only).status_code, 200)

    def test_bad_refresh_tokens_are_rejected(self):
        self.assertEqual(self.post("refresh").status_code, 401)
        result = self.sign_in()
        expired = RefreshToken(result.cookies[REFRESH_COOKIE].value)
        invalid_signature = TokenBackend("HS256", signing_key=token_urlsafe(64), issuer=api_settings.ISSUER).encode(expired.payload)
        expired.set_exp(lifetime=timedelta(seconds=-1))
        for invalid in [expired, result.json()["access"], invalid_signature, "not-a-token"]:
            with self.subTest(kind=type(invalid).__name__):
                self.client.cookies[REFRESH_COOKIE] = str(invalid)
                self.assertEqual(self.post("refresh").status_code, 401)

    def test_disabled_user_and_password_change_revoke_token_use(self):
        for disable in (False, True):
            with self.subTest(disable=disable):
                access = self.sign_in().json()["access"]
                if disable:
                    self.user.is_active = False
                else:
                    self.password = "replacement-password"
                    self.user.set_password(self.password)
                self.user.save()
                self.assertEqual(self.access_request(access).status_code, 401)
                self.assertEqual(self.post("refresh").status_code, 401)

    def test_logout_needs_csrf_even_with_bearer_and_revokes_refresh(self):
        response = self.sign_in()
        access = response.json()["access"]
        old = response.cookies[REFRESH_COOKIE].value
        for resource in ("refresh", "logout"):
            self.assertEqual(self.post(resource, csrf=False, HTTP_AUTHORIZATION="Bearer " + access).status_code, 403)

        result = self.post("logout")
        self.assertEqual(result.status_code, 204)
        self.assertEqual(result.cookies[REFRESH_COOKIE]["max-age"], 0)
        self.assertEqual(self.client.get(self.base + "session/").status_code, 401)
        self.client.cookies[REFRESH_COOKIE] = old
        self.assertEqual(self.post("refresh").status_code, 401)
        self.assertEqual(self.access_request(access).status_code, 200)
        self.assertEqual(self.post("logout").status_code, 204)

    def test_new_login_replaces_browser_refresh_credential(self):
        old = self.sign_in().cookies[REFRESH_COOKIE].value
        self.sign_in()
        self.client.cookies[REFRESH_COOKIE] = old
        self.assertEqual(self.post("refresh").status_code, 401)

    def test_member_and_admin_permissions_read_current_groups(self):
        access = self.sign_in().json()["access"]
        self.assertEqual(Client().get("/api/v1/admin/dashboard/").status_code, 401)
        self.assertEqual(self.access_request(access, "member/profile/").status_code, 200)
        self.assertEqual(self.access_request(access, "admin/dashboard/").status_code, 403)
        self.user.groups.add(Group.objects.create(name=ADMIN_GROUP))
        self.assertEqual(self.access_request(access, "admin/dashboard/").status_code, 200)
        self.user.groups.clear()
        self.assertEqual(self.access_request(access, "admin/dashboard/").status_code, 403)


class JwtRefreshConcurrencyTests(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_only_one_concurrent_refresh_succeeds(self):
        user = User.objects.create_user(email="concurrency@example.com")
        refresh = str(RefreshToken.for_user(user))
        ready = Barrier(2)

        def refresh_in_connection():
            close_old_connections()
            try:
                ready.wait(timeout=5)
                rotate(SimpleNamespace(COOKIES={REFRESH_COOKIE: refresh}))
                return 200
            except AuthenticationFailed:
                return 401
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            results = list(pool.map(lambda _: refresh_in_connection(), range(2)))
        self.assertCountEqual(results, [200, 401])
