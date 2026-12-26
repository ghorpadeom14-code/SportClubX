import re
from datetime import timedelta
from decimal import Decimal

from django.db import transaction
from django.db.models import Case, DecimalField, Exists, F, OuterRef, Q, Subquery, Sum, Value, When
from django.db.models.functions import Coalesce
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import generics, serializers
from rest_framework.response import Response
from rest_framework.views import APIView

from .admin_access_api import authority_for, eligible_admin_members
from .api_common import ADMIN_GROUP, ClubAdmin, OwnMember, is_club_admin
from .auth_api import SelfProfileSerializer
from .booking_availability import BookingAvailability
from .catalogue_api import date_filters, paginate, query_id
from .finance import applied_payments, decide_payment, invoice_paid, record_payment, reverse_payment
from .models import Booking, Facility, FacilityBlackout, Invoice, Member, Membership, Payment, Slot, Sport, User
from .scheduling import CLUB_TIME_ZONE, add_blackout, active_blackouts, date_interval, held_bookings, operating_hours, overlapping, release_blackout, set_operating_hours, within_operating_hours
from .services import activate_membership, add_slot, change_booking, change_membership, create_booking, issue_membership, renew_membership, reschedule_booking, set_slot_open


def use_input(serializer, data):
    form = serializer(data=data)
    form.is_valid(raise_exception=True)
    return form.validated_data


def replay_response(body, replayed):
    return Response(body, status=200 if replayed else 201,
                    headers={"Idempotency-Replayed": "true"} if replayed else {})


def amount(value):
    return format(value, ".2f")


def term_state(term, now):
    if term.status == Membership.Status.PENDING and term.ends_at <= now:
        return Membership.Status.EXPIRED
    if term.status in (Membership.Status.SCHEDULED, Membership.Status.ACTIVE):
        if term.ends_at <= now:
            return Membership.Status.EXPIRED
        if term.starts_at <= now:
            return Membership.Status.ACTIVE
    return term.status


def membership_data(term):
    return {
        "id": str(term.pk), "memberId": str(term.member_id), "planVersionId": str(term.plan_id),
        "planCode": term.plan.plan_code, "requestedAt": term.created_at, "startsAt": term.starts_at,
        "endsAt": term.ends_at, "effectiveStatus": term_state(term, timezone.now()),
        "activationKind": term.activation_kind,
    }


def booking_data(booking):
    return {
        "id": str(booking.pk), "memberId": str(booking.member_id), "facilityId": str(booking.slot.facility_id),
        "sportId": str(booking.sport_id), "partySize": booking.party_size, "status": booking.status,
        "startsAt": booking.slot.starts_at, "endsAt": booking.slot.ends_at,
        "canceledAt": booking.canceled_at, "outcomeAt": booking.outcome_at,
        "rescheduledFromId": str(booking.rescheduled_from_id) if booking.rescheduled_from_id else None,
    }


def receipt_data(payment):
    reversal = getattr(payment, "reversal", None)
    verified = payment.verification_status == Payment.Verification.VERIFIED
    return {
        "id": str(payment.pk), "invoiceId": str(payment.invoice_id), "receiptNo": str(payment.pk) if verified else None,
        "amount": amount(payment.amount), "currency": payment.invoice.currency, "source": "MANUAL",
        "method": payment.method, "receivedAt": payment.received_at, "verificationStatus": payment.verification_status,
        "reconciledAt": (payment.decided_at or payment.created_at) if verified else None,
        "decidedAt": payment.decided_at, "decisionReason": payment.decision_reason,
        "reversalState": "FULL" if reversal else "NONE",
        "reversals": [{
            "id": str(reversal.pk), "paymentId": str(payment.pk), "kind": "CORRECTION",
            "amount": amount(payment.amount), "state": "POSTED", "postedAt": reversal.created_at,
            "reason": reversal.reason,
        }] if reversal else [],
    }


def invoice_data(invoice):
    paid = getattr(invoice, "paid_total", None)
    if paid is None:
        paid = invoice_paid(invoice)
    void = invoice.membership.status == Membership.Status.CANCELED
    return {
        "id": str(invoice.pk), "membershipId": str(invoice.membership_id), "memberId": str(invoice.membership.member_id),
        "invoiceNo": str(invoice.pk), "currency": invoice.currency, "lifecycle": "VOID" if void else "ISSUED",
        "issuedAt": invoice.created_at, "chargeTotal": amount(invoice.total), "approvedAdjustments": "0.00",
        "netApplied": None if void else amount(paid), "outstanding": None if void else amount(invoice.total - paid),
        "collectionState": None if void else ("SETTLED" if paid == invoice.total else "PARTIAL" if paid else "UNPAID"),
    }


class IdentityField(serializers.IntegerField):
    def __init__(self, **kwargs):
        super().__init__(min_value=1, max_value=2**63 - 1, **kwargs)


class ScheduleDateTime(serializers.DateTimeField):
    def to_internal_value(self, value):
        if not isinstance(value, str) or not re.search(r"(?:Z|[+-][0-9]{2}:[0-9]{2})$", value):
            raise serializers.ValidationError("Include a timezone offset such as Z or +05:30.")
        return super().to_internal_value(value)


def booking_request_key(request):
    return serializers.RegexField(r"^[A-Za-z0-9._~-]{16,80}$", min_length=16, max_length=80).run_validation(
        request.headers.get("Idempotency-Key", ""),
    )


class BookingInput(serializers.Serializer):
    facilityId = IdentityField(source="facility_id")
    sportId = IdentityField(source="sport_id")
    startsAt = ScheduleDateTime(source="starts_at")
    endsAt = ScheduleDateTime(source="ends_at")
    partySize = serializers.IntegerField(source="party_size", min_value=1)


class BoundsInput(serializers.Serializer):
    sportId = IdentityField()
    from_ = ScheduleDateTime(source="start")
    to = ScheduleDateTime(source="end")
    partySize = serializers.IntegerField(min_value=1)
    durationMinutes = serializers.IntegerField(min_value=1, max_value=1440)


class SlotInput(serializers.Serializer):
    facilityId = IdentityField(source="facility_id")
    startsAt = ScheduleDateTime(source="starts_at")
    endsAt = ScheduleDateTime(source="ends_at")


class TermInput(serializers.Serializer):
    memberId = IdentityField(source="member_id")
    planVersionId = IdentityField(source="plan_id")
    startsAt = serializers.DateTimeField(source="starts_at")
    endsAt = serializers.DateTimeField(source="ends_at", required=False)


class PaymentInput(serializers.Serializer):
    sourceReference = serializers.CharField(source="reference", max_length=64)
    amount = serializers.DecimalField(max_digits=12, decimal_places=2, min_value=Decimal(".01"))
    method = serializers.ChoiceField(choices=Payment.Method.choices)
    receivedAt = serializers.DateTimeField(source="received_at")
    verify = serializers.BooleanField(required=False, default=False)


class FinanceReason(serializers.Serializer):
    reason = serializers.CharField(max_length=240)


class PaymentDecision(serializers.Serializer):
    action = serializers.ChoiceField(choices=["VERIFY", "REJECT"])
    reason = serializers.CharField(max_length=240, required=False, allow_blank=True)

    def validate(self, values):
        if values["action"] == "REJECT" and not values.get("reason"):
            raise serializers.ValidationError({"reason": "A rejection requires a reason."})
        return values


class SlotUpdate(serializers.Serializer):
    isOpen = serializers.BooleanField()


class WeeklyWindow(serializers.Serializer):
    weekday = serializers.IntegerField(min_value=0, max_value=6)
    opensAt = serializers.RegexField(r"^(?:[01][0-9]|2[0-3]):[0-5][0-9]$")
    closesAt = serializers.RegexField(r"^(?:(?:[01][0-9]|2[0-3]):[0-5][0-9]|24:00)$")

    def validate(self, values):
        if values["opensAt"] >= values["closesAt"]:
            raise serializers.ValidationError({"closesAt": "Specify a later closing time within the same day."})
        return values


class OperatingHoursInput(serializers.Serializer):
    weeklyHours = WeeklyWindow(many=True, allow_null=True, max_length=70)

    def validate_weeklyHours(self, windows):
        last_end = {}
        for window in sorted(windows or [], key=lambda item: (item["weekday"], item["opensAt"])):
            day = window["weekday"]
            if window["opensAt"] < last_end.get(day, ""):
                raise serializers.ValidationError("Operating windows on the same weekday cannot overlap.")
            last_end[day] = window["closesAt"]
        return windows


class BlackoutInput(serializers.Serializer):
    date = serializers.DateField(required=False)
    startsAt = ScheduleDateTime(source="starts_at", required=False)
    endsAt = ScheduleDateTime(source="ends_at", required=False)
    reason = serializers.CharField(max_length=240)

    def validate(self, values):
        day = values.pop("date", None)
        has_interval = "starts_at" in values or "ends_at" in values
        if day and not has_interval:
            values["starts_at"], values["ends_at"] = date_interval(day)
        elif day or not {"starts_at", "ends_at"} <= values.keys():
            raise serializers.ValidationError("Provide either an unavailable date or both interval timestamps.")
        return values


class CancellationInput(serializers.Serializer):
    reason = serializers.CharField(max_length=240, required=False, allow_blank=True)


class BookingAction(serializers.Serializer):
    reason = serializers.CharField(max_length=240)
    action = serializers.ChoiceField(choices=["CANCEL", "COMPLETE", "MARK_NO_SHOW"])


class MembershipAction(serializers.Serializer):
    action = serializers.ChoiceField(choices=["APPROVE", "CANCEL", "RENEW"])
    planVersionId = IdentityField(source="plan_id", required=False)

    def validate(self, values):
        if "plan_id" in values and values["action"] != "RENEW":
            raise serializers.ValidationError({"planVersionId": "Only a renewal can select a plan."})
        return values


class CalendarInput(serializers.Serializer):
    sportId = IdentityField(source="sport_id")
    partySize = serializers.IntegerField(source="party_size", min_value=1)
    durationMinutes = serializers.IntegerField(source="duration", min_value=1, max_value=1440)
    rescheduleId = IdentityField(source="reschedule_id", required=False)
    month = serializers.DateField(input_formats=["%Y-%m"], required=False)
    date = serializers.DateField(required=False)

    def validate(self, values):
        month = values.get("month")
        day = values.get("date")
        if month and day:
            raise serializers.ValidationError("Choose a month or a date.")
        if (month and (month.year < 2 or month.year >= 9999)) or (day and (day.year < 2 or day.year >= 9999)):
            raise serializers.ValidationError("Choose a supported calendar date.")
        return values


class Availability(APIView):
    permission_classes = [OwnMember]

    def get(self, request, pk):
        if request.query_params.get("view") == "calendar" or "date" in request.query_params:
            data = use_input(CalendarInput, request.query_params)
            month = data.pop("month", None)
            day = data.pop("date", None)
            availability = BookingAvailability(request.user.member, pk, **data)
            return Response(availability.date_slots(day) if day else availability.calendar(month))
        values = use_input(BoundsInput, {**request.query_params.dict(), "from_": request.query_params.get("from")})
        now = timezone.now()
        start, end = values["start"], values["end"]
        if start >= end or end - start > timedelta(days=7):
            raise serializers.ValidationError({"to": "Provide a valid interval no longer than seven days."})
        facility = get_object_or_404(Facility, pk=pk, published=True, member_bookable=True, status=Facility.Status.OPEN)
        if values["partySize"] > facility.capacity or not facility.sports.filter(pk=values["sportId"], published=True).exists():
            raise serializers.ValidationError({"sportId": "Unsupported sport or party size."})
        held = overlapping(held_bookings(facility), OuterRef("starts_at"), OuterRef("ends_at"), "held_slot__")
        blocked = overlapping(active_blackouts(facility), OuterRef("starts_at"), OuterRef("ends_at"))
        slots = Slot.objects.filter(facility=facility, is_open=True, starts_at__gt=now, starts_at__gte=start, ends_at__lte=end)
        slots = slots.filter(~Exists(held), ~Exists(blocked)).order_by("starts_at")
        hours = operating_hours(facility)
        return Response({
            "facilityId": str(facility.pk), "timezone": str(CLUB_TIME_ZONE), "evaluatedAt": now,
            "slots": [{"startsAt": slot.starts_at, "endsAt": slot.ends_at} for slot in slots
                      if slot.ends_at - slot.starts_at == timedelta(minutes=values["durationMinutes"])
                      and within_operating_hours(hours, slot.starts_at, slot.ends_at)],
        })


class MemberBookings(APIView):
    permission_classes = [OwnMember]

    def queryset(self, request):
        return Booking.objects.filter(member=request.user.member).select_related("slot")

    def get(self, request, pk=None):
        if pk is not None:
            return Response(booking_data(get_object_or_404(self.queryset(request), pk=pk)))
        return booking_list(request, self.queryset(request))

    def post(self, request):
        key = booking_request_key(request)
        booking, replayed = create_booking(request.user.member.pk, **use_input(BookingInput, request.data), key=key)
        return replay_response(booking_data(booking), replayed)


class MemberCancel(APIView):
    permission_classes = [OwnMember]

    def post(self, request, pk):
        values = use_input(CancellationInput, request.data)
        return Response(booking_data(change_booking(pk, Booking.Status.CANCELED, request.user,
                                                    values.get("reason", ""), member_id=request.user.member.pk)))


class MemberReschedule(APIView):
    permission_classes = [OwnMember]

    def post(self, request, pk):
        replacement, replayed = reschedule_booking(
            pk, request.user, **use_input(BookingInput, request.data), key=booking_request_key(request),
            member_id=request.user.member.pk,
        )
        return replay_response(booking_data(replacement), replayed)


class StaffReschedule(APIView):
    permission_classes = [ClubAdmin]

    def post(self, request, pk):
        replacement, replayed = reschedule_booking(
            pk, request.user, **use_input(BookingInput, request.data), key=booking_request_key(request),
        )
        return replay_response(booking_data(replacement), replayed)


class DataListSerializer:
    def __init__(self, items, project):
        self.data = [project(item) for item in items]


def list_data(request, qs, project, sorts, default):
    return paginate(request, qs, lambda items, many: DataListSerializer(items, project), sorts, default)


def booking_list(request, qs, project=booking_data):
    for parameter, field in (("facilityId", "slot__facility_id"), ("memberId", "member_id")):
        if parameter in request.query_params:
            qs = qs.filter(**{field: query_id(request.query_params[parameter])})
    if "status" in request.query_params:
        status = serializers.ChoiceField(choices=Booking.Status.choices).run_validation(request.query_params["status"])
        qs = qs.filter(status=status)
    qs = date_filters(request, qs, "slot__starts_at")
    qs = qs.annotate(slot_start=F("slot__starts_at"))
    return list_data(request, qs, project, {"startsAt": "slot_start", "-startsAt": "-slot_start"}, "-startsAt")


class StaffBookings(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request):
        qs = Booking.objects.select_related("slot__facility", "member__user")
        search = request.query_params.get("q", "").strip()
        if search:
            number = search.removeprefix("M")
            qs = qs.filter(Q(pk=query_id(number)) | Q(member_id=query_id(number))) if number.isascii() and number.isdigit() else qs.none()
        return booking_list(request, qs, staff_booking_data)


def staff_booking_data(booking):
    member = getattr(booking, "member", None)
    facility = getattr(booking.slot, "facility", None)
    return booking_data(booking) | {
        "memberName": (member.display_name.strip() or member.user.get_full_name().strip() or None) if member else None,
        "facilityName": (facility.name.strip() or None) if facility else None,
    }


class StaffBookingAction(APIView):
    permission_classes = [ClubAdmin]

    def post(self, request, pk):
        actions = {"CANCEL": Booking.Status.CANCELED, "COMPLETE": Booking.Status.COMPLETED, "MARK_NO_SHOW": Booking.Status.NO_SHOW}
        values = use_input(BookingAction, request.data)
        return Response(booking_data(change_booking(pk, actions[values["action"]], request.user, values["reason"])))


class StaffMemberSerializer(SelfProfileSerializer):
    isActive = serializers.BooleanField(source="user.is_active", required=False)
    registeredAt = serializers.DateTimeField(source="created_at", read_only=True)
    latestMembership = serializers.SerializerMethodField()

    class Meta(SelfProfileSerializer.Meta):
        fields = (*SelfProfileSerializer.Meta.fields, "registeredAt", "latestMembership")
        read_only_fields = ()

    def get_latestMembership(self, member):
        current = self.get_currentMembership(member)
        if current:
            return current
        term = member.membership_set.select_related("plan").order_by("-starts_at", "-pk").first()
        return membership_data(term) | {"planName": term.plan.plan_name} if term else None

    def validate(self, values):
        user = self.instance.user
        if ("status" in values or "is_active" in values.get("user", {})) and (
            user.is_staff or user.is_superuser or user.pk == self.context["request"].user.pk
            or user.groups.filter(name=ADMIN_GROUP).exists()
        ):
            raise serializers.ValidationError({"isActive": "Privileged account status cannot be changed here."})
        return values


class StaffMembers(generics.ListAPIView):
    permission_classes = [ClubAdmin]
    serializer_class = StaffMemberSerializer

    def list(self, request, *args, **kwargs):
        qs = Member.objects.select_related("user")
        if request.query_params.get("adminAccessEligible") == "true":
            authority_for(request.user)
            qs = eligible_admin_members(qs).exclude(user__groups__name=ADMIN_GROUP)
        if "status" in request.query_params:
            state = serializers.ChoiceField(choices=Member.Status.choices).run_validation(request.query_params["status"])
            qs = qs.filter(status=state)
        if "membership" in request.query_params:
            state = serializers.ChoiceField(choices=[*Membership.Status.values, "NONE"]).run_validation(
                request.query_params["membership"],
            )
            now = timezone.now()
            scheduled_or_active = Q(status__in=(Membership.Status.SCHEDULED, Membership.Status.ACTIVE))
            current = scheduled_or_active & Q(starts_at__lte=now, ends_at__gt=now)
            terms = Membership.objects.filter(member_id=OuterRef("pk")).annotate(
                priority=Case(When(current, then=Value(0)), default=Value(1)),
                effective=Case(
                    When(current, then=Value(Membership.Status.ACTIVE)),
                    When((scheduled_or_active | Q(status=Membership.Status.PENDING)) & Q(ends_at__lte=now),
                         then=Value(Membership.Status.EXPIRED)),
                    default=F("status"),
                ),
            ).order_by("priority", "-starts_at", "-pk")
            qs = qs.alias(membership_state=Subquery(terms.values("effective")[:1]))
            qs = qs.filter(membership_state__isnull=True) if state == "NONE" else qs.filter(membership_state=state)
        q = serializers.CharField(max_length=100, allow_blank=True).run_validation(request.query_params.get("q", ""))
        if q:
            search = (Q(display_name__icontains=q) | Q(user__email__icontains=q)
                      | Q(user__first_name__icontains=q) | Q(user__last_name__icontains=q))
            number = q.upper().removeprefix("M")
            if number.isascii() and number.isdigit():
                search |= Q(pk=query_id(number))
            qs = qs.filter(search)
        return paginate(request, qs, StaffMemberSerializer, {"name": "display_name", "-name": "-display_name", "-createdAt": "-created_at"}, "name")


class StaffMemberDetail(generics.RetrieveUpdateAPIView):
    permission_classes = [ClubAdmin]
    queryset = Member.objects.select_related("user")
    serializer_class = StaffMemberSerializer

    @transaction.atomic
    def update(self, request, *args, **kwargs):
        target = self.get_object()
        user = get_object_or_404(User.objects.select_for_update(), pk=target.user_id)
        member = get_object_or_404(Member.objects.select_for_update(), pk=target.pk, user=user)
        member.user = user
        if not is_club_admin(request.user):
            self.permission_denied(request)
        serializer = self.get_serializer(member, data=request.data, partial=kwargs.get("partial", False))
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)


def slot_data(slot):
    return {"id": str(slot.pk), "facilityId": str(slot.facility_id), "startsAt": slot.starts_at, "endsAt": slot.ends_at,
            "isOpen": slot.is_open}


class StaffSlots(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request, pk=None):
        if pk is not None:
            return Response(slot_data(get_object_or_404(Slot, pk=pk)))
        qs = Slot.objects.all()
        if "facilityId" in request.query_params:
            qs = qs.filter(facility_id=query_id(request.query_params["facilityId"]))
        return list_data(request, date_filters(request, qs, "starts_at"), slot_data, {"startsAt": "starts_at"}, "startsAt")

    def post(self, request):
        return Response(slot_data(add_slot(**use_input(SlotInput, request.data))), status=201)

    def patch(self, request, pk):
        return Response(slot_data(set_slot_open(pk, use_input(SlotUpdate, request.data)["isOpen"])))


class StaffSlotDetail(StaffSlots):
    http_method_names = ["get", "patch", "head", "options"]


class StaffSlotList(StaffSlots):
    http_method_names = ["get", "post", "head", "options"]


class StaffOperatingHours(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request, pk):
        facility = get_object_or_404(Facility.objects.all(), pk=pk)
        return Response({"facilityId": str(pk), "timezone": str(CLUB_TIME_ZONE),
                         "weeklyHours": operating_hours(facility)})

    def put(self, request, pk):
        hours = use_input(OperatingHoursInput, request.data)["weeklyHours"]
        set_operating_hours(pk, hours)
        return Response({"facilityId": str(pk), "timezone": str(CLUB_TIME_ZONE), "weeklyHours": hours})


def blackout_data(blackout):
    return {"id": str(blackout.pk), "facilityId": str(blackout.facility_id), "startsAt": blackout.starts_at,
            "endsAt": blackout.ends_at, "reason": blackout.reason, "releasedAt": blackout.released_at}


class StaffBlackouts(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request, pk):
        facility = get_object_or_404(Facility.objects.all(), pk=pk)
        qs = FacilityBlackout.objects.filter(facility=facility)
        if "state" in request.query_params:
            state = serializers.ChoiceField(choices=["ACTIVE", "RELEASED"]).run_validation(request.query_params["state"])
            qs = qs.filter(released_at__isnull=state == "ACTIVE")
        params = request.query_params
        start = ScheduleDateTime().run_validation(params["from"]) if "from" in params else None
        end = ScheduleDateTime().run_validation(params["to"]) if "to" in params else None
        if start is not None and end is not None and end <= start:
            raise serializers.ValidationError({"to": "Choose an end after the start."})
        if start is not None:
            qs = qs.filter(ends_at__gt=start)
        if end is not None:
            qs = qs.filter(starts_at__lt=end)
        return list_data(request, qs, blackout_data, {"startsAt": "starts_at"}, "startsAt")

    def post(self, request, pk):
        return Response(blackout_data(add_blackout(pk, **use_input(BlackoutInput, request.data))), status=201)


class StaffBlackoutDetail(APIView):
    permission_classes = [ClubAdmin]

    def delete(self, request, pk, blackout_id):
        return Response(blackout_data(release_blackout(pk, blackout_id)))


class StaffScheduleBlocks(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request):
        params = request.query_params
        if params.get("resourceType") != "FACILITY":
            raise serializers.ValidationError({"resourceType": "The initial schedule supports facilities."})
        facility_id = query_id(params.get("resourceId"))
        start = serializers.DateTimeField().run_validation(params.get("from"))
        end = serializers.DateTimeField().run_validation(params.get("to"))
        if start >= end or end - start > timedelta(days=31):
            raise serializers.ValidationError({"to": "Provide a valid interval no longer than 31 days."})
        slots = Slot.objects.filter(
            facility_id=facility_id, starts_at__lt=end, ends_at__gt=start,
        ).filter(Q(is_open=False) | Q(active_booking__isnull=False)).select_related("active_booking")
        if params.get("state") == "RELEASED":
            slots = slots.none()

        def project(slot):
            booking = getattr(slot, "active_booking", None)
            return {"id": str(slot.pk), "resourceType": "FACILITY", "resourceId": str(slot.facility_id),
                    "ownerType": "RESERVATION" if booking else None, "ownerId": str(booking.pk) if booking else None,
                    "startsAt": slot.starts_at, "endsAt": slot.ends_at,
                    "kind": "RESERVATION" if booking else "FACILITY_BLACKOUT", "state": "ACTIVE"}

        return list_data(request, slots, project, {"startsAt": "starts_at"}, "startsAt")


class MembershipList(APIView):
    permission_classes = [OwnMember]

    def get(self, request, pk=None):
        qs = Membership.objects.filter(member=request.user.member).select_related("plan")
        if pk is not None:
            return Response(membership_data(get_object_or_404(qs, pk=pk)))
        return membership_list(request, qs)


def membership_list(request, qs):
    wanted = serializers.ChoiceField(choices=Membership.Status.choices, allow_blank=True).run_validation(
        request.query_params.get("status", ""),
    )
    now = timezone.now()
    if wanted == Membership.Status.ACTIVE:
        qs = qs.filter(status__in=[Membership.Status.ACTIVE, Membership.Status.SCHEDULED], starts_at__lte=now, ends_at__gt=now)
    elif wanted == Membership.Status.EXPIRED:
        qs = qs.filter(Q(status=Membership.Status.EXPIRED) | Q(
            status__in=[Membership.Status.PENDING, Membership.Status.ACTIVE, Membership.Status.SCHEDULED],
            ends_at__lte=now,
        ))
    elif wanted == Membership.Status.SCHEDULED:
        qs = qs.filter(status=Membership.Status.SCHEDULED, starts_at__gt=now, ends_at__gt=now)
    elif wanted == Membership.Status.PENDING:
        qs = qs.filter(status=Membership.Status.PENDING, ends_at__gt=now)
    elif wanted:
        qs = qs.filter(status=wanted)
    return list_data(request, qs, membership_data, {"-requestedAt": "-created_at"}, "-requestedAt")


class MembershipActivationInput(serializers.Serializer):
    planVersionId = IdentityField(source="plan_id")


class MembershipActivation(APIView):
    permission_classes = [OwnMember]

    def post(self, request):
        data = use_input(MembershipActivationInput, request.data)
        term, replayed = activate_membership(request.user.member.pk, data["plan_id"], booking_request_key(request))
        return replay_response(membership_data(term), replayed)


class MemberPass(APIView):
    permission_classes = [OwnMember]

    def get(self, request):
        member = request.user.member
        now = timezone.now()
        terms = Membership.objects.filter(member=member).select_related("plan")
        term = (
            terms.filter(status__in=(Membership.Status.ACTIVE, Membership.Status.SCHEDULED),
                         starts_at__lte=now, ends_at__gt=now).order_by("-starts_at", "-pk").first()
            or terms.filter(status__in=(Membership.Status.PENDING, Membership.Status.SCHEDULED),
                            ends_at__gt=now).order_by("starts_at", "pk").first()
            or terms.order_by("-created_at", "-pk").first()
        )
        return Response({"memberNo": member.member_no, "displayName": member.display_name, "evaluatedAt": now,
                         "planCode": term.plan.plan_code if term else None, "validThrough": term.ends_at if term else None,
                         "activationKind": term.activation_kind if term else None,
                         "effectiveStatus": term_state(term, now) if term else "NONE"})


class StaffMemberships(APIView):
    permission_classes = [ClubAdmin]

    def get(self, request, pk=None):
        qs = Membership.objects.select_related("plan")
        if pk is not None:
            return Response(membership_data(get_object_or_404(qs, pk=pk)))
        if "memberId" in request.query_params:
            qs = qs.filter(member_id=query_id(request.query_params["memberId"]))
        if "planCode" in request.query_params:
            code = serializers.ChoiceField(choices=Plan.Code.choices).run_validation(request.query_params["planCode"])
            qs = qs.filter(plan__plan_code=code)
        return membership_list(request, qs)

    def post(self, request):
        return Response(membership_data(issue_membership(**use_input(TermInput, request.data))), status=201)


class StaffMembershipAction(APIView):
    permission_classes = [ClubAdmin]

    def post(self, request, pk):
        values = use_input(MembershipAction, request.data)
        if values["action"] == "RENEW":
            return Response(membership_data(renew_membership(pk, values.get("plan_id"))), status=201)
        return Response(membership_data(change_membership(pk, values["action"])))


def invoice_queryset():
    return Invoice.objects.select_related("membership").annotate(
        paid_total=Coalesce(Sum("receipts__amount", filter=applied_payments("receipts__")), Value(Decimal("0.00")),
                            output_field=DecimalField(max_digits=12, decimal_places=2)),
    )


class Invoices(APIView):
    permission_classes = [OwnMember]

    def get_queryset(self):
        return invoice_queryset().filter(membership__member=self.request.user.member)

    def get(self, request, pk=None):
        qs = self.get_queryset()
        if pk is not None:
            invoice = get_object_or_404(qs, pk=pk)
            return Response(invoice_data(invoice) | {"lines": [] if invoice.membership.status == Membership.Status.CANCELED else [
                {"label": "Membership term", "amount": amount(invoice.total), "position": 1}
            ], "adjustments": [], "receipts": [receipt_data(payment) for payment in invoice.receipts.filter(
                verification_status=Payment.Verification.VERIFIED,
            ).select_related("invoice", "reversal").order_by("received_at", "pk")]})
        state = request.query_params.get("state")
        if state == "VOID":
            qs = qs.filter(membership__status=Membership.Status.CANCELED)
        elif state:
            qs = qs.exclude(membership__status=Membership.Status.CANCELED)
            if state == "SETTLED":
                qs = qs.filter(paid_total=F("total"))
            elif state == "UNPAID":
                qs = qs.filter(total__gt=0, paid_total=0)
            elif state == "PARTIAL":
                qs = qs.filter(paid_total__gt=0, paid_total__lt=F("total"))
            elif state != "ISSUED":
                raise serializers.ValidationError({"state": "Unsupported invoice state."})
        return list_data(request, date_filters(request, qs, "created_at"), invoice_data,
                         {"issuedAt": "created_at", "-issuedAt": "-created_at"}, "-issuedAt")


class StaffInvoices(Invoices):
    permission_classes = [ClubAdmin]

    def get_queryset(self):
        qs = invoice_queryset()
        if "memberId" in self.request.query_params:
            qs = qs.filter(membership__member_id=query_id(self.request.query_params["memberId"]))
        q = self.request.query_params.get("q", "").strip()
        if q:
            qs = qs.filter(pk=query_id(q)) if q.isascii() and q.isdigit() else qs.none()
        return qs


class Receipts(APIView):
    permission_classes = [OwnMember]
    default_status = Payment.Verification.VERIFIED

    def get_queryset(self):
        return Payment.objects.filter(invoice__membership__member=self.request.user.member).select_related("invoice", "reversal")

    def get(self, request, pk=None):
        qs = self.get_queryset()
        if pk is not None:
            return Response(receipt_data(get_object_or_404(qs, pk=pk)))
        verification = request.query_params.get("verificationStatus", self.default_status)
        if verification is not None:
            verification = serializers.ChoiceField(choices=Payment.Verification.choices).run_validation(verification)
            qs = qs.filter(verification_status=verification)
        if "invoiceId" in request.query_params:
            qs = qs.filter(invoice_id=query_id(request.query_params["invoiceId"]))
        return list_data(request, date_filters(request, qs, "received_at"), receipt_data,
                         {"receivedAt": "received_at", "-receivedAt": "-received_at", "-amount": "-amount"}, "-receivedAt")


class StaffReceipts(Receipts):
    permission_classes = [ClubAdmin]
    default_status = None

    def get_queryset(self):
        qs = Payment.objects.select_related("invoice", "reversal")
        if "memberId" in self.request.query_params:
            qs = qs.filter(invoice__membership__member_id=query_id(self.request.query_params["memberId"]))
        return qs


class RecordPayment(APIView):
    permission_classes = [ClubAdmin]

    def post(self, request, pk):
        payment, replayed = record_payment(pk, request.user, **use_input(PaymentInput, request.data))
        return replay_response(receipt_data(payment), replayed)


class StaffPaymentDecision(APIView):
    permission_classes = [ClubAdmin]

    def post(self, request, pk):
        return Response(receipt_data(decide_payment(pk, request.user, **use_input(PaymentDecision, request.data))))


class StaffPaymentReversal(APIView):
    permission_classes = [ClubAdmin]

    def post(self, request, pk):
        payment, replayed = reverse_payment(pk, request.user, **use_input(FinanceReason, request.data))
        return replay_response(receipt_data(payment), replayed)
