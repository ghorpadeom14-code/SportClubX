from io import StringIO
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.core.cache import cache
from django.core.management import CommandError, call_command
from django.test import Client, TestCase

from .api_common import ADMIN_GROUP
from .models import Member, User


class AuthenticationTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = Client(enforce_csrf_checks=True)
        self.password = "Example-test-secret-042!"
        self.data = {"email": "Member@Example.com", "password": self.password, "displayName": "Member"}

    def write(self, path, body, method="post"):
        self.client.get("/api/v1/auth/csrf/")
        return getattr(self.client, method)(path, body, content_type="application/json",
                                           HTTP_X_CSRFTOKEN=self.client.cookies["csrftoken"].value)

    def test_real_member_session_and_csrf(self):
        register = "/api/v1/auth/register/"
        self.assertEqual(self.client.post(register, self.data).status_code, 403)
        result = self.write(register, self.data | {"is_staff": True, "role": "admin"})
        self.assertEqual(result.status_code, 202)
        self.assertEqual(self.write(register, self.data).json(), result.json())
        user = User.objects.get(email="member@example.com")
        self.assertFalse(user.is_staff)
        self.assertTrue(user.check_password(self.password))
        self.assertEqual(self.client.get("/api/v1/auth/session/").status_code, 401)
        result = self.write("/api/v1/auth/login/", self.data)
        self.assertEqual(result.status_code, 200, result.content)
        self.assertEqual(result.json()["portals"], ["member"])
        self.assertNotIn("password", result.json())
        self.assertEqual(self.client.patch("/api/v1/member/profile/", {}, content_type="application/json").status_code, 403)
        result = self.write("/api/v1/member/profile/", {"displayName": "Updated", "status": "ARCHIVED"}, "patch")
        self.assertEqual(result.json()["displayName"], "Updated")
        self.assertEqual(result.json()["status"], "ACTIVE")
        self.assertEqual(self.write("/api/v1/auth/logout/", {}).status_code, 204)
        self.assertEqual(self.client.get("/api/v1/member/profile/").status_code, 401)

    def test_group_controls_product_roles_and_profiles_are_owner_scoped(self):
        for email in ("admin@example.com", "member@example.com", "other@example.com"):
            user = User.objects.create_user(email=email, password=self.password, is_staff=True)
            if email.startswith("admin"):
                user.groups.add(Group.objects.create(name=ADMIN_GROUP))
            else:
                Member.objects.create(user=user, display_name=email)
        result = self.write("/api/v1/auth/login/", {"email": "admin@example.com", "password": self.password})
        self.assertEqual(result.json()["portals"], ["admin"])
        self.assertEqual(self.client.get("/api/v1/member/profile/").status_code, 403)
        result = self.write("/api/v1/auth/login/", {"email": "member@example.com", "password": self.password})
        self.assertEqual(result.json()["portals"], ["member"])
        self.assertEqual(Client().get("/api/v1/admin/dashboard/",
                                     HTTP_AUTHORIZATION="Bearer " + result.json()["access"]).status_code, 403)
        self.assertEqual(self.client.get("/api/v1/member/profile/?memberId=2").json()["displayName"], "member@example.com")

    def test_interactive_club_admin_can_sign_in_and_access_dashboard(self):
        group = Group.objects.create(name=ADMIN_GROUP)
        with patch("builtins.input", return_value=" Operator@Example.com "), patch(
            "apps.club.management.commands.create_club_admin.getpass", side_effect=[self.password, self.password],
        ):
            call_command("create_club_admin", stdout=StringIO())

        user = User.objects.get(email="operator@example.com")
        self.assertNotEqual(user.password, self.password)
        self.assertTrue(user.check_password(self.password))
        self.assertFalse(user.is_staff or user.is_superuser)
        self.assertEqual(list(user.groups.all()), [group])
        login_url = "/api/v1/auth/login/"
        self.assertEqual(self.write(login_url, {"email": user.email, "password": "wrong"}).status_code, 401)
        response = self.write(login_url, {"email": user.email, "password": self.password})
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["portals"], ["admin"])
        self.assertEqual(Client().get("/api/v1/admin/dashboard/",
                                     HTTP_AUTHORIZATION="Bearer " + response.json()["access"]).status_code, 200)

    def test_admin_command_preserves_existing_account_and_rejects_mismatched_passwords(self):
        user = User.objects.create_user(email="member@example.com", password=self.password)
        with patch("builtins.input", return_value="MEMBER@example.com"):
            with self.assertRaisesMessage(CommandError, "An account already exists"):
                call_command("create_club_admin")
        user.refresh_from_db()
        self.assertTrue(user.check_password(self.password))
        self.assertFalse(user.groups.exists())
        with patch("builtins.input", return_value="new@example.com"), patch(
            "apps.club.management.commands.create_club_admin.getpass", side_effect=[self.password, "different"],
        ):
            with self.assertRaisesMessage(CommandError, "matching"):
                call_command("create_club_admin")
        self.assertFalse(User.objects.filter(email="new@example.com").exists())

    def test_technical_superuser_keeps_django_admin_access(self):
        user = User.objects.create_superuser(email="technical@example.com", password=self.password)
        self.assertTrue(user.is_superuser)
        self.assertTrue(self.client.login(email=user.email, password=self.password))
        self.assertEqual(self.client.get("/django-admin/").status_code, 200)
        self.assertEqual(self.client.get("/django-admin/club/user/add/").status_code, 200)
        self.assertEqual(self.client.get("/api/v1/admin/dashboard/").status_code, 403)

    def test_invalid_credentials_and_throttling(self):
        for _ in range(8):
            response = self.write("/api/v1/auth/login/", self.data)
            self.assertEqual(response.status_code, 401)
            self.assertEqual(response.json()["code"], "invalid_credentials")
        self.assertEqual(self.write("/api/v1/auth/login/", self.data).status_code, 429)
