from datetime import timedelta

from django.db.models import Count, F, Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .api_common import ClubAdmin, OwnMember
from .auth_api import SelfProfileSerializer
from .event_api import registration_data
from .event_services import published_events
from .finance import applied_payments
from .models import Booking, Event, EventAttendance, EventRegistration, Facility, Member, Membership, Notification, Payment
from .notifications import materialize_expiry
from .operations_api import amount, booking_data, invoice_queryset, list_data, receipt_data
from .scheduling import CLUB_TIME_ZONE


def notification_data(notification):
    return {"id": str(notification.pk), "kind": notification.kind, "title": notification.title, "link": None,
            "createdAt": notification.created_at, "readAt": notification.read_at}


class MemberNotifications(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        member = request.user.member
        qs = member.notifications.all()
        if "unread" in request.query_params:
            unread = serializers.BooleanField().run_validation(request.query_params["unread"])
            qs = qs.filter(read_at__isnull=unread)
        if "kind" in request.query_params:
            kind = serializers.ChoiceField(choices=Notification.Kind.choices).run_validation(request.query_params["kind"])
            qs = qs.filter(kind=kind)
        materialize_expiry(member, timezone.now())
        response = list_data(request, qs, notification_data, {"-createdAt": "-created_at"}, "-createdAt")
        response.data["unreadCount"] = member.notifications.filter(read_at__isnull=True).count()
        return response


class MemberUnreadCount(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        member = request.user.member
        materialize_expiry(member, timezone.now())
        return Response({"unreadCount": member.notifications.filter(read_at__isnull=True).count()})


class MemberReadNotification(APIView):
    permission_classes = [OwnMember]

    def put(self, request, pk):
        qs = request.user.member.notifications.all()
        notification = get_object_or_404(qs.only("id"), pk=pk)
        qs.filter(pk=notification.pk, read_at__isnull=True).update(read_at=timezone.now())
        return Response(status=204)


def attendance_summary(qs):
    return qs.aggregate(present=Count("pk", filter=Q(status=EventAttendance.Status.PRESENT)),
                        absent=Count("pk", filter=Q(status=EventAttendance.Status.ABSENT)),
                        excused=Count("pk", filter=Q(status=EventAttendance.Status.EXCUSED)))


class MemberDashboard(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        member, now = request.user.member, timezone.now()
        materialize_expiry(member, now)
        bookings = Booking.objects.filter(member=member, status=Booking.Status.CONFIRMED, slot__starts_at__gte=now)
        bookings = bookings.select_related("slot__facility", "sport").order_by("slot__starts_at", "pk")[:6]
        registrations = member.event_registrations.filter(
            status=EventRegistration.Status.CONFIRMED, event__ends_at__gt=now,
        ).select_related("event", "attendance").order_by("event__starts_at", "pk")[:6]
        payments = Payment.objects.filter(
            invoice__membership__member=member, verification_status=Payment.Verification.VERIFIED,
        ).select_related("invoice", "reversal").order_by("-received_at", "-pk")[:6]
        return Response({
            "asOf": now, "timezone": str(CLUB_TIME_ZONE),
            "activeMembership": SelfProfileSerializer().get_currentMembership(member),
            "activeTrainingEnrollments": member.enrollment_set.filter(active=True).count(),
            "upcomingBookings": [booking_data(row) | {"facilityName": row.slot.facility.name, "sportName": row.sport.name}
                                 for row in bookings],
            "registeredEvents": [registration_data(row) for row in registrations],
            "attendance": attendance_summary(EventAttendance.objects.filter(registration__member=member)),
            "recentPayments": [receipt_data(payment) for payment in payments],
            "unreadNotifications": member.notifications.filter(read_at__isnull=True).count(),
        })


class StaffDashboard(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request):
        now = timezone.now()
        today = timezone.localtime(now).replace(hour=0, minute=0, second=0, microsecond=0)
        bookings = Booking.objects.filter(status=Booking.Status.CONFIRMED)
        invoices = invoice_queryset().exclude(membership__status=Membership.Status.CANCELED)
        memberships = invoices.filter(
            membership__status__in=(Membership.Status.ACTIVE, Membership.Status.SCHEDULED),
            membership__member__status=Member.Status.ACTIVE, membership__member__user__is_active=True,
            membership__starts_at__lte=now, membership__ends_at__gt=now, paid_total=F("total"),
        )
        complimentary = Membership.objects.filter(
            activation_kind=Membership.Kind.COMPLIMENTARY, status=Membership.Status.ACTIVE,
            member__status=Member.Status.ACTIVE, member__user__is_active=True, starts_at__lte=now, ends_at__gt=now,
        )
        events = published_events(Event.objects.all()).filter(
            status__in=(Event.Status.OPEN, Event.Status.CLOSED), starts_at__gte=now,
        )
        registrations = EventRegistration.objects.aggregate(
            confirmed=Count("pk", filter=Q(status=EventRegistration.Status.CONFIRMED)),
            withdrawn=Count("pk", filter=Q(status=EventRegistration.Status.WITHDRAWN)),
            canceled=Count("pk", filter=Q(status=EventRegistration.Status.CANCELED)),
        )
        paid = Payment.objects.filter(applied_payments()).exclude(invoice__membership__status=Membership.Status.CANCELED)
        revenue = paid.order_by().values("invoice__currency").annotate(total=Sum("amount")).order_by("invoice__currency")
        return Response({
            "asOf": now, "timezone": str(CLUB_TIME_ZONE),
            "totalMembers": Member.objects.count(),
            "activeMembers": Member.objects.filter(status=Member.Status.ACTIVE, user__is_active=True).count(),
            "activeMemberships": memberships.count() + complimentary.count(),
            "todayBookings": bookings.filter(slot__starts_at__gte=today, slot__starts_at__lt=today + timedelta(days=1)).count(),
            "upcomingBookings": bookings.filter(slot__starts_at__gte=now).count(),
            "openFacilities": Facility.objects.filter(published=True, member_bookable=True, status=Facility.Status.OPEN).count(),
            "outstandingInvoices": invoices.filter(paid_total__lt=F("total")).count(),
            "upcomingEvents": events.count(), "registrations": registrations,
            "attendance": attendance_summary(EventAttendance.objects.all()),
            "verifiedRevenue": [{"currency": row["invoice__currency"], "amount": amount(row["total"])} for row in revenue],
        })
