from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from hashlib import sha256
import re
from threading import Barrier
from time import time
from unittest.mock import patch

from django.contrib.admin.models import LogEntry
from django.core import mail
from django.core.cache import cache
from django.db import close_old_connections
from django.test import Client, TestCase, TransactionTestCase, override_settings, skipUnlessDBFeature
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from .google_auth import exchange_identity
from .models import User
from .password_setup import CODE_SECONDS, MAX_ATTEMPTS, MAX_SENDS, RESEND_SECONDS, load_state, state_key
from .test_admin_access import ACCESS_URL, AccessRequests


PATH = "/api/v1/account/password/setup/"
CLIENT_ID = "email-password-fixture.apps.googleusercontent.com"
PASSWORD = "Fixture-only-password-73!"
MAIL_SETTINGS = {
    "GOOGLE_AUTH_ENABLED": True, "PASSWORD_SETUP_ENABLED": True, "GOOGLE_CLIENT_ID": CLIENT_ID,
    "EMAIL_HOST": "smtp.fixture.invalid", "EMAIL_HOST_USER": "fixture-user", "EMAIL_HOST_PASSWORD": "fixture-secret",
    "DEFAULT_FROM_EMAIL": "sender@example.invalid", "EMAIL_USE_TLS": True,
    "EMAIL_BACKEND": "django.core.mail.backends.locmem.EmailBackend",
}


class EnrollmentRequests(AccessRequests):
    def initialize_enrollment(self):
        self.initialize_access()
        self.google_user = exchange_identity(
            {"provider": "google", "subject_digest": sha256(b"google-fixture").hexdigest()},
            "google-account@example.invalid", "Google Member",
        )
        mail.outbox = []
        self.client = self.google_browser()

    def google_browser(self, email=None):
        client = Client(enforce_csrf_checks=True)
        client.get("/api/v1/auth/csrf/")
        claims = {"iss": "https://accounts.google.com", "aud": CLIENT_ID, "exp": int(time()) + 300,
                  "email_verified": True, "sub": "google-fixture", "email": email or self.google_user.email}
        with patch("apps.club.google_auth.id_token.verify_oauth2_token", return_value=claims):
            result = self.write(client, "post", "/api/v1/auth/google/", {"credential": "fixture-google-token"})
        self.assertEqual(result.status_code, 200)
        return client

    def begin(self, client=None):
        result = self.write(client or self.client, "post", PATH, {"email": "untrusted@example.invalid"})
        self.assertEqual(result.status_code, 200)
        message = mail.outbox[-1]
        self.assertEqual(message.to, [self.google_user.email])
        code = re.search(r"\b\d{8}\b", message.body)[0]
        self.assertNotIn(code, result.content.decode())
        return result.json(), code

    def finish(self, challenge, code, *, client=None, **overrides):
        body = {"challengeId": challenge["challengeId"], "code": code, "password": PASSWORD, "confirmation": PASSWORD}
        return self.write(client or self.client, "put", PATH, body | overrides)


@override_settings(**MAIL_SETTINGS)
class EmailPasswordSetupTests(EnrollmentRequests, TestCase):
    def setUp(self):
        self.initialize_enrollment()

    def test_enrollment_and_promotion_reuse_account_and_rotate_credentials(self):
        owner = self.browser(self.owner)
        self.assertEqual(self.change(owner, self.google_user, "admin").status_code, 200)
        self.assertEqual(self.challenge(owner, self.google_user, "manager").json()["code"], "manager_password_required")
        row = next(row for row in owner.get(ACCESS_URL).json() if row["id"] == str(self.google_user.pk))
        self.assertEqual(row["promotionBlocker"], "password_required")
        original_count = User.objects.count()
        old_session = self.client.cookies["sessionid"].value
        old_token = str(RefreshToken.for_user(self.google_user).access_token)
        challenge, code = self.begin()
        state = load_state(state_key(self.google_user.pk))
        self.assertNotIn(code, state.values())
        self.assertRegex(state["digest"], r"^[0-9a-f]{64}$")
        result = self.finish(challenge, code)
        self.assertEqual(result.status_code, 200)
        self.assertNotIn("account.setup_password", result.json()["capabilities"])
        self.assertNotEqual(self.client.cookies["sessionid"].value, old_session)
        self.assertEqual(self.client.get("/api/v1/auth/session/", HTTP_AUTHORIZATION=f"Bearer {old_token}").status_code, 401)
        self.assertEqual(self.finish(challenge, code).status_code, 403)
        self.google_user.refresh_from_db()
        self.assertTrue(self.google_user.check_password(PASSWORD))
        self.assertEqual(User.objects.count(), original_count)
        self.assertTrue(self.google_user.external_identities.filter(provider="google").exists())
        self.assertEqual(LogEntry.objects.filter(user=self.google_user, change_message__contains="Password set").count(), 1)
        self.assertEqual(self.change(owner, self.google_user, "manager").status_code, 200)
        self.assertTrue(self.authority.managers.filter(pk=self.google_user.pk).exists())

    def test_directory_reports_unavailable_enrollment_without_changing_promotion_guard(self):
        owner = self.browser(self.owner)
        self.assertEqual(self.change(owner, self.google_user, "admin").status_code, 200)
        for config in ({"PASSWORD_SETUP_ENABLED": False}, {"EMAIL_HOST": ""}):
            with self.subTest(config=config), override_settings(**config):
                row = next(row for row in owner.get(ACCESS_URL).json() if row["id"] == str(self.google_user.pk))
                self.assertEqual(row["promotionBlocker"], "password_setup_unavailable")
                self.assertFalse(row["canPromote"])
                self.assertTrue(row["canChange"])
                self.assertEqual(self.challenge(owner, self.google_user, "manager").json()["code"],
                                 "manager_password_required")

    def test_session_csrf_recipient_and_jwt_are_enforced(self):
        challenge, code = self.begin()
        jwt_only = Client(enforce_csrf_checks=True)
        jwt_only.get("/api/v1/auth/csrf/")
        token = str(RefreshToken.for_user(self.google_user).access_token)
        for method, body in (("post", {}), ("put", {"challengeId": challenge["challengeId"]})):
            self.assertEqual(getattr(jwt_only, method)(PATH, body, content_type="application/json",
                HTTP_AUTHORIZATION=f"Bearer {token}", HTTP_X_CSRFTOKEN=jwt_only.cookies["csrftoken"].value).status_code, 401)
            self.assertEqual(getattr(self.client, method)(PATH, body, content_type="application/json").status_code, 403)
        self.assertEqual(self.finish(challenge, code, client=self.google_browser()).status_code, 409)
        self.assertEqual(self.finish(challenge, code, client=self.browser(self.owner)).status_code, 403)
        mismatched = self.google_browser("changed@example.invalid")
        self.assertEqual(self.write(mismatched, "post", PATH, {}).json()["code"], "password_setup_sign_in_required")
        no_proof = self.browser(self.google_user)
        self.assertEqual(self.write(no_proof, "post", PATH, {}).json()["code"], "password_setup_sign_in_required")
        self.assertEqual(len(mail.outbox), 1)

    def test_incorrect_attempts_are_persisted_and_lock_the_code(self):
        challenge, code = self.begin()
        wrong_code = ("1" if code[0] == "0" else "0") + code[1:]
        for attempt in range(MAX_ATTEMPTS):
            result = self.finish(challenge, wrong_code)
            self.assertEqual(result.status_code, 409)
            self.assertEqual(result.json()["code"], "password_setup_incorrect" if attempt < MAX_ATTEMPTS - 1 else
                             "password_setup_restart")
        cache.clear()
        self.assertEqual(self.finish(challenge, code).json()["code"], "password_setup_restart")
        self.google_user.refresh_from_db()
        self.assertFalse(self.google_user.has_usable_password())

    def test_expired_code_is_rejected(self):
        challenge, code = self.begin()
        with patch("apps.club.password_setup.timezone.now", return_value=timezone.now() + timedelta(seconds=CODE_SECONDS + 1)):
            self.assertEqual(self.finish(challenge, code).json()["code"], "password_setup_restart")

    def test_resend_cooldown_invalidates_old_code_and_hourly_limit_is_account_wide(self):
        now = timezone.now()
        with patch("apps.club.password_setup.timezone.now", return_value=now):
            first, first_code = self.begin()
            result = self.write(self.google_browser(), "post", PATH, {})
            self.assertEqual(result.status_code, 429)
            self.assertEqual(int(result["Retry-After"]), RESEND_SECONDS)
        for index in range(1, MAX_SENDS):
            cache.clear()
            with patch("apps.club.password_setup.timezone.now", return_value=now + timedelta(seconds=index * RESEND_SECONDS)):
                self.begin()
                self.assertEqual(self.finish(first, first_code).json()["code"], "password_setup_restart")
        cache.clear()
        with patch("apps.club.password_setup.timezone.now", return_value=now + timedelta(seconds=MAX_SENDS * RESEND_SECONDS)):
            self.assertEqual(self.write(self.google_browser(), "post", PATH, {}).status_code, 429)
        self.assertEqual(len(mail.outbox), MAX_SENDS)

    def test_delivery_failure_unconfigured_email_and_existing_password_are_safe(self):
        self.assertEqual(self.write(self.browser(self.manager), "post", PATH, {}).status_code, 403)
        with override_settings(EMAIL_HOST=""):
            self.assertEqual(self.write(self.client, "post", PATH, {}).status_code, 503)
        with patch("apps.club.password_setup.send_mail", side_effect=OSError("fixture transport error")):
            result = self.write(self.client, "post", PATH, {})
        self.assertEqual(result.status_code, 503)
        self.assertNotContains(result, "fixture transport error", status_code=503)
        self.assertFalse(load_state(state_key(self.google_user.pk))["delivered"])

    def test_django_password_strength_and_confirmation(self):
        challenge, code = self.begin()
        self.assertEqual(self.finish(challenge, code, confirmation="different-fixture").status_code, 422)
        self.assertEqual(self.finish(challenge, code, password="password", confirmation="password").status_code, 422)


@override_settings(**MAIL_SETTINGS)
class EmailPasswordConcurrencyTests(EnrollmentRequests, TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_two_requests_cannot_redeem_the_same_code(self):
        self.initialize_enrollment()
        challenge, code = self.begin()
        cookies = {name: cookie.value for name, cookie in self.client.cookies.items()}
        gate = Barrier(2)

        def redeem():
            close_old_connections()
            try:
                client = Client(enforce_csrf_checks=True)
                for name, value in cookies.items():
                    client.cookies[name] = value
                gate.wait(timeout=5)
                return self.finish(challenge, code, client=client).status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            jobs = [pool.submit(redeem), pool.submit(redeem)]
            results = sorted(job.result(timeout=10) for job in jobs)
        self.assertIn(results, ([200, 401], [200, 403], [200, 409]))
        self.assertEqual(LogEntry.objects.filter(user=self.google_user, change_message__contains="Password set").count(), 1)
