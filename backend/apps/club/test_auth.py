from django.contrib.auth.models import Group
from django.core.cache import cache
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
        self.assertEqual(self.client.get("/api/v1/member/profile/?memberId=2").json()["displayName"], "member@example.com")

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
