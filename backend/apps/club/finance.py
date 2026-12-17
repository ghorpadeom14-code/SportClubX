from decimal import Decimal

from django.db import IntegrityError, transaction
from django.db.models import Q, Sum
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers
from rest_framework.exceptions import PermissionDenied

from .api_common import Conflict, is_club_admin
from .models import Invoice, Member, Membership, Notification, Payment, PaymentReversal
from .notifications import notify


def applied_payments(prefix=""):
    return Q(**{prefix + "verification_status": Payment.Verification.VERIFIED, prefix + "reversal__isnull": True})


def invoice_paid(invoice):
    return invoice.receipts.filter(applied_payments()).aggregate(total=Sum("amount"))["total"] or Decimal("0.00")


def require_admin(actor):
    if not is_club_admin(actor):
        raise PermissionDenied()


def ensure_open(invoice):
    if invoice.membership.status == Membership.Status.CANCELED:
        raise Conflict("This membership was canceled.", code="invalid_transition")


@transaction.atomic
def record_payment(invoice_id, actor, reference, amount, method, received_at, verify=False):
    require_admin(actor)
    invoice = get_object_or_404(Invoice.objects.select_for_update(), pk=invoice_id)
    existing = Payment.objects.filter(reference=reference).first()
    if existing is not None:
        if (existing.invoice_id, existing.amount, existing.method, existing.received_at) != (invoice.pk, amount, method, received_at):
            raise Conflict("This payment reference is already in use.", code="duplicate_receipt_reference")
        return existing, True
    ensure_open(invoice)
    now = timezone.now()
    if received_at > now:
        raise serializers.ValidationError({"receivedAt": "Received time cannot be in the future."})
    pending = invoice.receipts.filter(verification_status=Payment.Verification.PENDING).aggregate(total=Sum("amount"))["total"]
    if amount <= 0 or amount > invoice.total - invoice_paid(invoice) - (pending or Decimal("0.00")):
        raise Conflict("The payment must be positive and within the unreserved balance.", code="amount_exceeds_balance")
    try:
        with transaction.atomic():
            payment = Payment.objects.create(
                invoice=invoice, recorded_by=actor, reference=reference, amount=amount, method=method, received_at=received_at,
                verification_status=Payment.Verification.VERIFIED if verify else Payment.Verification.PENDING,
                decided_by=actor if verify else None, decided_at=now if verify else None,
            )
    except IntegrityError as exc:
        raise Conflict("This payment reference is already in use.", code="duplicate_receipt_reference") from exc
    if verify:
        notify(invoice.membership.member_id, Notification.Kind.PAYMENT, "VERIFIED", payment.pk, "Your payment was verified.")
    return payment, False


@transaction.atomic
def decide_payment(payment_id, actor, action, reason=""):
    require_admin(actor)
    target = get_object_or_404(Payment.objects.only("invoice_id"), pk=payment_id)
    invoice = Invoice.objects.select_for_update().get(pk=target.invoice_id)
    payment = Payment.objects.select_for_update().get(pk=payment_id)
    result = Payment.Verification.VERIFIED if action == "VERIFY" else Payment.Verification.REJECTED
    if payment.verification_status == result and not getattr(payment, "reversal", None):
        if payment.decision_reason != reason:
            raise Conflict("This payment already has a different decision.", code="invalid_transition")
        return payment
    if payment.verification_status != Payment.Verification.PENDING:
        raise Conflict("Only pending payments can be verified or rejected.", code="invalid_transition")
    if result == Payment.Verification.VERIFIED:
        ensure_open(invoice)
        if payment.amount > invoice.total - invoice_paid(invoice):
            raise Conflict("This payment exceeds the remaining balance.", code="amount_exceeds_balance")
    payment.verification_status = result
    payment.decided_by = actor
    payment.decided_at = timezone.now()
    payment.decision_reason = reason
    payment.save(update_fields=["verification_status", "decided_by", "decided_at", "decision_reason", "updated_at"])
    if result == Payment.Verification.VERIFIED:
        notify(invoice.membership.member_id, Notification.Kind.PAYMENT, "VERIFIED", payment.pk, "Your payment was verified.")
    return payment


@transaction.atomic
def reverse_payment(payment_id, actor, reason):
    require_admin(actor)
    target = get_object_or_404(Payment.objects.select_related("invoice__membership"), pk=payment_id)
    # Match membership approval and cancellation: lock member, term, then invoice.
    Member.objects.select_for_update().get(pk=target.invoice.membership.member_id)
    term = Membership.objects.select_for_update().get(pk=target.invoice.membership_id)
    invoice = Invoice.objects.select_for_update().get(pk=target.invoice_id)
    payment = Payment.objects.select_for_update().get(pk=payment_id)
    existing = getattr(payment, "reversal", None)
    if existing is not None:
        if existing.reason != reason:
            raise Conflict("This receipt already has a different reversal.", code="invalid_transition")
        return payment, True
    if payment.verification_status != Payment.Verification.VERIFIED:
        raise Conflict("Only verified payments can be reversed.", code="invalid_transition")
    PaymentReversal.objects.create(payment=payment, recorded_by=actor, reason=reason)
    notify(term.member_id, Notification.Kind.PAYMENT, "REVERSED", payment.pk, "Your payment was reversed.")
    if (term.status in (Membership.Status.ACTIVE, Membership.Status.SCHEDULED) and term.ends_at > timezone.now()
            and invoice_paid(invoice) < invoice.total):
        term.status = Membership.Status.PENDING
        term.save(update_fields=["status", "updated_at"])
    return payment, False
