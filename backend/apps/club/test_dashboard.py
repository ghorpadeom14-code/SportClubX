from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import Group
from django.db import transaction
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP
from .event_services import register_for_event, withdraw_from_event
from .finance import decide_payment, record_payment, reverse_payment
from .models import Booking, Event, EventAttendance, Member, Membership, Notification, Payment, User
from .services import change_booking, create_booking
from .test_events import event_dates, open_event
from .test_finance import finance_fixture
from .test_operations import make_club


class DashboardTests(TestCase):
    notifications = "/api/v1/account/notifications/"

    @classmethod
    def setUpTestData(cls):
        cls.sport, cls.facility, _, member_ids, cls.slot = make_club()
        cls.member, cls.other = [Member.objects.get(pk=pk) for pk in member_ids]
        cls.admin = User.objects.create_user(email="dashboard@example.invalid")
        cls.admin.groups.add(Group.objects.create(name=ADMIN_GROUP))

    def setUp(self):
        self.client = APIClient()

    def book(self, key):
        return create_booking(self.member.pk, self.facility.pk, self.sport.pk, self.slot.starts_at, self.slot.ends_at, 1, key)[0]

    def test_delivery_is_transactional_and_deduplicated_with_owner_only_reads(self):
        with self.assertRaisesMessage(ValueError, "roll back"):
            with transaction.atomic():
                self.book("rollback")
                raise ValueError("roll back")
        self.assertFalse(self.member.notifications.filter(kind=Notification.Kind.BOOKING).exists())
        booking = self.book("valid")
        self.assertEqual(self.book("valid").pk, booking.pk)
        for _ in range(2):
            change_booking(booking.pk, Booking.Status.CANCELED, self.member.user, member_id=self.member.pk)
        self.assertEqual(self.member.notifications.filter(kind=Notification.Kind.BOOKING).count(), 2)
        notification = self.member.notifications.filter(action="CANCELED", kind=Notification.Kind.BOOKING).get()
        read = self.notifications + f"{notification.pk}/read/"
        self.assertEqual(self.client.get(self.notifications).status_code, 401)
        self.client.force_login(self.other.user)
        self.assertEqual(self.client.put(read).status_code, 404)
        self.assertEqual(self.client.get(self.notifications + "?kind=BOOKING").json()["items"], [])
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.put(read).status_code, 204)
        notification.refresh_from_db()
        previous_read = notification.read_at
        self.assertEqual(self.client.put(read).status_code, 204)
        notification.refresh_from_db()
        self.assertEqual(notification.read_at, previous_read)
        self.assertEqual(len(self.client.get(self.notifications + "?unread=true&kind=BOOKING").json()["items"]), 1)

    def test_membership_expiry_is_materialized_once_on_member_reads(self):
        term = Membership.objects.get(member=self.member)
        self.assertTrue(self.member.notifications.filter(kind=Notification.Kind.MEMBERSHIP, action="APPROVE").exists())
        now = timezone.now()
        Membership.objects.filter(pk=term.pk).update(starts_at=now - timedelta(days=2), ends_at=now - timedelta(days=1))
        self.client.force_login(self.member.user)
        for _ in range(2):
            self.assertEqual(self.client.get(self.notifications + "unread-count/").json()["unreadCount"], 2)
        self.assertEqual(self.member.notifications.filter(action="EXPIRED").count(), 1)

    def test_events_and_attendance_dashboard_obey_scope(self):
        self.book("dashboard")
        upcoming = open_event()
        registration, _ = register_for_event(self.member.pk, upcoming.pk)
        self.assertFalse(register_for_event(self.member.pk, upcoming.pk)[1])
        past = open_event(slug="past-demo")
        attendee, _ = register_for_event(self.member.pk, past.pk)
        Event.objects.filter(pk=past.pk).update(**event_dates(timezone.now() - timedelta(days=2)))
        EventAttendance.objects.create(registration=attendee, status=EventAttendance.Status.PRESENT, marked_by=self.admin)
        withdrawn = open_event(slug="withdrawn-fixture")
        entry, _ = register_for_event(self.other.pk, withdrawn.pk)
        withdraw_from_event(self.other.pk, entry.pk)
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.get("/api/v1/admin/dashboard/").status_code, 403)
        data = self.client.get("/api/v1/member/dashboard/").json()
        self.assertEqual(data["registeredEvents"][0]["id"], str(registration.pk))
        self.assertEqual(len(data["registeredEvents"]), 1)
        self.assertEqual(len(data["upcomingBookings"]), 1)
        self.assertIsNotNone(data["activeMembership"])
        self.assertEqual(data["attendance"], {"present": 1, "absent": 0, "excused": 0})
        self.assertEqual(data["unreadNotifications"], 4)
        self.client.force_login(self.admin)
        staff = self.client.get("/api/v1/admin/dashboard/").json()
        self.assertEqual((staff["activeMembers"], staff["activeMemberships"], staff["upcomingBookings"]), (2, 2, 1))
        self.assertEqual(staff["registrations"], {"confirmed": 2, "withdrawn": 1, "canceled": 0})
        self.assertEqual(staff["attendance"]["present"], 1)
        url = f"/api/v1/admin/events/{upcoming.pk}/"
        for _ in range(2):
            self.assertEqual(self.client.patch(url, {"status": "CANCELED"}, format="json").status_code, 200)
        self.assertEqual(self.member.notifications.filter(kind=Notification.Kind.EVENT, action="CANCELED").count(), 1)

    def test_revenue_only_counts_verified_nonreversed_payments_per_currency(self):
        admin, member, term = finance_fixture()
        invoice = term.invoice
        first = record_payment(invoice.pk, admin, "first", Decimal("20.00"), Payment.Method.CASH, timezone.now(), verify=True)[0]
        pending = record_payment(invoice.pk, admin, "second", Decimal("40.00"), Payment.Method.CASH, timezone.now())[0]
        reversed_payment = record_payment(invoice.pk, admin, "reversed", Decimal("10.00"), Payment.Method.CASH,
                                          timezone.now(), verify=True)[0]
        reverse_payment(reversed_payment.pk, admin, "Duplicate.")
        reverse_payment(reversed_payment.pk, admin, "Duplicate.")
        other_currency = Membership.objects.get(member=self.member).invoice
        other_currency.currency, other_currency.total = "USD", Decimal("15.00")
        other_currency.save(update_fields=["currency", "total"])
        record_payment(other_currency.pk, admin, "usd", Decimal("15.00"), Payment.Method.CASH, timezone.now(), verify=True)
        canceled_term = Membership.objects.get(member=self.other)
        canceled_term.status = Membership.Status.CANCELED
        canceled_term.save(update_fields=["status"])
        Payment.objects.create(invoice=canceled_term.invoice, recorded_by=admin, reference="historical-canceled",
                               amount=Decimal("88.00"), method=Payment.Method.CASH, received_at=timezone.now(),
                               verification_status=Payment.Verification.VERIFIED)
        self.client.force_login(admin)
        self.assertEqual(self.client.get("/api/v1/admin/dashboard/").json()["verifiedRevenue"],
                         [{"currency": "INR", "amount": "20.00"}, {"currency": "USD", "amount": "15.00"}])
        decide_payment(pending.pk, admin, "VERIFY")
        decide_payment(pending.pk, admin, "VERIFY")
        self.assertEqual(self.client.get("/api/v1/admin/dashboard/").json()["verifiedRevenue"],
                         [{"currency": "INR", "amount": "60.00"}, {"currency": "USD", "amount": "15.00"}])
        self.assertEqual(member.notifications.filter(kind=Notification.Kind.PAYMENT, action="VERIFIED").count(), 3)
        self.assertEqual(member.notifications.filter(kind=Notification.Kind.PAYMENT, action="REVERSED").count(), 1)
        self.client.force_login(member.user)
        dashboard = self.client.get("/api/v1/member/dashboard/").json()
        self.assertIn(str(first.pk), {row["id"] for row in dashboard["recentPayments"]})
        self.assertEqual(len(dashboard["recentPayments"]), 3)
