from django.db import transaction
from django.db.models import Q
from django.http import Http404
from django.shortcuts import get_object_or_404
from django.utils import timezone

from .api_common import Conflict
from .models import Event, EventAttendance, EventRegistration, Member, Membership, Notification
from .notifications import notify
from .finance import invoice_paid


def published_events(queryset):
    return queryset.filter(published=True).exclude(status=Event.Status.DRAFT).filter(
        Q(sport__isnull=True) | Q(sport__published=True),
    )


def effective_event_status(event, now):
    if event.status == Event.Status.OPEN and now >= event.registration_closes_at:
        return Event.Status.CLOSED
    return event.status


def has_event_membership(member, event, now):
    term = Membership.objects.filter(
        member=member, status__in=(Membership.Status.ACTIVE, Membership.Status.SCHEDULED),
        starts_at__lte=now, ends_at__gt=now, ends_at__gte=event.ends_at,
    ).select_related("invoice").first()
    invoice = getattr(term, "invoice", None)
    return invoice is not None and invoice_paid(invoice) >= invoice.total


@transaction.atomic
def register_for_event(member_id, event_id):
    member = get_object_or_404(Member.objects.select_for_update(), pk=member_id)
    event = get_object_or_404(Event.objects.select_for_update(), pk=event_id)
    if not published_events(Event.objects.filter(pk=event.pk)).exists():
        raise Http404
    existing = EventRegistration.objects.filter(event=event, member=member).first()
    if existing is not None:
        if existing.status != EventRegistration.Status.CONFIRMED:
            raise Conflict("This registration has already ended.", code="invalid_transition")
        return existing, False
    now = timezone.now()
    if member.status != Member.Status.ACTIVE or not member.user.is_active:
        raise Conflict("An active member account is required.", code="member_ineligible")
    if effective_event_status(event, now) != Event.Status.OPEN or event.starts_at <= now:
        raise Conflict("Registration is closed.", code="registration_closed")
    if event.requires_membership and not has_event_membership(member, event, now):
        raise Conflict("An active paid membership covering the event is required.", code="membership_required")
    if event.registrations.filter(status=EventRegistration.Status.CONFIRMED).count() >= event.capacity:
        raise Conflict("This event is full.", code="event_full")
    registration = EventRegistration.objects.create(event=event, member=member)
    notify(member.pk, Notification.Kind.EVENT, "CONFIRMED", registration.pk, "Your event registration is confirmed.")
    return registration, True


@transaction.atomic
def withdraw_from_event(member_id, registration_id):
    target = get_object_or_404(EventRegistration.objects.only("event_id"), pk=registration_id, member_id=member_id)
    event = Event.objects.select_for_update().get(pk=target.event_id)
    registration = EventRegistration.objects.select_for_update().get(pk=target.pk)
    if registration.status == EventRegistration.Status.WITHDRAWN:
        return registration
    if registration.status != EventRegistration.Status.CONFIRMED or event.starts_at <= timezone.now():
        raise Conflict("Only a confirmed registration for an event that has not started can be withdrawn.",
                       code="invalid_transition")
    registration.status = EventRegistration.Status.WITHDRAWN
    registration.save(update_fields=["status", "updated_at"])
    notify(member_id, Notification.Kind.EVENT, "WITHDRAWN", registration.pk, "Your event registration was withdrawn.")
    return registration


@transaction.atomic
def mark_event_attendance(event_id, registration_id, status, actor):
    event = get_object_or_404(Event.objects.select_for_update(), pk=event_id)
    registration = get_object_or_404(EventRegistration.objects.select_for_update(), pk=registration_id, event=event)
    now = timezone.now()
    if (registration.status != EventRegistration.Status.CONFIRMED
            or event.status in (Event.Status.DRAFT, Event.Status.CANCELED)
            or event.starts_at > now
            or (status == EventAttendance.Status.ABSENT and event.ends_at > now)):
        raise Conflict("Attendance cannot be marked for this registration at this time.", code="invalid_transition")
    attendance, created = EventAttendance.objects.get_or_create(
        registration=registration, defaults={"status": status, "marked_by": actor},
    )
    if not created and attendance.status != status:
        attendance.status = status
        attendance.marked_by = actor
        attendance.save(update_fields=["status", "marked_by", "updated_at"])
    return attendance
