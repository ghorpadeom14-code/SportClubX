from calendar import monthrange
from datetime import timedelta
from hashlib import sha256

from django.db import IntegrityError, transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers

from .api_common import Conflict
from .finance import invoice_paid
from .models import Booking, Enrollment, Facility, Invoice, Member, Membership, Notification, Plan, Slot, Sport
from .notifications import notify
from .scheduling import CLUB_TIME_ZONE, active_blackouts, held_bookings, operating_hours, overlapping, within_operating_hours


def reject(message, code):
    raise Conflict(message, code=code)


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
    # Always acquire member, facility, slot locks in this order.
    member = get_object_or_404(Member.objects.select_for_update(), pk=member_id)
    previous = Booking.objects.filter(member=member, request_key=key).select_related("slot").first()
    if previous:
        if previous.rescheduled_from_id or (previous.slot.facility_id, previous.sport_id, previous.slot.starts_at, previous.slot.ends_at, previous.party_size) != (
            facility_id, sport_id, starts_at, ends_at, party_size,
        ):
            reject("This key already identifies a different booking request.", "idempotency_key_reused")
        return previous, True

    facility = get_object_or_404(Facility.objects.select_for_update(), pk=facility_id, published=True)
    booking = reserve_slot(member, facility, sport_id, starts_at, ends_at, party_size, key)
    notify(member.pk, Notification.Kind.BOOKING, "CONFIRMED", booking.pk, "Your booking is confirmed.")
    return booking, False


def reserve_slot(member, facility, sport_id, starts_at, ends_at, party_size, key, previous=None):
    now = timezone.now()
    sport = get_object_or_404(Sport, pk=sport_id, published=True)
    if (not facility.published or facility.status != Facility.Status.OPEN or not facility.member_bookable or
            not facility.sports.filter(pk=sport_id).exists() or not 1 <= party_size <= facility.capacity):
        raise serializers.ValidationError({"facilityId": "The facility does not support this sport or party size."})
    if starts_at <= now or ends_at <= starts_at:
        raise serializers.ValidationError({"startsAt": "Choose a valid future booking interval."})
    if not within_operating_hours(operating_hours(facility), starts_at, ends_at) or overlapping(
        active_blackouts(facility), starts_at, ends_at,
    ).exists():
        reject("The facility is closed during this interval.", "facility_unavailable")

    term = booking_term(member, now, through=ends_at)
    if term is None:
        reject("An active eligible membership is required.", "eligibility_changed")
    if not can_book_sport(member, sport):
        reject("An active program enrollment for this sport is required.", "eligibility_changed")
    if (timezone.localdate(starts_at, CLUB_TIME_ZONE) >=
            timezone.localdate(now, CLUB_TIME_ZONE) + timedelta(days=term.advance_booking_days)):
        reject("This booking is outside your plan's advance booking window.", "quota_exceeded")

    slot = Slot.objects.select_for_update().filter(
        facility=facility, is_open=True, starts_at=starts_at, ends_at=ends_at,
    ).first()
    if slot is None or overlapping(held_bookings(facility), starts_at, ends_at, "held_slot__").exists():
        reject("This slot is unavailable.", "booking_conflict")
    confirmed = Booking.objects.filter(member=member, status=Booking.Status.CONFIRMED)
    if previous:
        confirmed = confirmed.exclude(pk=previous.pk)
    if confirmed.filter(slot__starts_at__lt=ends_at, slot__ends_at__gt=starts_at).exists():
        reject("You already have a booking in this interval.", "schedule_conflict")
    week = booking_week(starts_at)
    weekly = Booking.objects.filter(member=member, slot__starts_at__gte=week, slot__starts_at__lt=week + timedelta(days=7))
    if previous:
        weekly = weekly.exclude(pk=previous.pk)
    if (confirmed.filter(slot__ends_at__gt=now).count() >= term.active_booking_limit or
            weekly.exclude(status=Booking.Status.CANCELED).count() >= term.weekly_booking_limit):
        reject("This booking exceeds your plan limit.", "quota_exceeded")
    try:
        with transaction.atomic():
            return Booking.objects.create(slot=slot, held_slot=slot, member=member, sport=sport,
                                          party_size=party_size, request_key=key, rescheduled_from=previous)
    except IntegrityError as exc:
        raise Conflict("This slot is unavailable.", code="booking_conflict") from exc


@transaction.atomic
def reschedule_booking(booking_id, actor, facility_id, sport_id, starts_at, ends_at, party_size, key, member_id=None):
    scope = Booking.objects.all()
    if member_id is not None:
        scope = scope.filter(member_id=member_id)
    target = get_object_or_404(scope.select_related("slot"), pk=booking_id)
    member = Member.objects.select_for_update().get(pk=target.member_id)
    key = sha256(key.encode()).hexdigest()
    replay = Booking.objects.filter(member=member, request_key=key).select_related("slot").first()
    if replay:
        actual = (replay.rescheduled_from_id, replay.slot.facility_id, replay.sport_id,
                  replay.slot.starts_at, replay.slot.ends_at, replay.party_size)
        if actual != (booking_id, facility_id, sport_id, starts_at, ends_at, party_size):
            reject("This key already identifies a different booking request.", "idempotency_key_reused")
        return replay, True
    facilities = {pk: get_object_or_404(Facility.objects.select_for_update(), pk=pk)
                  for pk in sorted({target.slot.facility_id, facility_id})}
    old = scope.select_for_update().get(pk=target.pk)
    now = timezone.now()
    if old.status != Booking.Status.CONFIRMED:
        reject("Only a confirmed booking can be rescheduled.", "invalid_transition")
    if target.slot.starts_at <= now + timedelta(hours=12 if member_id is not None else 0):
        reject("The rescheduling window is closed.", "rescheduling_closed")

    # Release the old hold within the transaction, so rollback restores the booking on any failure.
    old.status = Booking.Status.CANCELED
    old.held_slot = None
    old.canceled_at = now
    old.outcome_by = actor
    old.outcome_reason = "Rescheduled"
    old.save(update_fields=["status", "held_slot", "canceled_at", "outcome_by", "outcome_reason", "updated_at"])
    replacement = reserve_slot(member, facilities[facility_id], sport_id, starts_at, ends_at, party_size, key, previous=old)
    if replacement.slot_id == old.slot_id:
        reject("Choose a different slot to reschedule.", "schedule_conflict")
    notify(member.pk, Notification.Kind.BOOKING, "RESCHEDULED", replacement.pk, "Your booking was rescheduled.")
    return replacement, False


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
    if new_status == Booking.Status.CANCELED and target.slot.starts_at <= now + timedelta(hours=12 if member_id is not None else 0):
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
    title = {Booking.Status.CANCELED: "Your booking was canceled.", Booking.Status.COMPLETED: "Your booking was completed.",
             Booking.Status.NO_SHOW: "Your booking was marked as a no-show."}[new_status]
    notify(booking.member_id, Notification.Kind.BOOKING, new_status, booking.pk, title)
    return booking


def booking_term(member, now, through=None):
    if member.status != Member.Status.ACTIVE or not member.user.is_active:
        return None
    terms = Membership.objects.filter(
        member=member, status__in=(Membership.Status.ACTIVE, Membership.Status.SCHEDULED),
        starts_at__lte=now, ends_at__gt=now,
    ).select_related("invoice").order_by("-starts_at", "-pk")
    term = terms.first()
    if term is None or (through is not None and term.ends_at < through):
        return None
    if term.activation_kind == Membership.Kind.COMPLIMENTARY:
        return term
    invoice = getattr(term, "invoice", None)
    return term if invoice is not None and invoice_paid(invoice) >= invoice.total else None


def can_book_sport(member, sport):
    return not sport.enrollment_required or Enrollment.objects.filter(
        member=member, active=True, program__sport=sport, program__published=True,
    ).exists()


def booking_week(value):
    day = timezone.localtime(value, CLUB_TIME_ZONE).replace(hour=0, minute=0, second=0, microsecond=0)
    return day - timedelta(days=day.weekday())


def membership_end(starts_at, months, zone=None):
    local_start = timezone.localtime(starts_at, zone)
    year, month = divmod(local_start.year * 12 + local_start.month - 1 + months, 12)
    if year > 9999:
        raise serializers.ValidationError({"startsAt": "The start date is too late for this duration."})
    return local_start.replace(year=year, month=month + 1, day=min(local_start.day, monthrange(year, month + 1)[1]))


def create_term(member, plan, starts_at, ends_at, **fields):
    if Membership.objects.filter(member=member, starts_at__lt=ends_at, ends_at__gt=starts_at).exclude(
        status__in=(Membership.Status.EXPIRED, Membership.Status.CANCELED),
    ).exists():
        reject("The member already has an overlapping term.", "membership_conflict")
    return Membership.objects.create(
        member=member, plan=plan, starts_at=starts_at, ends_at=ends_at,
        active_booking_limit=plan.active_booking_limit, weekly_booking_limit=plan.weekly_booking_limit,
        advance_booking_days=plan.advance_booking_days, **fields,
    )


@transaction.atomic
def activate_membership(member_id, plan_id, key):
    member = get_object_or_404(Member.objects.select_for_update(), pk=member_id)
    if member.status != Member.Status.ACTIVE or not member.user.is_active:
        reject("Only active members can activate a membership.", "member_ineligible")
    key = sha256(key.encode()).hexdigest()
    previous = Membership.objects.filter(member=member, activation_key=key).select_related("plan").first()
    if previous:
        if previous.plan_id != plan_id:
            reject("This key already identifies another membership plan.", "idempotency_key_reused")
        return previous, True
    plan = get_object_or_404(Plan.objects.select_for_update(), pk=plan_id, published=True)
    starts_at = timezone.now()
    term = create_term(member, plan, starts_at, membership_end(starts_at, plan.term_months, CLUB_TIME_ZONE),
                       status=Membership.Status.ACTIVE, activation_kind=Membership.Kind.COMPLIMENTARY,
                       activation_key=key)
    notify(member.pk, Notification.Kind.MEMBERSHIP, "ACTIVATED", term.pk, "Your complimentary membership is active.")
    return term, False


@transaction.atomic
def issue_membership(member_id, plan_id, starts_at, ends_at=None):
    member = get_object_or_404(Member.objects.select_for_update(), pk=member_id)
    plan = get_object_or_404(Plan.objects.select_for_update(), pk=plan_id)
    now = timezone.now()
    if member.status != Member.Status.ACTIVE or not member.user.is_active:
        reject("Only active members can start or renew a term.", "member_ineligible")
    if not plan.published:
        reject("Publish the plan before issuing a term.", "plan_unavailable")
    if ends_at is None:
        ends_at = membership_end(starts_at, plan.term_months)
    if ends_at <= starts_at or ends_at <= now:
        raise serializers.ValidationError({"endsAt": "Enter a valid future term end."})
    term = create_term(member, plan, starts_at, ends_at)
    Invoice.objects.create(membership=term, total=plan.price, currency=plan.currency)
    return term


@transaction.atomic
def renew_membership(term_id, plan_id=None):
    target = get_object_or_404(Membership, pk=term_id)
    Member.objects.select_for_update().get(pk=target.member_id)
    term = Membership.objects.select_for_update().get(pk=term_id)
    if term.status not in (Membership.Status.ACTIVE, Membership.Status.SCHEDULED, Membership.Status.EXPIRED):
        reject("Only an approved or expired membership can be renewed.", "invalid_transition")
    if term.activation_kind == Membership.Kind.COMPLIMENTARY:
        reject("Complimentary memberships are activated by the member.", "invalid_transition")
    invoice = Invoice.objects.select_for_update().get(membership=term)
    if invoice_paid(invoice) != invoice.total:
        reject("Settle the outstanding balance before renewal.", "balance_outstanding")
    return issue_membership(term.member_id, plan_id or term.plan_id, max(term.ends_at, timezone.now()))


@transaction.atomic
def change_membership(term_id, action):
    target = get_object_or_404(Membership, pk=term_id)
    member = Member.objects.select_for_update().get(pk=target.member_id)
    term = Membership.objects.select_for_update().get(pk=term_id)
    invoice = (Invoice.objects.select_for_update().get(membership=term)
               if term.activation_kind == Membership.Kind.INVOICED else None)
    now = timezone.now()
    if action == "APPROVE":
        if invoice is None:
            reject("Complimentary memberships do not require approval.", "invalid_transition")
        if term.status in (Membership.Status.ACTIVE, Membership.Status.SCHEDULED):
            if term.ends_at <= now:
                reject("Expired terms cannot be approved.", "invalid_transition")
            if invoice_paid(invoice) != invoice.total:
                reject("Settle the outstanding balance before approval.", "balance_outstanding")
            return term
        if term.status != Membership.Status.PENDING or term.ends_at <= now:
            reject("Only an unexpired pending term can be approved.", "invalid_transition")
        if member.status != Member.Status.ACTIVE or not member.user.is_active:
            reject("Only active members can start a term.", "member_ineligible")
        if invoice_paid(invoice) != invoice.total:
            reject("Settle the outstanding balance before approval.", "balance_outstanding")
        term.status = Membership.Status.SCHEDULED if term.starts_at > now else Membership.Status.ACTIVE
    else:
        if term.status == Membership.Status.CANCELED:
            return term
        if term.status not in (Membership.Status.PENDING, Membership.Status.SCHEDULED, Membership.Status.ACTIVE) or term.ends_at <= now:
            reject("Only unexpired terms can be canceled.", "invalid_transition")
        if invoice is not None and invoice_paid(invoice):
            reject("A term with payments cannot be canceled without a reversal workflow.", "invalid_transition")
        if term.starts_at <= now and term.status in (Membership.Status.SCHEDULED, Membership.Status.ACTIVE) and Booking.objects.filter(
            member=member, held_slot__isnull=False, slot__ends_at__gt=now, slot__starts_at__lt=term.ends_at,
        ).exists():
            reject("Resolve confirmed bookings before canceling this term.", "membership_in_use")
        term.status = Membership.Status.CANCELED
    term.save(update_fields=["status", "updated_at"])
    title = "Your membership was approved." if action == "APPROVE" else "Your membership was canceled."
    notify(term.member_id, Notification.Kind.MEMBERSHIP, action, term.pk, title, revision=term.updated_at.isoformat())
    return term
