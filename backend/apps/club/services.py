from datetime import timedelta
from decimal import Decimal
from hashlib import sha256

from django.db import IntegrityError, transaction
from django.db.models import Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers

from .api_common import Conflict
from .models import Booking, Enrollment, Facility, Invoice, Member, Membership, Payment, Plan, Slot, Sport


def reject(message, code):
    raise Conflict(message, code=code)


def invoice_paid(invoice):
    return invoice.receipts.aggregate(total=Sum("amount"))["total"] or Decimal("0.00")


@transaction.atomic
def add_slot(facility_id, starts_at, ends_at):
    facility = get_object_or_404(Facility.objects.select_for_update(), pk=facility_id)
    if starts_at >= ends_at or starts_at <= timezone.now():
        raise serializers.ValidationError({"startsAt": "Choose a future interval with a valid end."})
    if Slot.objects.filter(facility=facility, starts_at__lt=ends_at, ends_at__gt=starts_at).exists():
        reject("This facility already has an overlapping slot.", "schedule_conflict")
    return Slot.objects.create(facility=facility, starts_at=starts_at, ends_at=ends_at)


@transaction.atomic
def set_slot_open(slot_id, is_open):
    target = get_object_or_404(Slot, pk=slot_id)
    Facility.objects.select_for_update().get(pk=target.facility_id)
    slot = Slot.objects.select_for_update().get(pk=slot_id)
    if not is_open and Booking.objects.filter(held_slot=slot).exists():
        reject("Cancel the active booking before closing this slot.", "booking_conflict")
    slot.is_open = is_open
    slot.save(update_fields=["is_open", "updated_at"])
    return slot


@transaction.atomic
def create_booking(member_id, facility_id, sport_id, starts_at, ends_at, party_size, key):
    key = sha256(key.encode()).hexdigest()
    now = timezone.now()
    # Always acquire member, facility, slot locks in this order.
    member = get_object_or_404(Member.objects.select_for_update(), pk=member_id)
    previous = Booking.objects.filter(member=member, request_key=key).select_related("slot").first()
    if previous:
        if (previous.slot.facility_id, previous.sport_id, previous.slot.starts_at, previous.slot.ends_at, previous.party_size) != (
            facility_id, sport_id, starts_at, ends_at, party_size,
        ):
            reject("This key already identifies a different booking request.", "idempotency_key_reused")
        return previous, True

    facility = get_object_or_404(Facility.objects.select_for_update(), pk=facility_id, published=True)
    sport = get_object_or_404(Sport, pk=sport_id, published=True)
    if facility.status != Facility.Status.OPEN or not facility.member_bookable or not facility.sports.filter(pk=sport_id).exists() or party_size > facility.capacity:
        raise serializers.ValidationError({"facilityId": "The facility does not support this sport or party size."})
    if starts_at <= now or ends_at <= starts_at:
        raise serializers.ValidationError({"startsAt": "Choose a valid future booking interval."})

    term = Membership.objects.filter(
        member=member, status__in=[Membership.Status.ACTIVE, Membership.Status.SCHEDULED],
        starts_at__lte=now, ends_at__gte=ends_at,
    ).select_related("invoice").first()
    if member.status != Member.Status.ACTIVE or term is None or invoice_paid(term.invoice) < term.invoice.total:
        reject("An active paid membership is required.", "eligibility_changed")
    if sport.enrollment_required and not Enrollment.objects.filter(
        member=member, active=True, program__sport=sport, program__published=True,
    ).exists():
        reject("An active program enrollment for this sport is required.", "eligibility_changed")
    if timezone.localdate(starts_at) >= timezone.localdate(now) + timedelta(days=term.advance_booking_days):
        reject("This booking is outside your plan's advance booking window.", "quota_exceeded")

    slot = Slot.objects.select_for_update().filter(
        facility=facility, is_open=True, starts_at=starts_at, ends_at=ends_at,
    ).first()
    if slot is None or Booking.objects.filter(held_slot=slot).exists():
        reject("This slot is unavailable.", "booking_conflict")
    confirmed = Booking.objects.filter(member=member, status=Booking.Status.CONFIRMED)
    if confirmed.filter(slot__starts_at__lt=ends_at, slot__ends_at__gt=starts_at).exists():
        reject("You already have a booking in this interval.", "schedule_conflict")
    week = timezone.localtime(starts_at).replace(hour=0, minute=0, second=0, microsecond=0)
    week -= timedelta(days=week.weekday())
    weekly = Booking.objects.filter(member=member, slot__starts_at__gte=week, slot__starts_at__lt=week + timedelta(days=7))
    if (confirmed.filter(slot__ends_at__gt=now).count() >= term.active_booking_limit or
            weekly.exclude(status=Booking.Status.CANCELED).count() >= term.weekly_booking_limit):
        reject("This booking exceeds your plan limit.", "quota_exceeded")
    try:
        with transaction.atomic():
            return Booking.objects.create(slot=slot, held_slot=slot, member=member, sport=sport,
                                          party_size=party_size, request_key=key), False
    except IntegrityError as exc:
        raise Conflict("This slot is unavailable.", code="booking_conflict") from exc


@transaction.atomic
def change_booking(booking_id, new_status, actor, reason="", member_id=None):
    scope = Booking.objects.all()
    if member_id is not None:
        scope = scope.filter(member_id=member_id)
    target = get_object_or_404(scope.select_related("slot"), pk=booking_id)
    Member.objects.select_for_update().get(pk=target.member_id)
    Facility.objects.select_for_update().get(pk=target.slot.facility_id)
    Slot.objects.select_for_update().get(pk=target.slot_id)
    booking = scope.select_for_update().get(pk=target.pk)
    if booking.status == new_status:
        return booking
    if booking.status != Booking.Status.CONFIRMED:
        reject("Only a confirmed booking can change status.", "invalid_transition")
    now = timezone.now()
    if (member_id is not None and target.slot.starts_at <= now + timedelta(hours=12)):
        reject("The cancellation window is closed.", "cancellation_closed")
    if new_status != Booking.Status.CANCELED and target.slot.ends_at > now:
        reject("Record an outcome after the slot has ended.", "invalid_transition")
    booking.status = new_status
    booking.held_slot = None
    booking.canceled_at = now if new_status == Booking.Status.CANCELED else None
    booking.outcome_at = now if new_status != Booking.Status.CANCELED else None
    booking.outcome_by = actor
    booking.outcome_reason = reason
    booking.save(update_fields=["status", "held_slot", "canceled_at", "outcome_at", "outcome_by", "outcome_reason", "updated_at"])
    return booking


@transaction.atomic
def issue_membership(member_id, plan_id, starts_at, ends_at):
    member = get_object_or_404(Member.objects.select_for_update(), pk=member_id)
    plan = get_object_or_404(Plan.objects.select_for_update(), pk=plan_id)
    if ends_at <= starts_at or ends_at <= timezone.now():
        raise serializers.ValidationError({"endsAt": "Enter a valid future term end."})
    overlapping = Membership.objects.filter(member=member, starts_at__lt=ends_at, ends_at__gt=starts_at)
    if overlapping.exclude(status__in=[Membership.Status.EXPIRED, Membership.Status.CANCELED]).exists():
        reject("The member already has an overlapping term.", "membership_conflict")
    term = Membership.objects.create(
        member=member, plan=plan, starts_at=starts_at, ends_at=ends_at,
        active_booking_limit=plan.active_booking_limit, weekly_booking_limit=plan.weekly_booking_limit,
        advance_booking_days=plan.advance_booking_days,
    )
    Invoice.objects.create(membership=term, total=plan.price, currency=plan.currency)
    return term


@transaction.atomic
def change_membership(term_id, action):
    target = get_object_or_404(Membership, pk=term_id)
    Member.objects.select_for_update().get(pk=target.member_id)
    term = Membership.objects.select_for_update().get(pk=term_id)
    invoice = Invoice.objects.select_for_update().get(membership=term)
    now = timezone.now()
    if action == "APPROVE":
        if term.status in (Membership.Status.ACTIVE, Membership.Status.SCHEDULED):
            return term
        if term.status != Membership.Status.PENDING or term.ends_at <= now:
            reject("Only an unexpired pending term can be approved.", "invalid_transition")
        if invoice_paid(invoice) != invoice.total:
            reject("Settle the outstanding balance before approval.", "balance_outstanding")
        term.status = Membership.Status.SCHEDULED if term.starts_at > now else Membership.Status.ACTIVE
    else:
        if term.status == Membership.Status.CANCELED:
            return term
        if term.status not in (Membership.Status.PENDING, Membership.Status.SCHEDULED) or invoice_paid(invoice):
            reject("Only a pending or scheduled term without payments can be canceled.", "invalid_transition")
        term.status = Membership.Status.CANCELED
    term.save(update_fields=["status", "updated_at"])
    return term


@transaction.atomic
def record_payment(invoice_id, actor, reference, amount, method, received_at):
    invoice = get_object_or_404(Invoice.objects.select_for_update(), pk=invoice_id)
    existing = Payment.objects.filter(reference=reference).first()
    if existing:
        if (existing.invoice_id, existing.amount, existing.method, existing.received_at) != (invoice.pk, amount, method, received_at):
            reject("This payment reference is already in use.", "duplicate_receipt_reference")
        return existing, True
    if invoice.membership.status == Membership.Status.CANCELED:
        reject("This membership was canceled.", "invalid_transition")
    if received_at > timezone.now():
        raise serializers.ValidationError({"receivedAt": "Received time cannot be in the future."})
    if amount <= 0 or amount > invoice.total - invoice_paid(invoice):
        reject("The payment must be positive and within the outstanding balance.", "amount_exceeds_balance")
    try:
        with transaction.atomic():
            return Payment.objects.create(invoice=invoice, recorded_by=actor, reference=reference, amount=amount,
                                          method=method, received_at=received_at), False
    except IntegrityError as exc:
        raise Conflict("This payment reference is already in use.", code="duplicate_receipt_reference") from exc
