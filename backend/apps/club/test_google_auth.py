from time import time
from unittest.mock import patch

from django.core.cache import cache
from django.test import Client, TestCase, override_settings
from google.auth.exceptions import TransportError
from rest_framework_simplejwt.tokens import AccessToken, RefreshToken

from . import google_auth
from .api_common import ADMIN_GROUP, MEMBER_GROUP
from .jwt_tokens import REFRESH_COOKIE
from .models import ExternalIdentity, Member, User


@override_settings(GOOGLE_AUTH_ENABLED=True, GOOGLE_CLIENT_ID="mock-verifier-audience")
class GoogleAuthenticationTests(TestCase):
    exchange = "/api/v1/auth/google/"
    link = "/api/v1/account/google/link/"
    credential = "opaque-mocked-provider-token"

    def setUp(self):
        cache.clear()
        self.client = Client(enforce_csrf_checks=True)
        self.claims = {
            "sub": "stable-provider-subject", "email": "Player@example.com", "email_verified": True,
            "name": "Sample Player", "aud": "mock-verifier-audience", "iss": "https://accounts.google.com",
            "exp": int(time()) + 300,
        }
        verifier = patch.object(google_auth.id_token, "verify_oauth2_token", return_value=self.claims)
        self.verifier = verifier.start()
        self.addCleanup(verifier.stop)

    def post(self, url=None, **fields):
        self.client.get("/api/v1/auth/csrf/")
        return self.client.post(url or self.exchange, {"credential": self.credential, **fields},
                                content_type="application/json", HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value)

    def test_verified_new_user_gets_standard_member_session(self):
        reply = self.post(email="spoof@example.com", name="Spoof", role="admin", is_staff=True)
        self.assertEqual(reply.status_code, 200, reply.content)
        user = User.objects.get(email="player@example.com")
        self.assertFalse(user.has_usable_password())
        self.assertFalse(user.is_staff or user.is_superuser or user.groups.filter(name=ADMIN_GROUP).exists())
        self.assertTrue(user.groups.filter(name=MEMBER_GROUP).exists())
        self.assertEqual(user.member.display_name, "Sample Player")
        self.assertEqual(reply.json()["portals"], ["member"])
        self.assertEqual(AccessToken(reply.json()["access"])["user_id"], str(user.pk))
        self.assertEqual(RefreshToken(reply.cookies[REFRESH_COOKIE].value)["user_id"], str(user.pk))
        self.assertNotIn("refresh", reply.json())
        self.assertEqual(reply.headers["Cache-Control"], "no-store")
        self.assertEqual(self.client.get("/api/v1/auth/session/").json()["userId"], str(user.pk))
        self.assertEqual(self.verifier.call_args.kwargs["audience"], self.claims["aud"])
        self.assertNotIn(self.credential, reply.content.decode())
        self.assertNotIn(self.credential, str(dict(self.client.session)))
        self.assertNotIn(self.credential, str(ExternalIdentity.objects.values().get()))

    def test_linked_user_resolves_by_subject_without_changing_email_or_profile(self):
        self.assertEqual(self.post().status_code, 200)
        user = User.objects.get()
        self.claims.update(email="changed@example.com", name="Changed")
        self.assertEqual(self.post().json()["userId"], str(user.pk))
        self.assertEqual(User.objects.get().email, "player@example.com")
        self.assertEqual(Member.objects.get().display_name, "Sample Player")
        self.assertEqual(ExternalIdentity.objects.count(), 1)

    def test_invalid_signature_or_malformed_token_is_rejected_without_echo(self):
        self.verifier.side_effect = ValueError(self.credential)
        reply = self.post()
        self.assertEqual(reply.status_code, 401)
        self.assertNotIn(self.credential, reply.content.decode())
        self.assertFalse(User.objects.exists())

    def test_verified_google_claims_initialize_missing_profile_fields_only(self):
        picture = "https://lh3.googleusercontent.com/a/sample"
        self.claims.update(given_name="Google", family_name="Member", picture=picture)
        self.assertEqual(self.post().status_code, 200)
        user = User.objects.get()
        self.assertEqual((user.first_name, user.last_name), ("Google", "Member"))
        self.assertEqual(self.client.get("/api/v1/member/profile/").json()["pictureUrl"], picture)
        self.client.get("/api/v1/auth/csrf/")
        edit = self.client.patch("/api/v1/member/profile/", {"firstName": "Edited", "lastName": "Name"},
                                 content_type="application/json", HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value)
        self.assertEqual(edit.status_code, 200, edit.content)
        self.claims.update(given_name="Changed", family_name="Google", picture="https://lh3.googleusercontent.com/a/later")
        self.assertEqual(self.post().status_code, 200)
        user.refresh_from_db()
        self.assertEqual((user.first_name, user.last_name), ("Edited", "Name"))
        self.assertEqual(self.client.get("/api/v1/member/profile/").json()["pictureUrl"], picture)

    def test_linked_identity_backfills_only_missing_names_and_rejects_untrusted_picture(self):
        self.assertEqual(self.post().status_code, 200)
        User.objects.update(first_name="Existing")
        self.claims.update(given_name="Provider", family_name="Surname",
                           picture="https://lh3.googleusercontent.com@untrusted.invalid/avatar")
        self.assertEqual(self.post().status_code, 200)
        profile = self.client.get("/api/v1/member/profile/").json()
        self.assertEqual((profile["firstName"], profile["lastName"]), ("Existing", "Surname"))
        self.assertIsNone(profile["pictureUrl"])
        self.assertFalse(Member.objects.exclude(google_picture_url="").exists())

    def test_rejects_invalid_claims(self):
        claims = self.claims.copy()
        for claim, value in (
            ("exp", int(time()) - 1), ("aud", "wrong"), ("iss", "https://example.com"),
            ("email_verified", False), ("email_verified", "true"), ("sub", ""), ("email", "invalid"),
        ):
            with self.subTest(claim=claim, value=value):
                self.verifier.return_value = claims | {claim: value}
                self.assertEqual(self.post().status_code, 401)
        self.assertFalse(User.objects.exists())

    def test_transport_failure_and_missing_configuration_fail_closed(self):
        self.verifier.side_effect = TransportError("provider unavailable")
        self.assertEqual(self.post().status_code, 503)
        self.verifier.reset_mock()
        with self.settings(GOOGLE_CLIENT_ID=""):
            self.assertEqual(self.post().status_code, 503)
        with self.settings(GOOGLE_AUTH_ENABLED=False):
            self.assertEqual(self.post().status_code, 503)
        self.verifier.assert_not_called()

    def test_exchange_requires_csrf(self):
        reply = self.client.post(self.exchange, {"credential": self.credential}, content_type="application/json")
        self.assertEqual(reply.status_code, 403)
        self.verifier.assert_not_called()

    def test_email_collision_requires_signed_in_password_reauthentication(self):
        user = User.objects.create_user(email=self.claims["email"], password="test-existing-password")
        member = Member.objects.create(user=user, display_name="Original")
        reply = self.post()
        self.assertEqual(reply.status_code, 409)
        self.assertEqual(reply.json()["code"], "google_link_required")
        self.assertEqual(self.post(self.link, password="test-existing-password").status_code, 401)
        self.client.force_login(user)
        self.assertEqual(self.post(self.link, password="wrong").status_code, 403)
        self.assertEqual(self.post(self.link, password="test-existing-password").status_code, 204)
        self.assertEqual(self.post(self.link, password="test-existing-password").status_code, 204)
        self.claims["sub"] = "another-google-subject"
        self.assertEqual(self.post(self.link, password="test-existing-password").status_code, 409)
        self.assertEqual(ExternalIdentity.objects.get().user_id, user.pk)
        self.assertEqual(Member.objects.get().pk, member.pk)
        self.assertTrue(User.objects.get().check_password("test-existing-password"))

    def test_link_requires_matching_verified_email_and_cannot_reassign_subject(self):
        self.assertEqual(self.post().status_code, 200)
        linked_user = User.objects.get()
        other = User.objects.create_user(email="other@example.com", password="other-password")
        self.client.force_login(other)
        self.assertEqual(self.post(self.link, password="other-password").status_code, 403)
        self.claims["email"] = other.email
        self.assertEqual(self.post(self.link, password="other-password").status_code, 409)
        self.assertEqual(ExternalIdentity.objects.get().user_id, linked_user.pk)

    def test_disabled_linked_user_cannot_sign_in(self):
        self.assertEqual(self.post().status_code, 200)
        self.client.logout()
        User.objects.update(is_active=False)
        self.assertEqual(self.post().status_code, 401)
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)

    def test_race_loser_rolls_back_new_user_when_subject_was_claimed(self):
        self.assertEqual(self.post().status_code, 200)
        winner = User.objects.get()
        self.claims["email"] = "racing@example.com"
        # Simulate a request reading just before the winning transaction commits.
        # The second insert hits the real database constraint and must roll back.
        with patch.object(google_auth, "linked_user", side_effect=[None, winner]) as lookup:
            reply = self.post()
        self.assertEqual(reply.status_code, 200)
        self.assertEqual(reply.json()["userId"], str(winner.pk))
        self.assertEqual(lookup.call_count, 2)
        self.assertEqual(User.objects.count(), 1)
        self.assertEqual(Member.objects.count(), 1)
        self.assertEqual(ExternalIdentity.objects.count(), 1)

