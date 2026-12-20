from datetime import timedelta
from hashlib import sha256
from time import time
from unittest.mock import patch

from django.contrib.admin.models import LogEntry
from django.contrib.sessions.models import Session
from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from .google_auth import exchange_identity
from .models import User
from .test_admin_access import ACCESS_URL, AccessRequests


PATH = "/api/v1/account/password/setup/"
CLIENT_ID = "google-password-fixture.apps.googleusercontent.com"
PASSWORD = "Fixture-only-password-73!"


@override_settings(GOOGLE_AUTH_ENABLED=True, GOOGLE_PASSWORD_SETUP_ENABLED=True, GOOGLE_CLIENT_ID=CLIENT_ID)
class GooglePasswordSetupTests(AccessRequests, TestCase):
    def setUp(self):
        self.initialize_access()
        self.google_user = exchange_identity(
            {"provider": "google", "subject_digest": sha256(b"google-fixture").hexdigest()},
            "google-account@example.invalid", "Google Member",
        )
        self.client = self.browser(self.google_user)

    def begin(self, client=None):
        response = self.write(client or self.client, "post", PATH, {})
        self.assertEqual(response.status_code, 200)
        return response.json()

    def finish(self, challenge, *, client=None, **overrides):
        body = {"challengeId": challenge["challengeId"], "credential": "fixture-google-token",
                "password": PASSWORD, "confirmation": PASSWORD}
        return self.write(client or self.client, "put", PATH, body | overrides)

    def claims(self, challenge, **overrides):
        now = int(time())
        return {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "exp": now + 300,
                "email_verified": True, "sub": "google-fixture", "email": self.google_user.email,
                "auth_time": now, "nonce": challenge["nonce"]} | overrides

    def test_google_club_admin_can_enroll_then_be_promoted_without_new_account(self):
        owner = self.browser(self.owner)
        self.assertEqual(self.change(owner, self.google_user, "admin").status_code, 200)
        blocked = self.challenge(owner, self.google_user, "manager")
        self.assertEqual(blocked.json()["code"], "manager_password_required")
        row = next(row for row in owner.get(ACCESS_URL).json() if row["id"] == str(self.google_user.pk))
        self.assertEqual(row["promotionBlocker"], "password_required")
        self.assertIn("account.setup_password", self.client.get("/api/v1/auth/session/").json()["capabilities"])
        original_count = User.objects.count()
        old_token = str(RefreshToken.for_user(self.google_user).access_token)
        challenge = self.begin()
        with patch("apps.club.google_auth.id_token.verify_oauth2_token", return_value=self.claims(challenge)):
            self.assertEqual(self.write(self.client, "post", "/api/v1/auth/google/",
                             {"credential": "fixture-google-token"}).status_code, 401)
            result = self.finish(challenge)
        self.assertEqual(result.status_code, 200)
        self.assertNotIn("account.setup_password", result.json()["capabilities"])
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/auth/session/", HTTP_AUTHORIZATION=f"Bearer {old_token}").status_code, 401)
        self.google_user.refresh_from_db()
        self.assertTrue(self.google_user.check_password(PASSWORD))
        self.assertEqual(User.objects.count(), original_count)
        self.assertTrue(self.google_user.external_identities.filter(provider="google").exists())
        self.assertEqual(LogEntry.objects.filter(user=self.google_user, change_message__contains="Password set").count(), 1)
        self.assertEqual(self.finish(challenge).status_code, 403)
        self.assertEqual(self.change(owner, self.google_user, "manager").status_code, 200)
        self.assertTrue(self.authority.managers.filter(pk=self.google_user.pk).exists())

    def test_jwt_alone_or_missing_csrf_cannot_start_or_complete_setup(self):
        jwt_only = Client(enforce_csrf_checks=True)
        jwt_only.get("/api/v1/auth/csrf/")
        token = str(RefreshToken.for_user(self.google_user).access_token)
        challenge = self.begin()
        for method, body in (("post", {}), ("put", {"challengeId": challenge["challengeId"]})):
            self.assertEqual(getattr(jwt_only, method)(PATH, body, content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {token}", HTTP_X_CSRFTOKEN=jwt_only.cookies["csrftoken"].value).status_code, 401)
            self.assertEqual(getattr(self.client, method)(PATH, body, content_type="application/json").status_code, 403)

    def test_wrong_google_subject_nonce_or_stale_authentication_fails_and_consumes_challenge(self):
        for invalid in ({"sub": "other-fixture"}, {"nonce": "wrong"}, {"auth_time": None},
                        {"auth_time": int(time()) - 600}):
            with self.subTest(invalid=invalid):
                challenge = self.begin()
                with patch("apps.club.google_auth.id_token.verify_oauth2_token",
                           return_value=self.claims(challenge, **invalid)):
                    self.assertEqual(self.finish(challenge).status_code, 403)
                self.assertEqual(self.finish(challenge).status_code, 403)
                # Keep cases independent of the per-user throttle.
                cache.clear()
        self.google_user.refresh_from_db()
        self.assertFalse(self.google_user.has_usable_password())

    def test_challenge_requires_original_session_and_cannot_be_used_after_expiry(self):
        challenge = self.begin()
        with patch("apps.club.google_auth.id_token.verify_oauth2_token") as verify:
            self.assertEqual(self.finish(challenge, client=self.browser(self.google_user)).status_code, 403)
            self.assertEqual(self.finish(challenge, client=self.browser(self.owner)).status_code, 403)
            Session.objects.filter(session_key=challenge["challengeId"]).update(
                expire_date=timezone.now() - timedelta(seconds=1),
            )
            self.assertEqual(self.finish(challenge).status_code, 403)
            verify.assert_not_called()

    def test_existing_password_and_disabled_feature_cannot_be_used_for_enrollment(self):
        self.assertEqual(self.write(self.browser(self.manager), "post", PATH, {}).status_code, 403)
        with override_settings(GOOGLE_PASSWORD_SETUP_ENABLED=False):
            self.assertEqual(self.write(self.client, "post", PATH, {}).status_code, 403)

    def test_password_confirmation_and_validation(self):
        challenge = self.begin()
        self.assertEqual(self.finish(challenge, confirmation="another-fixture-password").status_code, 422)
        self.assertEqual(self.finish(challenge, password="password", confirmation="password").status_code, 422)
