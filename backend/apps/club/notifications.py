from .models import Membership, Notification


def notify(member_id, kind, action, object_id, title, revision=""):
    Notification.objects.get_or_create(
        member_id=member_id, kind=kind, action=action, object_id=object_id, revision=revision,
        defaults={"title": title},
    )


def notify_event_canceled(recipients):
    Notification.objects.bulk_create([
        Notification(member_id=member_id, kind=Notification.Kind.EVENT, action="CANCELED",
                     object_id=registration_id, title="An event you registered for was canceled.")
        for registration_id, member_id in recipients
    ], batch_size=500)


def materialize_expiry(member, now):
    notified = member.notifications.filter(
        kind=Notification.Kind.MEMBERSHIP, action="EXPIRED",
    ).values("object_id")
    expired = member.membership_set.filter(
        status__in=(Membership.Status.ACTIVE, Membership.Status.SCHEDULED, Membership.Status.EXPIRED),
        ends_at__lte=now,
    ).exclude(pk__in=notified).values_list("pk", flat=True)
    for term_id in expired:
        notify(member.pk, Notification.Kind.MEMBERSHIP, "EXPIRED", term_id, "Your membership has expired.")
