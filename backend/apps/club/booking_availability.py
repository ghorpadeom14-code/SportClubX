from collections import Counter
from datetime import timedelta

from django.db.models import DurationField, Exists, ExpressionWrapper, F, OuterRef
from django.shortcuts import get_object_or_404
from django.utils import timezone

from .models import Booking, Facility, Slot, Sport
from .scheduling import CLUB_TIME_ZONE, active_blackouts, date_interval, held_bookings, operating_hours, overlapping, within_operating_hours
from .services import booking_term, booking_week, can_book_sport, reject


def month_after(month):
    return (month.replace(day=28) + timedelta(days=4)).replace(day=1)


class BookingAvailability:
    def __init__(self, member, facility_id, sport_id, party_size, duration, reschedule_id=None):
        self.now = timezone.now()
        self.today = timezone.localdate(self.now, CLUB_TIME_ZONE)
        self.timezone = str(CLUB_TIME_ZONE)
        self.facility = get_object_or_404(Facility, pk=facility_id, published=True,
                                         member_bookable=True, status=Facility.Status.OPEN)
        sport = get_object_or_404(Sport, pk=sport_id, published=True, facility=self.facility)
        if party_size > self.facility.capacity:
            reject("The party exceeds this facility's capacity.", "facility_unavailable")

        confirmed = Booking.objects.filter(member=member, status=Booking.Status.CONFIRMED)
        holds = held_bookings(self.facility)
        history = Booking.objects.filter(member=member).exclude(status=Booking.Status.CANCELED)
        existing_slot = None
        if reschedule_id is not None:
            old = get_object_or_404(confirmed.select_related("slot"), pk=reschedule_id)
            if old.slot.starts_at <= self.now + timedelta(hours=12):
                reject("The rescheduling window is closed.", "rescheduling_closed")
            confirmed = confirmed.exclude(pk=old.pk)
            history = history.exclude(pk=old.pk)
            holds = holds.exclude(pk=old.pk)
            existing_slot = old.slot_id

        term = booking_term(member, self.now)
        self.message = None
        self.inventory = Slot.objects.none()
        self.slots = Slot.objects.none()
        self.weekly = Counter()
        self.hours = None
        self.weekly_limit = 0

        if term is None:
            self.message = "Activate an eligible membership to view bookable dates."
            return
        if not can_book_sport(member, sport):
            self.message = "Enroll in an active program for this sport before booking."
            return

        # Apply the same exclusive IST advance window and quotas used during booking.
        stop = date_interval(self.today + timedelta(days=term.advance_booking_days))[0]
        end = min(stop, term.ends_at)
        active_limit_reached = confirmed.filter(slot__ends_at__gt=self.now).count() >= term.active_booking_limit
        if active_limit_reached:
            self.message = "Your active booking limit has been reached."
        self.weekly_limit = term.weekly_booking_limit
        self.weekly = Counter(booking_week(start) for start in history.filter(
            slot__starts_at__gte=booking_week(self.now),
            slot__starts_at__lt=booking_week(end) + timedelta(days=7),
        ).values_list("slot__starts_at", flat=True))
        self.hours = operating_hours(self.facility)
        self.inventory = Slot.objects.filter(facility=self.facility, starts_at__gt=self.now,
                                             starts_at__lt=stop, ends_at__lte=term.ends_at).exclude(pk=existing_slot)
        blocked = overlapping(active_blackouts(self.facility), OuterRef("starts_at"), OuterRef("ends_at"))
        occupied = overlapping(holds, OuterRef("starts_at"), OuterRef("ends_at"), "held_slot__")
        clashes = overlapping(confirmed, OuterRef("starts_at"), OuterRef("ends_at"), "slot__")
        self.slots = self.inventory.annotate(
            length=ExpressionWrapper(F("ends_at") - F("starts_at"), output_field=DurationField()),
            blocked=Exists(blocked), occupied=Exists(occupied), clashes=Exists(clashes),
        ).filter(length=timedelta(minutes=duration))

    def classify(self, slot):
        if (self.message or not slot.is_open or slot.blocked or slot.clashes or
                self.weekly[booking_week(slot.starts_at)] >= self.weekly_limit or
                not within_operating_hours(self.hours, slot.starts_at, slot.ends_at)):
            return "UNAVAILABLE"
        return "FULLY_BOOKED" if slot.occupied else "AVAILABLE"

    def date_slots(self, day):
        start, end = date_interval(day)
        slots = self.slots.filter(starts_at__gte=start, starts_at__lt=end).order_by("starts_at", "pk")
        return {
            "timezone": self.timezone, "date": day,
            "slots": [{"startsAt": slot.starts_at, "endsAt": slot.ends_at}
                      for slot in slots.iterator() if self.classify(slot) == "AVAILABLE"],
        }

    def boundary(self, order):
        if self.message:
            return None
        open_slots = self.slots.filter(is_open=True, occupied=False, blocked=False, clashes=False).order_by(order)
        for slot in open_slots.iterator(chunk_size=64):
            if self.classify(slot) == "AVAILABLE":
                return timezone.localdate(slot.starts_at, CLUB_TIME_ZONE)
        return None

    def calendar(self, month):
        first, last = self.boundary("starts_at"), self.boundary("-starts_at")
        month = month or (first or self.today).replace(day=1)
        after = month_after(month)
        start, end = date_interval(month)[0], date_interval(after)[0]
        dates = {}
        for slot in self.slots.filter(starts_at__gte=start, starts_at__lt=end).order_by("starts_at", "pk").iterator():
            day = timezone.localdate(slot.starts_at, CLUB_TIME_ZONE)
            counts = dates.setdefault(day, Counter())
            counts[self.classify(slot)] += 1
        days = [{"date": day, "availableSlots": counts["AVAILABLE"], "status": (
            "AVAILABLE" if counts["AVAILABLE"] else
            "FULLY_BOOKED" if counts["FULLY_BOOKED"] else "UNAVAILABLE"
        )} for day, counts in dates.items()]
        durations = self.inventory.filter(is_open=True).order_by().annotate(
            length=ExpressionWrapper(F("ends_at") - F("starts_at"), output_field=DurationField()),
        ).values_list("length", flat=True).distinct()
        return {
            "timezone": self.timezone, "month": month.isoformat()[:7], "days": days,
            "earliestDate": first, "latestDate": last, "message": self.message,
            "previousMonth": (month - timedelta(days=1)).isoformat()[:7]
            if first and month > first.replace(day=1) else None,
            "nextMonth": after.isoformat()[:7] if last and after <= last else None,
            "durations": sorted({int(length.total_seconds() / 60) for length in durations
                                 if timedelta(0) < length <= timedelta(days=1) and length.total_seconds() % 60 == 0}),
        }
