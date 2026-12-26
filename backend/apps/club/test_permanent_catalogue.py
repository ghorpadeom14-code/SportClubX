from datetime import timedelta, timezone as datetime_timezone
from io import StringIO
from unittest.mock import patch

from django.contrib.auth.models import Group
from django.core.management import call_command
from django.core.management.base import CommandError
from django.db import connection
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP
from .models import Booking, Coach, Event, EventRegistration, Facility, Invoice, Member, Plan, Program, Slot, Sport, User
from .scheduling import CLUB_TIME_ZONE


class PermanentCatalogueTests(TestCase):
    def setUp(self):
        self.badminton = Sport.objects.create(slug="badminton", name="Badminton", category="Court", published=True)
        self.cricket = Sport.objects.create(slug="cricket", name="Cricket", category="Field", published=True)
        self.coach = Coach.objects.create(slug="existing-coach", display_name="Existing", photo="coaches/original.jpg")
        self.coach.sports.add(self.cricket)
        self.start = timezone.localdate() + timedelta(days=2)

    def populate(self, apply=False, target=None):
        config = connection.settings_dict
        expected = f"{config['HOST'] or 'local'}:{config['PORT'] or 'default'}/{config['NAME']}"
        output = StringIO()
        call_command("populate_production_catalogue", start_date=self.start, apply=apply,
                     confirm_target=target or expected, stdout=output)
        return output.getvalue()

    def counts(self):
        return [model.objects.count() for model in (Facility, Program, Event, Plan, Slot)]

    def test_read_only_dry_run_and_idempotent_create_preserve_existing_rows(self):
        original_sports = list(Sport.objects.order_by("pk").values())
        original_coach = Coach.objects.values().get(pk=self.coach.pk)
        self.assertIn("Would create Facility badminton-court-01", self.populate())
        self.assertEqual(self.counts(), [0, 0, 0, 0, 0])
        with self.assertRaisesMessage(CommandError, "exact database target"):
            self.populate(apply=True, target="wrong")
        self.assertEqual(self.counts(), [0, 0, 0, 0, 0])
        self.populate(apply=True)
        self.assertEqual(self.counts(), [2, 2, 2, 3, 28])
        self.assertEqual(
            {timezone.localtime(slot.starts_at, CLUB_TIME_ZONE).strftime("%H:%M") for slot in Slot.objects.all()},
            {"08:00", "17:00"},
        )
        self.assertEqual(
            {slot.starts_at.astimezone(datetime_timezone.utc).strftime("%H:%M") for slot in Slot.objects.all()},
            {"02:30", "11:30"},
        )
        facility = Facility.objects.get(slug="badminton-court-01")
        self.assertEqual(list(facility.sports.all()), [self.badminton])
        self.assertTrue(facility.published and facility.member_bookable)
        self.assertTrue(all(slot.starts_at > timezone.now() and slot.is_open for slot in Slot.objects.all()))
        self.assertIn("Keep Facility badminton-court-01", self.populate(apply=True))
        self.assertEqual(self.counts(), [2, 2, 2, 3, 28])
        self.assertEqual(list(Sport.objects.order_by("pk").values()), original_sports)
        self.assertEqual(Coach.objects.values().get(pk=self.coach.pk), original_coach)
        self.assertEqual(list(self.coach.sports.all()), [self.cricket])

    def test_slug_plan_and_draft_conflicts_stop_without_partial_writes(self):
        plan = Plan.objects.create(plan_code="SILVER", plan_name="Existing", price=550, currency="INR",
                                   term_months=1, active_booking_limit=1, weekly_booking_limit=2, advance_booking_days=7)
        with self.assertRaisesMessage(CommandError, "Plan SILVER conflicts"):
            self.populate(apply=True)
        self.assertEqual(self.counts(), [0, 0, 0, 1, 0])
        plan.refresh_from_db()
        self.assertEqual(plan.price, 550)
        Facility.objects.create(slug="existing-draft", name="Badminton Court 01", kind=Facility.Kind.COURT, capacity=4)
        with self.assertRaisesMessage(CommandError, "matching name under another slug"):
            self.populate(apply=True)
        self.assertEqual(self.counts(), [1, 0, 0, 1, 0])

    def test_public_admin_and_member_apis_use_populated_records(self):
        self.populate(apply=True)
        root = "/api/v1/"
        guest = APIClient()
        staff = User.objects.create_user(email="catalogue-admin@example.invalid")
        staff.groups.add(Group.objects.create(name=ADMIN_GROUP))
        admin = APIClient()
        admin.force_login(staff)
        for resource, count in (("facilities", 2), ("programs", 2), ("events", 2), ("plan-versions", 3)):
            for client, scope in ((guest, "public"), (admin, "admin")):
                self.assertEqual(len(client.get(f"{root}{scope}/{resource}/").json()["items"]), count)

        user = User.objects.create_user(email="catalogue-member@example.invalid")
        profile = Member.objects.create(user=user, display_name="Catalogue Member")
        member = APIClient()
        member.force_login(user)
        programs = member.get(root + "member/training-programs/").json()["items"]
        program = next(row for row in programs if row["slug"] == "badminton-skills-academy")
        self.assertIsNone(program["enrollmentBlocker"])
        result = member.post(root + "member/program-enrollments/",
                             {"programId": program["id"], "expectedRevision": 0}, format="json")
        self.assertEqual(result.status_code, 201, result.content)
        event = Event.objects.get(slug="sportclubx-cricket-challenge")
        result = member.post(root + "member/event-registrations/", {"eventId": event.pk}, format="json")
        self.assertEqual(result.status_code, 201, result.content)
        slot = Slot.objects.filter(facility__slug="badminton-court-01").earliest("starts_at")
        reservation = {
            "facilityId": slot.facility_id, "sportId": self.badminton.pk, "startsAt": slot.starts_at.isoformat(),
            "endsAt": slot.ends_at.isoformat(), "partySize": 1,
        }
        result = member.post(root + "member/reservations/", reservation,
                             format="json", HTTP_IDEMPOTENCY_KEY="catalogue-membership-check")
        self.assertEqual(result.status_code, 409, result.content)
        self.assertEqual(result.json()["code"], "eligibility_changed")

        term = admin.post(root + "admin/memberships/", {
            "memberId": profile.pk, "planVersionId": Plan.objects.get(plan_code="SILVER").pk,
            "startsAt": (timezone.now() - timedelta(minutes=1)).isoformat(),
        }, format="json")
        self.assertEqual(term.status_code, 201, term.content)
        invoice = Invoice.objects.get(membership_id=term.json()["id"])
        payment = admin.post(f"{root}admin/invoices/{invoice.pk}/payments/", {
            "sourceReference": "paid-catalogue-test", "amount": "499.00", "method": "CASH",
            "receivedAt": timezone.now().isoformat(),
        }, format="json")
        self.assertEqual(payment.status_code, 201, payment.content)
        verified = admin.post(f"{root}admin/payments/{payment.json()['id']}/decision/",
                              {"action": "VERIFY"}, format="json")
        self.assertEqual(verified.status_code, 200, verified.content)
        approved = admin.post(f"{root}admin/memberships/{term.json()['id']}/actions/",
                              {"action": "APPROVE"}, format="json")
        self.assertEqual(approved.json()["effectiveStatus"], "ACTIVE", approved.content)
        booked = member.post(root + "member/reservations/", reservation,
                             format="json", HTTP_IDEMPOTENCY_KEY="catalogue-membership-check")
        self.assertEqual(booked.status_code, 201, booked.content)

        # The next series uses new dates, never the event or slot holding Member history.
        later = event.ends_at + timedelta(days=3)
        with patch("django.utils.timezone.now", return_value=event.ends_at + timedelta(days=1)):
            admin.force_login(staff)
            self.assertEqual(guest.get(f"{root}public/events/{event.slug}/").json()["status"], "CLOSED")
            next_slot = {
                "facilityId": slot.facility_id, "startsAt": later.isoformat(),
                "endsAt": (later + timedelta(hours=1)).isoformat(),
            }
            self.assertEqual(admin.post(root + "admin/slots/", next_slot, format="json").status_code, 201)
            self.assertEqual(admin.post(root + "admin/slots/", next_slot, format="json").status_code, 409)
            next_event = {
                "slug": "sportclubx-cricket-challenge-next", "title": "SportClubX Cricket Challenge | Next edition",
                "sportId": self.cricket.pk, "kind": "TOURNAMENT", "status": "OPEN", "published": True, "capacity": 32,
                "startsAt": later.isoformat(), "endsAt": (later + timedelta(hours=4)).isoformat(),
                "registrationClosesAt": (later - timedelta(days=1)).isoformat(),
            }
            self.assertEqual(admin.post(root + "admin/events/", next_event, format="json").status_code, 201)
            self.assertEqual(admin.post(root + "admin/events/", next_event, format="json").status_code, 422)
            new_dates = {field: next_event[field] for field in ("startsAt", "endsAt", "registrationClosesAt")}
            response = admin.patch(f"{root}admin/events/{event.pk}/", new_dates, format="json")
            self.assertEqual(response.status_code, 422)
            self.assertContains(response, "registration history", status_code=422)
        self.assertEqual(Booking.objects.get(pk=booked.json()["id"]).slot_id, slot.pk)
        self.assertTrue(EventRegistration.objects.filter(event=event, member=profile, status="CONFIRMED").exists())
        self.assertEqual(Slot.objects.filter(facility=slot.facility, starts_at=later).count(), 1)
        self.assertEqual(Event.objects.filter(slug=next_event["slug"]).count(), 1)
