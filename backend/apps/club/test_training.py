from concurrent.futures import ThreadPoolExecutor
from threading import Barrier

from django.contrib.auth.models import Group
from django.db import close_old_connections
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP
from .models import Enrollment, Member, Program, User
from .test_operations import make_club


ROOT = "/api/v1/member/program-enrollments/"


class TrainingTests(TestCase):
    def setUp(self):
        sport, _, _, members, _ = make_club()
        self.program = Program.objects.create(sport=sport, slug="drills", title="Training drills",
                                              published=True, enrollment_limit=1)
        self.member, self.other = [Member.objects.get(pk=pk) for pk in members]
        self.client = APIClient()
        self.client.force_login(self.member.user)

    def enroll(self):
        return self.client.post(ROOT, {"programId": self.program.pk, "memberId": self.other.pk}, format="json")

    def test_enrollment_capacity_ownership_and_withdrawal(self):
        result = self.enroll()
        self.assertEqual(result.status_code, 201)
        self.assertEqual(self.enroll().status_code, 200)
        self.assertTrue(Enrollment.objects.filter(member=self.member, active=True).exists())
        path = ROOT + result.data["id"] + "/withdrawal/"
        self.client.force_login(self.other.user)
        self.assertEqual(self.enroll().data["code"], "program_full")
        self.assertEqual(self.client.post(path).status_code, 404)
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.post(path).data["status"], "WITHDRAWN")
        self.assertEqual(self.client.post(path).status_code, 200)
        self.assertEqual(self.client.get("/api/v1/member/training-programs/").data["items"][0]["remainingSeats"], 1)

    def test_requires_membership_and_public_program_and_sport(self):
        self.program.requires_membership = True
        self.program.save()
        self.member.membership_set.all().update(status="CANCELED")
        self.assertEqual(self.enroll().data["code"], "membership_required")
        self.program.published = False
        self.program.save()
        self.assertEqual(self.enroll().status_code, 404)
        self.program.published = True
        self.program.save()
        self.program.sport.published = False
        self.program.sport.save()
        self.assertEqual(self.enroll().status_code, 404)
        self.assertFalse(self.client.get("/api/v1/member/training-programs/").data["items"])

    def test_admin_roster_and_program_capacity_guard(self):
        self.assertEqual(self.enroll().status_code, 201)
        path = f"/api/v1/admin/programs/{self.program.pk}/"
        self.assertEqual(self.client.get(path + "enrollments/").status_code, 403)
        self.client.logout()
        self.assertIn(self.enroll().status_code, (401, 403))
        admin = User.objects.create_user(email="training-admin@example.invalid")
        admin.groups.add(Group.objects.create(name=ADMIN_GROUP))
        self.client.force_login(admin)
        self.assertEqual(self.client.get(path + "enrollments/").data["items"][0]["memberNo"], self.member.member_no)
        self.assertEqual(self.client.get("/api/v1/admin/programs/").data["items"][0]["remainingSeats"], 0)
        Enrollment.objects.create(program=self.program, member=self.other)
        self.assertEqual(self.client.patch(path, {"enrollmentLimit": 1}, format="json").status_code, 422)
        self.assertEqual(self.client.delete(path).status_code, 204)
        self.assertEqual(Enrollment.objects.filter(program=self.program, active=True).count(), 2)


class TrainingConcurrencyTests(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_only_one_member_can_take_final_seat(self):
        sport, _, _, members, _ = make_club()
        program = Program.objects.create(sport=sport, slug="one-seat", title="One seat",
                                         published=True, enrollment_limit=1)
        gate = Barrier(2)

        def enroll(member_id):
            close_old_connections()
            try:
                client = APIClient()
                client.force_login(Member.objects.get(pk=member_id).user)
                gate.wait(timeout=5)
                return client.post(ROOT, {"programId": program.pk}, format="json").status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(enroll, members)), [201, 409])
        self.assertEqual(Enrollment.objects.filter(program=program, active=True).count(), 1)
