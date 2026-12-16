from datetime import timedelta

from django.contrib.auth.models import Group
from django.test import Client, TestCase
from django.utils import timezone
from rest_framework_simplejwt.tokens import RefreshToken

from .api_common import ADMIN_GROUP, MEMBER_GROUP
from .models import ExternalIdentity, Member, Membership, Plan, User


class MemberProfileTests(TestCase):
    url = "/api/v1/member/profile/"

    def setUp(self):
        self.user = User.objects.create_user(email="profile@example.invalid")
        self.user.groups.add(Group.objects.create(name=MEMBER_GROUP))
        self.member = Member.objects.create(user=self.user, display_name="Member", phone="+91 98765 43210")
        self.link = ExternalIdentity.objects.create(user=self.user, provider="google", subject_digest="a" * 64)
        self.browser = Client(enforce_csrf_checks=True)
        self.browser.force_login(self.user)

    def test_profile_returns_existing_account_fields_and_a_safe_picture_fallback(self):
        response = self.browser.get(self.url)
        self.assertEqual(response.status_code, 200)
        body = response.json()
        self.assertEqual(body["id"], str(self.member.pk))
        self.assertEqual(body["userId"], str(self.user.pk))
        self.assertEqual(body["memberNo"], self.member.member_no)
        self.assertEqual((body["firstName"], body["lastName"]), ("", ""))
        self.assertEqual(body["email"], self.user.email)
        self.assertEqual(body["roles"], ["member"])
        self.assertTrue(body["googleLinked"] and body["isActive"])
        self.assertTrue(body["dateJoined"] and body["lastLogin"])
        self.assertIsNone(body["pictureUrl"])
        self.assertIsNone(body["currentMembership"])
        self.assertFalse({"password", "username", "subject_digest", "access", "refresh", "external_identities"} & body.keys())
        self.assertNotIn(self.link.subject_digest, response.content.decode())

    def test_guest_admin_without_member_and_archived_member_are_denied(self):
        self.assertEqual(Client().get(self.url).status_code, 401)
        admin = User.objects.create_user(email="profile-admin@example.invalid")
        admin.groups.add(Group.objects.create(name=ADMIN_GROUP))
        other_client = Client()
        other_client.force_login(admin)
        self.assertEqual(other_client.patch(self.url, {}, content_type="application/json").status_code, 403)
        Member.objects.create(user=admin, display_name="Admin member")
        self.assertEqual(other_client.get(self.url).json()["roles"], ["member", "admin"])
        Member.objects.filter(pk=self.member.pk).update(status=Member.Status.ARCHIVED)
        self.assertEqual(self.browser.get(self.url).status_code, 403)

    def test_bearer_patch_persists_only_editable_fields_for_the_authenticated_member(self):
        other_user = User.objects.create_user(email="other@example.invalid", first_name="Other")
        other = Member.objects.create(user=other_user, display_name="Other")
        data = {
            "firstName": "Anika", "lastName": "Rao", "displayName": "Anika R.",
            "dateOfBirth": "2000-05-04", "gender": "Female", "address": "12 Club Road", "phone": "+91 98765 43211",
            "email": "other@example.invalid", "id": str(other.pk), "userId": str(other_user.pk),
            "roles": ["admin"], "groups": ["Club Admin"], "is_staff": True, "is_superuser": True,
            "isActive": False, "status": "ARCHIVED", "googleLinked": False, "pictureUrl": "https://untrusted.invalid/avatar",
        }
        access = str(RefreshToken.for_user(self.user).access_token)
        result = Client().patch(self.url + "?userId=" + str(other_user.pk), data,
                                content_type="application/json", HTTP_AUTHORIZATION="Bearer " + access)
        self.assertEqual(result.status_code, 200, result.content)
        self.assertEqual(result.json()["userId"], str(self.user.pk))
        self.assertFalse(self.user.has_usable_password())
        self.user.refresh_from_db()
        self.member.refresh_from_db()
        other.refresh_from_db()
        other_user.refresh_from_db()
        self.assertEqual((self.user.first_name, self.user.last_name, self.user.email), ("Anika", "Rao", "profile@example.invalid"))
        self.assertEqual((self.member.display_name, self.member.address), ("Anika R.", "12 Club Road"))
        self.assertEqual((other_user.first_name, other.display_name, other.address), ("Other", "Other", ""))
        self.assertTrue(self.user.is_active)
        self.assertFalse(self.user.is_staff or self.user.is_superuser)
        self.assertEqual(self.member.status, Member.Status.ACTIVE)
        self.assertEqual(list(self.user.groups.values_list("name", flat=True)), [MEMBER_GROUP])
        self.assertEqual(self.user.external_identities.get().pk, self.link.pk)
        fresh = self.browser.get(self.url).json()
        self.assertEqual(fresh["dateOfBirth"], "2000-05-04")
        self.assertEqual(fresh["gender"], "Female")
        self.assertEqual(fresh["phone"], "+91 98765 43211")
        self.assertIsNone(fresh["pictureUrl"])

    def test_birth_date_round_trips_as_a_calendar_date_across_time_zones(self):
        dob = "2000-05-14"
        self.browser.get("/api/v1/auth/csrf/")
        with timezone.override("America/Los_Angeles"):
            result = self.browser.patch(self.url, {"dateOfBirth": dob}, content_type="application/json",
                                        HTTP_X_CSRFTOKEN=self.browser.cookies["csrftoken"].value)
        self.assertEqual(result.status_code, 200)
        self.assertEqual(result.json()["dateOfBirth"], dob)
        self.member.refresh_from_db()
        self.assertEqual(self.member.date_of_birth.isoformat(), dob)
        with timezone.override("Pacific/Auckland"):
            self.assertEqual(self.browser.get(self.url).json()["dateOfBirth"], dob)

    def test_session_patch_enforces_csrf_and_invalid_fields_are_atomic(self):
        self.assertEqual(self.browser.patch(self.url, {"firstName": "Before"}, content_type="application/json").status_code, 403)
        self.browser.get("/api/v1/auth/csrf/")
        payload = {
            "firstName": "   ", "lastName": "x" * 151, "phone": "press 0", "gender": "x" * 41, "address": "x" * 301,
            "dateOfBirth": (timezone.localdate() + timedelta(days=1)).isoformat(),
        }
        result = self.browser.patch(self.url, payload, content_type="application/json",
                                    HTTP_X_CSRFTOKEN=self.browser.cookies["csrftoken"].value)
        self.assertEqual(result.status_code, 422, result.content)
        self.assertEqual(set(result.json()["fields"]), set(payload))
        self.assertEqual(self.browser.get(self.url).json()["firstName"], "")

    def test_profile_uses_only_the_current_membership_and_existing_plan_benefits(self):
        plan = Plan.objects.create(plan_code=Plan.Code.GOLD, plan_name="Gold", price="100.00", currency="INR",
            term_months=1, active_booking_limit=1, weekly_booking_limit=1, advance_booking_days=7,
            benefits={"includedBenefits": ["Court access"]})
        now = timezone.now()
        terms = dict(member=self.member, plan=plan, active_booking_limit=1, weekly_booking_limit=1, advance_booking_days=7)
        Membership.objects.create(**terms, starts_at=now + timedelta(days=1), ends_at=now + timedelta(days=3),
                                  status=Membership.Status.SCHEDULED)
        current = Membership.objects.create(**terms, starts_at=now - timedelta(days=1), ends_at=now + timedelta(days=1),
                                            status=Membership.Status.SCHEDULED)
        response = self.browser.get(self.url).json()["currentMembership"]
        self.assertEqual(response["id"], str(current.pk))
        self.assertEqual(response["planName"], "Gold")
        self.assertEqual(response["effectiveStatus"], "ACTIVE")
        self.assertEqual(response["includedBenefits"], ["Court access"])
        current.status = Membership.Status.CANCELED
        current.save(update_fields=["status"])
        self.assertIsNone(self.browser.get(self.url).json()["currentMembership"])
