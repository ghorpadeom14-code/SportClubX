from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone as datetime_timezone
from decimal import Decimal
from threading import Barrier

from django.contrib.auth.models import Group
from django.db import close_old_connections, connection, connections, transaction
from django.db.models.deletion import ProtectedError
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP, Conflict
from .models import Booking, Coach, Enrollment, Event, Facility, Invoice, Member, Membership, Payment, Plan, Program, Slot, Sport, User
from .scheduling import CLUB_TIME_ZONE, within_operating_hours
from .services import add_slot, change_membership, create_booking, issue_membership, reschedule_booking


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

    def test_operating_hours_use_mumbai_wall_time_with_utc_datetimes(self):
        start = datetime(2030, 1, 7, 2, 30, tzinfo=datetime_timezone.utc)
        hours = [{"weekday": 0, "opensAt": "08:00", "closesAt": "09:00"}]
        self.assertEqual(str(CLUB_TIME_ZONE), "Asia/Kolkata")
        self.assertTrue(within_operating_hours(hours, start, start + timedelta(hours=1)))
        self.assertFalse(within_operating_hours(hours, start, start + timedelta(hours=2)))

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

    def test_public_facility_and_coach_pages_prefetch_visible_sport_references(self):
        hidden = Sport.objects.create(slug="draft-sport", name="Draft sport", category="Court")
        other = Sport.objects.create(slug="badminton", name="Badminton", category="Court", published=True)
        for resource, model, name_field, fields in (
            ("facilities", Facility, "name", {"kind": "COURT", "capacity": 2}),
            ("coaches", Coach, "display_name", {}),
        ):
            with self.subTest(resource=resource):
                model.objects.bulk_create([
                    model(slug=f"qa-{index:03}", published=index < 100,
                          **{name_field: f"Entry {index // 2:03}", **fields})
                    for index in range(101)
                ])
                entries = list(model.objects.filter(slug__startswith="qa-").order_by(name_field, "pk"))
                expected = {}
                links = []
                for index, entry in enumerate(entries):
                    visible = ((), (self.sport.pk,), (self.sport.pk, other.pk))[index % 3]
                    expected[str(entry.pk)] = {str(pk) for pk in visible}
                    links.extend(model.sports.through(sport_id=sport_id, **{f"{model._meta.model_name}_id": entry.pk})
                                 for sport_id in (hidden.pk, *visible))
                model.sports.through.objects.bulk_create(links)

                url = self.root + f"public/{resource}/"
                visible_entries = [str(entry.pk) for entry in entries if entry.published]
                for limit in (50, 100):
                    with self.assertNumQueries(2):
                        response = self.client.get(url, {"q": "Entry", "limit": limit})
                    self.assertEqual(response.status_code, 200, response.content)
                    page = response.json()
                    self.assertEqual([item["id"] for item in page["items"]], visible_entries[:limit])
                    for item in page["items"]:
                        self.assertCountEqual(item["sportIds"], expected[item["id"]])
                    if limit == 50:
                        self.assertIsNotNone(page["nextCursor"])
                        second = self.client.get(url, {"q": "Entry", "limit": limit, "cursor": page["nextCursor"]}).json()
                        self.assertEqual([item["id"] for item in second["items"]], visible_entries[limit:])
                        self.assertIsNone(second["nextCursor"])
                    else:
                        self.assertIsNone(page["nextCursor"])

                self.assertEqual(self.client.get(url + entries[-1].slug + "/").status_code, 404)
                self.assertEqual(self.client.get(url + entries[0].slug + "/").json()["sportIds"], [])
                self.assertEqual(self.client.get(url, {"sportId": hidden.pk}).json()["items"], [])
                filtered = self.client.get(url, {"sportId": other.pk, "limit": 100}).json()
                self.assertEqual([item["id"] for item in filtered["items"]],
                                 [pk for pk in visible_entries if str(other.pk) in expected[pk]])

        self.admin_login()
        for resource in ("facilities", "coaches"):
            staff_items = self.client.get(self.root + f"admin/{resource}/", {"q": "Entry"}).json()["items"]
            self.assertCountEqual(staff_items[2]["sportIds"], [str(self.sport.pk), str(other.pk), str(hidden.pk)])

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
        self.assertEqual(response.json()["timezone"], "Asia/Kolkata")
        self.assertEqual(len(response.json()["slots"]), 1)
        self.admin_login()
        payload = self.booking_payload()
        self.assertEqual(self.post("admin/slots/", payload).json()["code"], "schedule_conflict")

    def test_hours_blackouts_and_booking_write_share_the_same_schedule(self):
        admin_path = self.root + f"admin/facilities/{self.facility.pk}/"
        availability = self.root + f"member/facilities/{self.facility.pk}/availability/"
        bounds = {"sportId": self.sport.pk, "from": self.slot.starts_at.isoformat(), "to": self.slot.ends_at.isoformat(),
                  "durationMinutes": 60, "partySize": 2}
        close = {"weeklyHours": []}
        self.member(0)
        self.assertEqual(self.client.put(admin_path + "operating-hours/", close, format="json").status_code, 403)
        self.assertEqual(self.client.post(admin_path + "blackouts/", {"date": "2030-12-16"}, format="json").status_code, 403)
        self.admin_login()
        self.assertEqual(self.client.put(admin_path + "operating-hours/", close, format="json").status_code, 200)
        self.member(0)
        self.assertEqual(self.client.get(availability, bounds).json()["slots"], [])
        key = {"HTTP_IDEMPOTENCY_KEY": "schedule-block-test-01"}
        self.assertEqual(self.post("member/reservations/", self.booking_payload(), **key).json()["code"], "facility_unavailable")
        self.admin_login()
        hours = {"weeklyHours": [{"weekday": day, "opensAt": "00:00", "closesAt": "24:00"} for day in range(7)]}
        # Leave the existing slots authoritative if an interval crosses the configured local midnight.
        updated = self.client.put(admin_path + "operating-hours/", hours, format="json")
        self.assertEqual(updated.status_code, 200, updated.content)
        self.assertEqual(self.client.get(admin_path + "operating-hours/").json()["weeklyHours"], hours["weeklyHours"])
        self.client.put(admin_path + "operating-hours/", {"weeklyHours": None}, format="json")
        with timezone.override("Asia/Kolkata"):
            closed = self.client.post(admin_path + "blackouts/", {
                "date": timezone.localdate(self.slot.starts_at).isoformat(), "reason": "Maintenance",
            }, format="json")
        self.assertEqual(closed.status_code, 201, closed.content)
        self.assertIn("18:30:00", closed.json()["startsAt"])
        self.member(0)
        self.assertEqual(self.client.get(availability, bounds).json()["slots"], [])
        self.assertEqual(self.post("member/reservations/", self.booking_payload(), **key).json()["code"], "facility_unavailable")
        self.admin_login()
        self.assertEqual(self.client.delete(admin_path + f"blackouts/{closed.json()['id']}/").status_code, 200)
        self.assertEqual(len(self.client.get(admin_path + "blackouts/?state=RELEASED").json()["items"]), 1)
        self.member(0)
        self.assertEqual(self.post("member/reservations/", self.booking_payload(), **key).status_code, 201)
        self.admin_login()
        interval = {key: self.booking_payload()[key] for key in ("startsAt", "endsAt")}
        self.assertEqual(self.client.post(admin_path + "blackouts/", interval | {"reason": "Maintenance"},
                                          format="json").json()["code"], "booking_conflict")
        self.assertEqual(self.client.put(admin_path + "operating-hours/", close, format="json").json()["code"], "booking_conflict")

    def test_rescheduling_is_owner_scoped_atomic_and_preserves_history(self):
        destination = add_slot(self.facility.pk, self.slot.ends_at, self.slot.ends_at + timedelta(hours=1))
        data = self.booking_payload()
        self.member(0)
        booked = self.post("member/reservations/", data, HTTP_IDEMPOTENCY_KEY="origin-reschedule-01")
        old_id = booked.json()["id"]
        route = f"member/reservations/{old_id}/reschedule/"
        key = {"HTTP_IDEMPOTENCY_KEY": "target-reschedule-01"}
        moved = data | {"startsAt": destination.starts_at.isoformat(), "endsAt": destination.ends_at.isoformat()}
        self.member(1)
        self.assertEqual(self.post(route, moved, **key).status_code, 404)
        self.member(0)
        self.assertEqual(self.post(route, moved | {"partySize": 999}, **key).status_code, 422)
        self.assertEqual(Booking.objects.get(pk=old_id).held_slot_id, self.slot.pk)
        term = Membership.objects.get(member_id=self.members[0])
        Membership.objects.filter(pk=term.pk).update(active_booking_limit=1, weekly_booking_limit=1)
        replacement = self.post(route, moved, **key)
        self.assertEqual(replacement.status_code, 201, replacement.content)
        self.assertEqual(replacement.json()["rescheduledFromId"], old_id)
        self.assertEqual(self.post(route, moved, **key).json()["id"], replacement.json()["id"])
        self.assertEqual(self.post(route, moved | {"partySize": 1}, **key).json()["code"], "idempotency_key_reused")
        original = Booking.objects.get(pk=old_id)
        self.assertEqual(original.status, Booking.Status.CANCELED)
        self.assertEqual(original.slot_id, self.slot.pk)
        self.assertIsNone(original.held_slot)
        self.assertTrue(Invoice.objects.filter(membership=term).exists())

    def test_reschedule_and_cancel_respect_the_member_cutoff_and_reject_naive_dates(self):
        self.member(0)
        data = self.booking_payload()
        key = {"HTTP_IDEMPOTENCY_KEY": "cutoff-booking-0001"}
        naive = self.slot.starts_at.replace(tzinfo=None).isoformat()
        self.assertEqual(self.post("member/reservations/", data | {"startsAt": naive}, **key).status_code, 422)
        booked = self.post("member/reservations/", data, **key)
        booking_id = booked.json()["id"]
        now = timezone.now()
        Slot.objects.filter(pk=self.slot.pk).update(starts_at=now + timedelta(hours=1), ends_at=now + timedelta(hours=2))
        self.assertEqual(self.post(f"member/reservations/{booking_id}/cancellation/", {}).json()["code"], "cancellation_closed")
        self.assertEqual(self.post(f"member/reservations/{booking_id}/reschedule/", data,
                                   HTTP_IDEMPOTENCY_KEY="cutoff-reschedule-01").json()["code"], "rescheduling_closed")

    def test_even_legacy_overlapping_slots_cannot_overbook_a_facility(self):
        overlap = Slot.objects.create(facility=self.facility, starts_at=self.slot.starts_at + timedelta(minutes=30),
                                      ends_at=self.slot.ends_at + timedelta(minutes=30))
        self.member(0)
        data = self.booking_payload()
        self.assertEqual(self.post("member/reservations/", data, HTTP_IDEMPOTENCY_KEY="legacy-slot-first").status_code, 201)
        self.member(1)
        response = self.client.get(self.root + f"member/facilities/{self.facility.pk}/availability/", {
            "sportId": self.sport.pk, "from": self.slot.starts_at.isoformat(), "to": overlap.ends_at.isoformat(),
            "durationMinutes": 60, "partySize": 2,
        })
        self.assertEqual(response.json()["slots"], [])
        attempted = data | {"startsAt": overlap.starts_at.isoformat(), "endsAt": overlap.ends_at.isoformat()}
        self.assertEqual(self.post("member/reservations/", attempted, HTTP_IDEMPOTENCY_KEY="legacy-slot-second").json()["code"],
                         "booking_conflict")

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
        payload = {"sourceReference": "manual-1", "amount": "100.00", "method": "CASH", "verify": True,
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

    def test_renewal_creates_history_with_default_duration_and_scoped_reads(self):
        term = Membership.objects.get(member_id=self.members[0])
        action = f"admin/memberships/{term.pk}/actions/"
        self.member(0)
        self.assertEqual(self.post(action, {"action": "RENEW"}).status_code, 403)
        self.admin_login()
        renewed = self.post(action, {"action": "RENEW"})
        self.assertEqual(renewed.status_code, 201, renewed.content)
        renewal = Membership.objects.get(pk=renewed.json()["id"])
        self.assertEqual(renewal.starts_at, term.ends_at)
        self.assertEqual(renewal.status, Membership.Status.PENDING)
        self.assertEqual(renewal.invoice.total, self.plan.price)
        self.assertEqual(self.post(action, {"action": "RENEW"}).status_code, 409)
        self.member(1)
        self.assertEqual(self.client.get(self.root + f"member/memberships/{renewal.pk}/").status_code, 404)
        self.member(0)
        self.assertEqual(self.client.get(self.root + f"member/memberships/{renewal.pk}/").status_code, 200)
        self.admin_login()
        self.assertEqual(self.post(f"admin/memberships/{renewal.pk}/actions/", {"action": "CANCEL"}).status_code, 200)
        self.assertTrue(Membership.objects.filter(pk=term.pk, status=Membership.Status.ACTIVE).exists())

    def test_plan_retirement_and_status_rules_preserve_history(self):
        term = Membership.objects.get(member_id=self.members[0])
        path = self.root + f"admin/plan-versions/{self.plan.pk}/"
        self.admin_login()
        self.assertEqual(self.client.patch(path, {"planCode": "GOLD"}, format="json").status_code, 422)
        self.assertEqual(self.client.delete(path).status_code, 204)
        self.assertFalse(Plan.objects.get(pk=self.plan.pk).published)
        self.assertEqual(self.client.get(self.root + f"public/plan-versions/{self.plan.pk}/").status_code, 404)
        self.assertEqual(self.post(f"admin/memberships/{term.pk}/actions/", {"action": "RENEW"}).json()["code"],
                         "plan_unavailable")
        self.assertEqual(self.client.get(self.root + f"admin/memberships/{term.pk}/").status_code, 200)
        self.assertEqual(self.client.get(self.root + "admin/memberships/?status=BAD").status_code, 422)
        Membership.objects.filter(pk=term.pk).update(status=Membership.Status.PENDING,
            starts_at=timezone.now() - timedelta(days=2), ends_at=timezone.now() - timedelta(days=1))
        expired = self.client.get(self.root + "admin/memberships/?status=EXPIRED").json()["items"]
        self.assertEqual([(item["id"], item["effectiveStatus"]) for item in expired], [(str(term.pk), "EXPIRED")])

    def test_ineligible_members_and_booked_active_terms_are_protected(self):
        term = Membership.objects.get(member_id=self.members[0])
        self.member(0)
        booked = self.post("member/reservations/", self.booking_payload(), HTTP_IDEMPOTENCY_KEY="membership-cancel-001")
        self.assertEqual(booked.status_code, 201, booked.content)
        self.admin_login()
        action = f"admin/memberships/{term.pk}/actions/"
        self.assertEqual(self.post(action, {"action": "CANCEL"}).json()["code"], "membership_in_use")
        Member.objects.filter(pk=term.member_id).update(status=Member.Status.SUSPENDED)
        self.assertEqual(self.post(action, {"action": "RENEW"}).json()["code"], "member_ineligible")

    def test_default_plan_duration_clamps_end_of_month(self):
        year = timezone.now().year + 1
        self.admin_login()
        with timezone.override("UTC"):
            result = self.post("admin/memberships/", {
                "memberId": self.members[0], "planVersionId": self.plan.pk,
                "startsAt": datetime(year, 1, 31, 12, tzinfo=datetime_timezone.utc).isoformat(),
            })
        self.assertEqual(result.status_code, 201, result.content)
        from calendar import monthrange
        self.assertEqual(Membership.objects.get(pk=result.json()["id"]).ends_at,
                         datetime(year, 2, monthrange(year, 2)[1], 12, tzinfo=datetime_timezone.utc))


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

    @skipUnlessDBFeature("has_select_for_update")
    def test_reschedule_and_direct_booking_compete_for_one_mysql_slot(self):
        if connection.vendor != "mysql":
            self.skipTest("This check requires MySQL/InnoDB.")
        sport, facility, _, members, slot = make_club()
        destination = add_slot(facility.pk, slot.ends_at, slot.ends_at + timedelta(hours=1))
        old, _ = create_booking(members[0], facility.pk, sport.pk, slot.starts_at, slot.ends_at, 1, "race-original")
        actor = Member.objects.get(pk=members[0]).user
        barrier = Barrier(2)

        def compete(move):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                args = (facility.pk, sport.pk, destination.starts_at, destination.ends_at, 1, f"race-{move}")
                if move:
                    reschedule_booking(old.pk, actor, *args, member_id=members[0])
                else:
                    create_booking(members[1], *args)
                return "success"
            except Conflict as error:
                return error.get_codes()
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as executor:
            moved, booked = executor.map(compete, [True, False])
        self.assertCountEqual([moved, booked], ["success", "booking_conflict"])
        self.assertEqual(Booking.objects.filter(held_slot=destination).count(), 1)
        old.refresh_from_db()
        self.assertEqual(old.status, Booking.Status.CANCELED if moved == "success" else Booking.Status.CONFIRMED)
