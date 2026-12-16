from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
from threading import Barrier

from django.contrib.auth.models import Group
from django.db import close_old_connections, connection, connections, transaction
from django.db.models.deletion import ProtectedError
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP, Conflict
from .models import Booking, Enrollment, Event, Facility, Invoice, Member, Payment, Plan, Program, Sport, User
from .services import add_slot, change_membership, create_booking, issue_membership


def make_club():
    sport = Sport.objects.create(slug="tennis", name="Tennis", category="Court", published=True)
    facility = Facility.objects.create(slug="court", name="Court", kind="COURT", capacity=4, member_bookable=True, published=True)
    facility.sports.add(sport)
    plan = Plan.objects.create(plan_code="SILVER", plan_name="Silver", price=0, currency="INR", published=True,
                               term_months=1, active_booking_limit=2, weekly_booking_limit=3, advance_booking_days=7)
    now = timezone.now().replace(microsecond=0)
    member_ids = []
    for name in ("first", "second"):
        user = User.objects.create_user(email=f"{name}@example.com")
        member = Member.objects.create(user=user, display_name=name)
        term = issue_membership(member.pk, plan.pk, now - timedelta(hours=1), now + timedelta(days=15))
        change_membership(term.pk, "APPROVE")
        member_ids.append(member.pk)
    slot = add_slot(facility.pk, now + timedelta(days=1), now + timedelta(days=1, hours=1))
    return sport, facility, plan, member_ids, slot


class OperationTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.sport, cls.facility, cls.plan, cls.members, cls.slot = make_club()
        cls.admin = User.objects.create_user(email="ops@example.com")
        cls.admin.groups.add(Group.objects.create(name=ADMIN_GROUP))

    def setUp(self):
        self.client = APIClient()
        self.root = "/api/v1/"

    def member(self, index):
        self.client.force_login(Member.objects.get(pk=self.members[index]).user)

    def admin_login(self):
        self.client.force_login(self.admin)

    def post(self, path, payload, **kwargs):
        return self.client.post(self.root + path, payload, format="json", **kwargs)

    def test_public_catalogue_signed_cursor_and_slug(self):
        Sport.objects.create(slug="tennis-2", name="Tennis", category="Court", published=True)
        hidden = Sport.objects.create(slug="hidden", name="Hidden", category="Court")
        self.facility.sports.add(hidden)
        path = self.root + "public/sports/"
        query = {"q": "Ten", "category": "Court", "limit": 1}
        page = self.client.get(path, query)
        self.assertEqual(page.status_code, 200, page.content)
        self.assertEqual(page.json()["items"][0]["id"], str(self.sport.id))
        cursor = page.json()["nextCursor"]
        self.assertIsNotNone(cursor)
        second = self.client.get(path, query | {"cursor": cursor})
        self.assertEqual(second.json()["items"][0]["slug"], "tennis-2")
        self.assertEqual(self.client.get(path, query | {"cursor": cursor, "category": "Field"}).status_code, 422)
        self.assertEqual(self.client.get(path + "hidden/").status_code, 404)
        detail = self.client.get(self.root + "public/facilities/court/")
        self.assertEqual(detail.json()["sportIds"], [str(self.sport.id)])

    def test_admin_crud_and_role_boundaries(self):
        payload = {"name": "Squash", "slug": "squash", "category": "Court", "published": True}
        self.assertEqual(self.post("admin/sports/", payload).status_code, 401)
        self.member(0)
        self.assertEqual(self.post("admin/sports/", payload).status_code, 403)
        self.admin_login()
        created = self.post("admin/sports/", payload)
        self.assertEqual(created.status_code, 201, created.content)
        pk = created.json()["id"]
        updated = self.client.patch(self.root + f"admin/sports/{pk}/", {"name": "Squash club"}, format="json")
        self.assertEqual(updated.json()["name"], "Squash club")
        self.assertEqual(self.client.delete(self.root + f"admin/sports/{pk}/").status_code, 204)
        self.assertFalse(Sport.objects.get(pk=pk).published)
        self.assertEqual(self.client.get(self.root + "admin/dashboard/").json()["activeMembers"], 2)

    def test_catalogue_edits_and_deactivation_preserve_linked_rows(self):
        self.admin_login()
        configurations = {
            "facilities": {"name": "Practice ground", "kind": "GROUND", "capacity": 12,
                           "sportIds": [str(self.sport.pk)], "memberBookable": True},
            "coaches": {"displayName": "Practice coach", "sportIds": [str(self.sport.pk)], "qualificationLabels": ["Level 1"]},
            "programs": {"title": "Practice program", "sportId": str(self.sport.pk), "enrollmentLimit": 10},
        }
        for kind, fields in configurations.items():
            with self.subTest(kind=kind):
                slug = "practice-" + kind
                path = self.root + f"admin/{kind}/"
                public = self.root + f"public/{kind}/{slug}/"
                body = fields | {"slug": slug, "published": True}
                invalid = {"sportId": "999999"} if kind == "programs" else {"sportIds": ["999999"]}
                result = self.client.post(path, body | invalid, format="json")
                self.assertEqual(result.status_code, 422, result.content)
                result = self.client.post(path, body, format="json")
                self.assertEqual(result.status_code, 201, result.content)
                detail = path + result.json()["id"] + "/"
                self.assertEqual(self.client.get(public).status_code, 200)
                label = next(key for key in ("name", "displayName", "title") if key in fields)
                self.assertEqual(self.client.patch(detail, {label: "Updated"}, format="json").status_code, 200)
                self.assertEqual(self.client.get(public).json()[label], "Updated")
                self.member(0)
                self.assertEqual(self.client.patch(detail, {"published": False}, format="json").status_code, 403)
                self.assertEqual(self.client.delete(detail).status_code, 403)
                self.admin_login()
                self.assertEqual(self.client.delete(detail).status_code, 204)
                self.assertEqual(self.client.get(public).status_code, 404)
                self.assertFalse(self.client.get(detail).json()["published"])
                self.assertEqual(self.client.patch(detail, {"published": True}, format="json").status_code, 200)
                self.assertEqual(self.client.get(public).status_code, 200)

    def test_catalogue_deactivation_preserves_enrollments_and_blocks_closing_booked_facility(self):
        program = Program.objects.create(sport=self.sport, slug="team-training", title="Team training", published=True)
        for member_id in self.members:
            Enrollment.objects.create(member_id=member_id, program=program)
        alternate = Sport.objects.create(name="Squash", slug="squash", category="Court")
        self.member(0)
        result = self.post("member/reservations/", self.booking_payload(), HTTP_IDEMPOTENCY_KEY="catalogue-check-001")
        self.assertEqual(result.status_code, 201, result.content)
        self.admin_login()
        facility_path = self.root + f"admin/facilities/{self.facility.pk}/"
        self.assertEqual(self.client.patch(facility_path, {"published": False}, format="json").status_code, 422)
        self.assertEqual(self.client.delete(facility_path).status_code, 422)
        program_path = self.root + f"admin/programs/{program.pk}/"
        self.assertEqual(self.client.patch(program_path, {"sportId": str(alternate.pk)}, format="json").status_code, 422)
        self.assertEqual(self.client.patch(program_path, {"enrollmentLimit": 1}, format="json").status_code, 422)
        self.assertEqual(self.client.delete(program_path).status_code, 204)
        self.assertEqual(Enrollment.objects.filter(program=program, active=True).count(), 2)

    def booking_payload(self):
        return {"facilityId": str(self.facility.pk), "sportId": str(self.sport.pk),
                "startsAt": self.slot.starts_at.isoformat(), "endsAt": self.slot.ends_at.isoformat(), "partySize": 2}

    def test_admin_members_directory_and_profile_edit(self):
        target = Member.objects.get(pk=self.members[0])
        path = self.root + "admin/members/"
        detail = path + str(target.pk) + "/"
        self.member(1)
        self.assertEqual(self.client.get(path).status_code, 403)
        self.assertEqual(self.client.patch(detail, {"isActive": False}, format="json").status_code, 403)
        self.admin_login()
        result = self.client.get(path, {"q": target.user.email, "status": "ACTIVE", "membership": "ACTIVE"})
        self.assertEqual([row["id"] for row in result.json()["items"]], [str(target.pk)])
        self.assertEqual(self.client.get(detail).json()["latestMembership"]["planName"], "Silver")
        saved = self.client.patch(detail, {"firstName": "Updated", "dateOfBirth": "2000-05-14", "isActive": False,
                                          "email": "ignored@example.com", "roles": ["admin"], "password": "ignored"},
                                  format="json")
        self.assertEqual(saved.status_code, 200, saved.content)
        target.refresh_from_db()
        self.assertEqual(target.date_of_birth.isoformat(), "2000-05-14")
        self.assertEqual(target.user.first_name, "Updated")
        self.assertFalse(target.user.is_active)
        self.assertEqual(target.user.email, "first@example.com")
        self.assertFalse(target.user.groups.exists() or target.user.has_usable_password())

    def test_booking_capacity_idempotency_conflict_cancellation_and_owner_scope(self):
        self.member(0)
        path = "member/reservations/"
        data = self.booking_payload()
        key = {"HTTP_IDEMPOTENCY_KEY": "booking-first-0001"}
        self.assertEqual(self.post(path, data | {"partySize": 5}, **key).status_code, 422)
        created = self.post(path, data, **key)
        self.assertEqual(created.status_code, 201, created.content)
        booking_id = created.json()["id"]
        self.assertEqual(self.post(path, data, **key).json()["id"], booking_id)
        self.assertEqual(self.post(path, data | {"partySize": 1}, **key).json()["code"], "idempotency_key_reused")
        self.member(1)
        self.assertEqual(self.client.get(self.root + path + booking_id + "/").status_code, 404)
        self.assertEqual(self.post(path + booking_id + "/cancellation/", {}).status_code, 404)
        other_key = {"HTTP_IDEMPOTENCY_KEY": "booking-second-0001"}
        self.assertEqual(self.post(path, data, **other_key).json()["code"], "booking_conflict")
        self.member(0)
        result = self.post(path + booking_id + "/cancellation/", {})
        self.assertEqual(result.json()["status"], "CANCELED")
        self.member(1)
        self.assertEqual(self.post(path, data, **other_key).status_code, 201)

    def test_staff_cannot_reduce_capacity_under_a_confirmed_party(self):
        self.member(0)
        response = self.post("member/reservations/", self.booking_payload(), HTTP_IDEMPOTENCY_KEY="capacity-check-0001")
        self.assertEqual(response.status_code, 201)
        self.admin_login()
        response = self.client.patch(self.root + f"admin/facilities/{self.facility.pk}/", {"capacity": 1}, format="json")
        self.assertEqual(response.status_code, 422)
        schedule = self.client.get(self.root + "admin/schedule/blocks/", {
            "from": self.slot.starts_at.isoformat(), "to": self.slot.ends_at.isoformat(),
            "resourceType": "FACILITY", "resourceId": self.facility.pk,
        })
        self.assertEqual(schedule.json()["items"][0]["ownerType"], "RESERVATION")

    def test_availability_and_staff_slot_collision(self):
        self.member(0)
        url = self.root + f"member/facilities/{self.facility.pk}/availability/"
        response = self.client.get(url, {
            "sportId": self.sport.pk, "from": self.slot.starts_at.isoformat(), "to": self.slot.ends_at.isoformat(),
            "durationMinutes": 60, "partySize": 2,
        })
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(len(response.json()["slots"]), 1)
        self.admin_login()
        payload = self.booking_payload()
        self.assertEqual(self.post("admin/slots/", payload).json()["code"], "schedule_conflict")

    def test_manual_payment_states_overpayment_and_history_isolation(self):
        self.plan.price = Decimal("150.00")
        self.plan.save()
        self.admin_login()
        start = self.slot.starts_at + timedelta(days=20)
        membership = self.post("admin/memberships/", {
            "memberId": self.members[0], "planVersionId": self.plan.pk,
            "startsAt": start.isoformat(), "endsAt": (start + timedelta(days=28)).isoformat(),
        })
        self.assertEqual(membership.status_code, 201, membership.content)
        invoice = Invoice.objects.get(membership_id=membership.json()["id"])
        payments = f"admin/invoices/{invoice.pk}/payments/"
        payload = {"sourceReference": "manual-1", "amount": "100.00", "method": "CASH",
                   "receivedAt": timezone.now().isoformat()}
        self.assertEqual(self.client.get(self.root + f"admin/invoices/{invoice.pk}/").json()["collectionState"], "UNPAID")
        self.assertEqual(self.post(payments, payload).status_code, 201)
        self.assertEqual(self.post(payments, payload).status_code, 200)
        self.assertEqual(self.post(payments, payload | {"sourceReference": "manual-2", "amount": "51.00"}).status_code, 409)
        self.member(0)
        detail = self.client.get(self.root + f"member/invoices/{invoice.pk}/").json()
        self.assertEqual((detail["collectionState"], detail["outstanding"]), ("PARTIAL", "50.00"))
        self.member(1)
        self.assertEqual(self.client.get(self.root + f"member/invoices/{invoice.pk}/").status_code, 404)
        self.assertEqual(self.client.get(self.root + f"member/payments/?invoiceId={invoice.pk}").json()["items"], [])
        self.admin_login()
        self.assertEqual(self.post(payments, payload | {"sourceReference": "manual-2", "amount": "50.00"}).status_code, 201)
        self.assertEqual(self.client.get(self.root + f"admin/invoices/{invoice.pk}/").json()["collectionState"], "SETTLED")
        with self.assertRaises(ProtectedError):
            invoice.delete()
        self.assertEqual(Payment.objects.filter(invoice=invoice).count(), 2)


class BookingConcurrencyTests(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_two_members_compete_for_one_mysql_slot(self):
        if connection.vendor != "mysql":
            self.skipTest("This check requires MySQL/InnoDB.")
        sport, facility, _, members, slot = make_club()
        barrier = Barrier(2)

        def reserve(member):
            close_old_connections()
            try:
                with transaction.atomic():
                    Member.objects.select_for_update().get(pk=member)
                    # Both transactions hold independent member locks before competing for the facility.
                    barrier.wait(timeout=10)
                    create_booking(member, facility.pk, sport.pk, slot.starts_at, slot.ends_at, 1, f"concurrency-{member}")
                return "success"
            except Conflict as error:
                return str(error.get_codes())
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            self.assertCountEqual(executor.map(reserve, members), ["success", "booking_conflict"])
        self.assertEqual(Booking.objects.filter(slot=slot).count(), 1)
        self.assertEqual(Booking.objects.filter(held_slot=slot, status=Booking.Status.CONFIRMED).count(), 1)
