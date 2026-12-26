from datetime import datetime, time, timedelta, timezone as utc_timezone
from zoneinfo import ZoneInfo

from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers

from .api_common import Conflict
from .models import Booking, Facility, FacilityBlackout, FacilitySchedule


CLUB_TIME_ZONE = ZoneInfo("Asia/Kolkata")


def overlapping(query, start, end, prefix=""):
    return query.filter(**{f"{prefix}starts_at__lt": end, f"{prefix}ends_at__gt": start})


def active_blackouts(facility):
    return FacilityBlackout.objects.filter(facility=facility, released_at__isnull=True)


def held_bookings(facility):
    return Booking.objects.filter(held_slot__facility=facility)


def operating_hours(facility):
    schedule = getattr(facility, "operating_schedule", None)
    return schedule.weekly_hours if schedule else None


def within_operating_hours(hours, start, end):
    if hours is None:
        return True
    local_start = timezone.localtime(start, CLUB_TIME_ZONE)
    day = local_start.date()
    zone = local_start.tzinfo
    for rule in hours:
        if rule["weekday"] != day.weekday():
            continue
        opened = datetime.combine(day, time.fromisoformat(rule["opensAt"]), zone)
        if rule["closesAt"] == "24:00":
            _, closed = date_interval(day)
        else:
            closed = datetime.combine(day, time.fromisoformat(rule["closesAt"]), zone).replace(fold=1)
        if opened.astimezone(utc_timezone.utc) <= start.astimezone(utc_timezone.utc) and (
            end.astimezone(utc_timezone.utc) <= closed.astimezone(utc_timezone.utc)
        ):
            return True
    return False


@transaction.atomic
def set_operating_hours(facility_id, hours):
    facility = get_object_or_404(Facility.objects.select_for_update(), pk=facility_id)
    future = held_bookings(facility).filter(held_slot__ends_at__gt=timezone.now()).select_related("held_slot")
    if any(not within_operating_hours(hours, booking.held_slot.starts_at, booking.held_slot.ends_at) for booking in future):
        raise Conflict("Operating hours would affect a confirmed booking.", code="booking_conflict")
    FacilitySchedule.objects.update_or_create(facility=facility, defaults={"weekly_hours": hours})
    return facility


def date_interval(day):
    if day == datetime.max.date():
        raise serializers.ValidationError({"date": "Choose a date before the end of the supported calendar."})
    return tuple(
        datetime.combine(day + timedelta(days=offset), time.min, CLUB_TIME_ZONE).astimezone(utc_timezone.utc)
        for offset in (0, 1)
    )


@transaction.atomic
def add_blackout(facility_id, starts_at, ends_at, reason):
    facility = get_object_or_404(Facility.objects.select_for_update(), pk=facility_id)
    if starts_at >= ends_at or ends_at <= timezone.now():
        raise serializers.ValidationError({"endsAt": "Choose an interval ending in the future."})
    if overlapping(held_bookings(facility), starts_at, ends_at, "held_slot__").exists():
        raise Conflict("Cancel or reschedule affected bookings before adding a blackout.", code="booking_conflict")
    if overlapping(active_blackouts(facility), starts_at, ends_at).exists():
        raise Conflict("This facility already has an overlapping blackout.", code="schedule_conflict")
    return FacilityBlackout.objects.create(facility=facility, starts_at=starts_at, ends_at=ends_at, reason=reason)


@transaction.atomic
def release_blackout(facility_id, blackout_id):
    facility = get_object_or_404(Facility.objects.select_for_update(), pk=facility_id)
    blackout = get_object_or_404(FacilityBlackout.objects.select_for_update(), pk=blackout_id, facility=facility)
    if blackout.released_at is None:
        blackout.released_at = timezone.now()
        blackout.save(update_fields=["released_at", "updated_at"])
    return blackout
