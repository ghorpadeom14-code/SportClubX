from django.contrib.auth.models import Group
from django.test import Client, TestCase

from .api_common import ADMIN_GROUP
from .models import AdminProfile, Member, User


class AdminProfileTests(TestCase):
    url = "/api/v1/admin/profile/"

    def setUp(self):
        self.admin = User.objects.create_user(email="operator@example.invalid")
        self.admin.groups.add(Group.objects.create(name=ADMIN_GROUP))

    def test_requires_admin_role(self):
        self.assertEqual(self.client.get(self.url).status_code, 401)
        member = User.objects.create_user(email="member@example.invalid")
        Member.objects.create(user=member, display_name="Member")
        self.client.force_login(member)
        self.assertEqual(self.client.get(self.url).status_code, 403)
        self.assertEqual(self.client.patch(self.url, {}, content_type="application/json").status_code, 403)

    def test_admin_without_membership_can_update_only_own_profile(self):
        client = Client(enforce_csrf_checks=True)
        client.force_login(self.admin)
        initial = client.get(self.url).json()
        self.assertEqual(initial["roles"], ["admin"])
        self.assertFalse(AdminProfile.objects.exists())
        other = User.objects.create_user(email="other@example.invalid")
        edits = {
            "displayName": "Club Operator", "firstName": "Priya", "lastName": "Rao",
            "phone": "+91 98765 43210", "dateOfBirth": "2000-05-14", "gender": "Female", "address": "Club Road",
        }
        payload = edits | {"userId": str(other.pk), "email": other.email, "roles": [], "is_staff": True,
                           "is_superuser": True, "password": "untrusted", "googleLinked": True}
        self.assertEqual(client.patch(self.url, payload, content_type="application/json").status_code, 403)
        client.get("/api/v1/auth/csrf/")
        saved = client.patch(self.url, payload, content_type="application/json",
                             HTTP_X_CSRFTOKEN=client.cookies["csrftoken"].value)
        self.assertEqual(saved.status_code, 200)
        fresh = client.get(self.url).json()
        self.assertEqual({field: fresh[field] for field in edits}, edits)
        self.assertEqual((fresh["email"], fresh["roles"], fresh["googleLinked"]),
                         (self.admin.email, ["admin"], False))
        self.admin.refresh_from_db()
        self.assertFalse(self.admin.is_staff or self.admin.is_superuser or self.admin.has_usable_password())
        self.assertEqual(AdminProfile.objects.get().user_id, self.admin.pk)
        self.assertFalse(Member.objects.exists())
