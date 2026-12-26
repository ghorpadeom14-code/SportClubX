from concurrent.futures import ThreadPoolExecutor, TimeoutError
from threading import Barrier, Event
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.db import close_old_connections, connection
from django.db.migrations.executor import MigrationExecutor
from django.test import Client, TestCase, TransactionTestCase, skipUnlessDBFeature
from django.urls import reverse
from rest_framework.test import APIClient

from .admin import ProgramAdminForm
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

    def enroll(self, revision=0):
        return self.client.post(ROOT, {"programId": self.program.pk, "memberId": self.other.pk,
                                       "expectedRevision": revision}, format="json")

    def withdraw(self, enrollment, revision=None):
        path = ROOT + enrollment["id"] + "/withdrawal/"
        return self.client.post(path, {"expectedRevision": enrollment["revision"] if revision is None else revision},
                                format="json")

    def test_enrollment_capacity_ownership_and_withdrawal(self):
        result = self.enroll()
        self.assertEqual(result.status_code, 201)
        self.assertEqual(self.enroll().data["code"], "stale_enrollment")
        self.assertEqual(self.enroll(result.data["revision"]).status_code, 200)
        self.assertTrue(Enrollment.objects.filter(member=self.member, active=True).exists())
        self.client.force_login(self.other.user)
        self.assertEqual(self.enroll().data["code"], "program_full")
        self.assertEqual(self.withdraw(result.data).status_code, 404)
        self.client.force_login(self.member.user)
        withdrawn = self.withdraw(result.data)
        self.assertEqual(withdrawn.data["status"], "WITHDRAWN")
        self.assertEqual(self.withdraw(result.data).data["code"], "stale_enrollment")
        self.assertEqual(self.withdraw(withdrawn.data).status_code, 200)
        self.assertEqual(self.client.get("/api/v1/member/training-programs/").data["items"][0]["remainingSeats"], 1)

    def test_delayed_enrollment_cannot_reopen_an_enrollment_after_withdrawal(self):
        enrolled = self.enroll().data
        withdrawn = self.withdraw(enrolled).data
        stale = self.enroll(0)
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["code"], "stale_enrollment")
        row = Enrollment.objects.get(pk=enrolled["id"])
        self.assertFalse(row.active)
        self.assertEqual(row.revision, withdrawn["revision"])

    def test_delayed_withdrawal_cannot_cancel_a_newer_enrollment(self):
        enrolled = self.enroll().data
        withdrawn = self.withdraw(enrolled).data
        program = self.client.get("/api/v1/member/training-programs/").data["items"][0]
        self.assertEqual(program["enrollmentRevision"], withdrawn["revision"])
        reenrolled = self.enroll(program["enrollmentRevision"])
        self.assertEqual(reenrolled.status_code, 200)
        self.assertEqual(reenrolled.data["status"], "ACTIVE")
        self.assertEqual(reenrolled.data["revision"], enrolled["revision"] + 2)
        stale = self.withdraw(enrolled)
        self.assertEqual(stale.status_code, 409)
        self.assertEqual(stale.data["code"], "stale_enrollment")
        self.assertEqual(list(Enrollment.objects.values_list("active", "revision")), [(True, reenrolled.data["revision"])])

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
                return client.post(ROOT, {"programId": program.pk, "expectedRevision": 0}, format="json").status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(enroll, members)), [201, 409])
        self.assertEqual(Enrollment.objects.filter(program=program, active=True).count(), 1)

    @skipUnlessDBFeature("has_select_for_update")
    def test_native_admin_capacity_validation_holds_program_lock_until_save(self):
        sport, _, _, members, _ = make_club()
        program = Program.objects.create(sport=sport, slug="capacity-edit", title="Capacity edit",
                                         published=True, enrollment_limit=2)
        Enrollment.objects.create(program=program, member_id=members[0])
        admin = User.objects.create_superuser(email="native-training@example.invalid", password="fixture-password")
        form_checked, enrollment_lock_requested, allow_save = Event(), Event(), Event()
        clean = ProgramAdminForm.clean

        def hold_after_validation(form):
            values = clean(form)
            form_checked.set()
            if not allow_save.wait(timeout=10):
                raise AssertionError("Timed out waiting to save the program")
            return values

        def edit_capacity():
            close_old_connections()
            try:
                client = Client()
                client.force_login(admin)
                # Django's numeric lookup accepts a leading plus.
                return client.post(reverse("admin:club_program_change", args=[f"+{program.pk}"]), {
                    "slug": program.slug, "title": program.title, "sport": sport.pk,
                    "published": "on", "enrollment_limit": 1,
                })
            finally:
                close_old_connections()

        def enroll():
            close_old_connections()

            def observe_lock(execute, sql, params, many, context):
                if "club_program" in sql and "FOR UPDATE" in sql:
                    enrollment_lock_requested.set()
                return execute(sql, params, many, context)

            try:
                client = APIClient()
                client.force_login(Member.objects.get(pk=members[1]).user)
                with connection.execute_wrapper(observe_lock):
                    return client.post(ROOT, {"programId": program.pk, "expectedRevision": 0}, format="json")
            finally:
                close_old_connections()

        with patch.object(ProgramAdminForm, "clean", hold_after_validation), ThreadPoolExecutor(max_workers=2) as pool:
            editing = pool.submit(edit_capacity)
            try:
                self.assertTrue(form_checked.wait(timeout=5))
                enrolling = pool.submit(enroll)
                self.assertTrue(enrollment_lock_requested.wait(timeout=5))
                with self.assertRaises(TimeoutError):
                    enrolling.result(timeout=0.3)
            finally:
                allow_save.set()
            self.assertEqual(editing.result(timeout=5).status_code, 302)
            result = enrolling.result(timeout=5)
            self.assertEqual(result.status_code, 409)
            self.assertEqual(result.data["code"], "program_full")
        program.refresh_from_db()
        self.assertEqual(program.enrollment_limit, 1)
        self.assertEqual(program.enrollment_set.filter(active=True).count(), 1)


class TrainingRevisionMigrationTests(TransactionTestCase):
    def test_existing_enrollment_gets_revision_without_changing_status(self):
        before = ("club", "0014_adminauthority")
        after = ("club", "0015_enrollment_revision")
        executor = MigrationExecutor(connection)
        latest = executor.loader.graph.leaf_nodes()
        self.addCleanup(lambda: MigrationExecutor(connection).migrate(latest))
        executor.migrate([before])
        apps = executor.loader.project_state([before]).apps
        user = apps.get_model("club", "User").objects.create(email="legacy@example.invalid", username="legacy")
        member = apps.get_model("club", "Member").objects.create(user=user, display_name="Legacy Member")
        sport = apps.get_model("club", "Sport").objects.create(slug="legacy-sport", name="Legacy Sport")
        program = apps.get_model("club", "Program").objects.create(sport=sport, slug="legacy-program", title="Legacy")
        row = apps.get_model("club", "Enrollment").objects.create(member=member, program=program, active=False)
        MigrationExecutor(connection).migrate([after])
        restored = Enrollment.objects.get(pk=row.pk)
        self.assertEqual((restored.member_id, restored.program_id, restored.active, restored.revision),
                         (member.pk, program.pk, False, 1))
