from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone as utc
from threading import Barrier
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.db import close_old_connections
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP
from .models import Booking, Facility, FacilityBlackout, Invoice, Member, Membership, Payment, Plan, Slot, Sport, User

ROOT = "/api/v1/"
ACTIVATE = ROOT + "member/memberships/activation/"
BOOK = ROOT + "member/reservations/"


def make_member(email):
    return Member.objects.create(user=User.objects.create_user(email=email), display_name="Stage Member")


def make_plan(code="SILVER", published=True):
    return Plan.objects.create(plan_code=code, plan_name=code.title(), price=499, currency="INR", published=published,
                               term_months=6, active_booking_limit=3, weekly_booking_limit=4, advance_booking_days=130)


def make_facility():
    sport = Sport.objects.create(slug="court-sport", name="Court sport", category="Court", published=True)
    facility = Facility.objects.create(slug="main-facility", name="Main facility", kind="COURT",
                                       published=True, member_bookable=True, capacity=4)
    facility.sports.add(sport)
    return facility, sport


def login(member):
    client = APIClient()
    client.force_login(member.user)
    return client


def activate(client, plan, key="catalogue-activation-key"):
    return client.post(ACTIVATE, {"planVersionId": plan.pk}, format="json", HTTP_IDEMPOTENCY_KEY=key)


def reserve(client, slot, sport, key="stage1-reservation-key"):
    return client.post(BOOK, {
        "facilityId": slot.facility_id, "sportId": sport.pk, "partySize": 1,
        "startsAt": slot.starts_at.isoformat(), "endsAt": slot.ends_at.isoformat(),
    }, format="json", HTTP_IDEMPOTENCY_KEY=key)


class StageOneTests(TestCase):
    def setUp(self):
        self.now = datetime(2027, 12, 29, 5, tzinfo=utc.utc)
        clock = patch("django.utils.timezone.now", return_value=self.now)
        self.clock = clock.start()
        self.addCleanup(clock.stop)
        self.member = make_member("stage@example.invalid")
        self.client = login(self.member)
        self.plan = make_plan()
        self.facility, self.sport = make_facility()
        self.path = f"{ROOT}member/facilities/{self.facility.pk}/availability/"

    def slot(self, start, minutes=60, open=True):
        return Slot.objects.create(facility=self.facility, starts_at=start, ends_at=start + timedelta(minutes=minutes),
                                   is_open=open)

    def query(self, **extra):
        return self.client.get(self.path, {"view": "calendar", "sportId": self.sport.pk, "durationMinutes": 60,
                                            "partySize": 1} | extra)

    def test_activation_is_owned_immediate_idempotent_and_has_no_invoice(self):
        self.assertEqual(activate(APIClient(), self.plan).status_code, 401)
        strict = APIClient(enforce_csrf_checks=True)
        strict.force_login(self.member.user)
        self.assertEqual(activate(strict, self.plan).status_code, 403)
        self.assertEqual(activate(self.client, make_plan("GOLD", published=False)).status_code, 404)
        public = APIClient().get(ROOT + "public/plan-versions/").json()["items"]
        self.assertEqual([(plan["planCode"], plan["price"]) for plan in public], [("SILVER", "499.00")])
        self.assertEqual(activate(self.client, self.plan).status_code, 201)
        term = Membership.objects.get()
        self.assertEqual(term.member, self.member)
        self.assertEqual(term.activation_kind, Membership.Kind.COMPLIMENTARY)
        self.assertEqual(term.starts_at, self.now)
        self.assertEqual(term.ends_at, self.now.replace(year=2028, month=6))
        self.assertEqual(activate(self.client, self.plan).status_code, 200)
        self.assertEqual(activate(self.client, self.plan, "different-activation-1").status_code, 409)
        self.assertFalse(Invoice.objects.exists())
        self.assertFalse(Payment.objects.exists())
        self.assertEqual(self.client.get(ROOT + "member/pass/").json()["activationKind"], "COMPLIMENTARY")
        self.assertEqual(self.client.get(ROOT + "member/dashboard/").json()["activeMembership"]["id"], str(term.pk))

        self.clock.return_value = term.ends_at + timedelta(seconds=1)
        self.client = login(self.member)
        self.assertEqual(activate(self.client, self.plan).json()["effectiveStatus"], "EXPIRED")
        self.assertEqual(Membership.objects.count(), 1)
        self.assertIsNone(self.client.get(ROOT + "member/dashboard/").json()["activeMembership"])
        self.assertEqual(activate(self.client, self.plan, "different-activation-2").status_code, 201)

    def test_calendar_walks_over_a_hundred_real_dates_and_all_daily_slots(self):
        self.assertIn("Activate", self.query().json()["message"])
        self.assertEqual(activate(self.client, self.plan).status_code, 201)
        first = datetime(2027, 12, 31, 18, 45, tzinfo=utc.utc)
        # The first UTC slot is on January 1 IST. Include a genuine December date before it.
        self.slot(first - timedelta(days=1))
        for offset in range(110):
            self.slot(first + timedelta(days=offset))
        for offset in range(1, 9):
            self.slot(first + timedelta(hours=offset))
        response = self.query()
        self.assertEqual(response.status_code, 200, response.content)
        result = response.json()
        self.assertEqual((result["month"], result["earliestDate"], result["latestDate"], result["timezone"]),
                         ("2027-12", "2027-12-31", "2028-04-19", "Asia/Kolkata"))
        visits = []
        while True:
            visits.extend(day["date"] for day in result["days"] if day["status"] == "AVAILABLE")
            if result["nextMonth"] is None:
                break
            result = self.query(month=result["nextMonth"]).json()
        self.assertEqual(len(visits), 111)
        self.assertEqual(len(set(visits)), 111)
        self.assertEqual(result["previousMonth"], "2028-03")
        self.assertEqual(len(self.query(date="2028-01-01").json()["slots"]), 9)

    def test_filters_member_eligibility_and_synchronizes_booking_and_cancellation(self):
        first = datetime(2028, 1, 1, 4, tzinfo=utc.utc)
        available = self.slot(first)
        self.slot(first + timedelta(days=1), open=False)
        occupied = self.slot(first + timedelta(days=2))
        blocked = self.slot(first + timedelta(days=3))
        short = self.slot(first + timedelta(days=4), minutes=30)
        FacilityBlackout.objects.create(facility=self.facility, starts_at=blocked.starts_at,
                                        ends_at=blocked.ends_at, reason="Maintenance")
        other = login(make_member("stage-other@example.invalid"))
        self.assertEqual(activate(other, self.plan).status_code, 201)
        self.assertEqual(reserve(other, occupied, self.sport).status_code, 201)
        self.assertEqual(reserve(self.client, available, self.sport).status_code, 409)
        self.assertEqual(activate(self.client, self.plan).status_code, 201)
        states = {row["date"]: row["status"] for row in self.query().json()["days"]}
        self.assertEqual(states, {"2028-01-01": "AVAILABLE", "2028-01-02": "UNAVAILABLE",
                                  "2028-01-03": "FULLY_BOOKED", "2028-01-04": "UNAVAILABLE"})
        self.assertEqual(self.query(durationMinutes=30).json()["earliestDate"], "2028-01-05")
        self.assertEqual(len(self.query(date="2028-01-05", durationMinutes=30).json()["slots"]), 1)
        self.assertEqual(self.query(partySize=5).status_code, 409)
        self.assertEqual(self.query(sportId=999_999).status_code, 404)

        booked = reserve(self.client, available, self.sport)
        self.assertEqual(booked.status_code, 201, booked.content)
        self.assertEqual(reserve(self.client, available, self.sport).status_code, 200)
        self.assertEqual(self.query(date="2028-01-01").json()["slots"], [])
        staff = User.objects.create_user(email="stage-ops@example.invalid")
        staff.groups.add(Group.objects.create(name=ADMIN_GROUP))
        admin = APIClient()
        admin.force_login(staff)
        booking_id = booked.json()["id"]
        def staff_booking():
            response = admin.get(ROOT + "admin/reservations/")
            self.assertEqual(response.status_code, 200, response.content)
            return next(row for row in response.json()["items"] if row["id"] == booking_id)

        self.assertEqual(staff_booking()["status"], "CONFIRMED")
        self.assertEqual(staff_booking()["memberName"], self.member.display_name)
        self.assertEqual(staff_booking()["facilityName"], self.facility.name)
        self.assertEqual(self.client.get(BOOK).json()["items"][0]["id"], booking_id)
        self.assertEqual(self.client.get(ROOT + "member/dashboard/").json()["upcomingBookings"][0]["id"], booking_id)
        self.assertEqual(self.client.post(BOOK + booking_id + "/cancellation/").status_code, 200)
        self.assertEqual(staff_booking()["status"], "CANCELED")
        self.assertEqual(len(self.query(date="2028-01-01").json()["slots"]), 1)
        Membership.objects.filter(member=self.member).update(ends_at=self.now + timedelta(minutes=1))
        self.clock.return_value = self.now + timedelta(minutes=2)
        self.assertEqual(reserve(self.client, short, self.sport, "stage1-expired-membership").json()["code"],
                         "eligibility_changed")


class StageOneConcurrencyTests(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_concurrent_activations_and_competing_complimentary_bookings(self):
        plan = make_plan()
        first = make_member("stage-race-one@example.invalid")
        second = make_member("stage-race-two@example.invalid")
        gate = Barrier(2)

        def activate_at_once(key):
            close_old_connections()
            try:
                client = login(first)
                gate.wait(timeout=10)
                return activate(client, plan, key).status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(activate_at_once, ["stage-race-activation-1", "stage-race-activation-2"])), [201, 409])
        self.assertEqual(Membership.objects.filter(member=first).count(), 1)
        self.assertFalse(Invoice.objects.exists())
        self.assertEqual(activate(login(second), plan).status_code, 201)
        facility, sport = make_facility()
        start = timezone.now() + timedelta(days=2)
        slot = Slot.objects.create(facility=facility, starts_at=start, ends_at=start + timedelta(hours=1))

        def book_at_once(member):
            close_old_connections()
            try:
                client = login(member)
                gate.wait(timeout=10)
                return reserve(client, slot, sport).status_code
            finally:
                close_old_connections()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertEqual(sorted(pool.map(book_at_once, [first, second])), [201, 409])
        self.assertEqual(Booking.objects.filter(held_slot=slot).count(), 1)
