from concurrent.futures import ThreadPoolExecutor
from datetime import timedelta
from decimal import Decimal
from threading import Barrier

from django.contrib.auth.models import Group
from django.db import close_old_connections, connection, connections
from django.db.migrations.executor import MigrationExecutor
from django.test import TestCase, TransactionTestCase, skipUnlessDBFeature
from django.utils import timezone
from rest_framework.test import APIClient

from .api_common import ADMIN_GROUP, Conflict
from .finance import invoice_paid, record_payment
from .models import Invoice, Member, Membership, Payment, PaymentReversal, Plan, User
from .services import issue_membership


def finance_fixture():
    admin = User.objects.create_user(email="finance@example.invalid")
    admin.groups.add(Group.objects.get_or_create(name=ADMIN_GROUP)[0])
    plan = Plan.objects.create(
        plan_code="GOLD", plan_name="Gold", published=True, price=Decimal("150.00"), currency="INR",
        term_months=1, active_booking_limit=2, weekly_booking_limit=4, advance_booking_days=7,
    )
    member = Member.objects.create(user=User.objects.create_user(email="member@example.invalid"), display_name="Member")
    now = timezone.now()
    term = issue_membership(member.pk, plan.pk, now - timedelta(minutes=1), now + timedelta(days=30))
    return admin, member, term


class FinanceTests(TestCase):
    @classmethod
    def setUpTestData(cls):
        cls.admin, cls.member, cls.term = finance_fixture()
        cls.other = Member.objects.create(user=User.objects.create_user(email="other@example.invalid"), display_name="Other")

    def setUp(self):
        self.client = APIClient()
        invoice_id = self.term.invoice.pk
        self.invoice = f"/api/v1/admin/invoices/{invoice_id}/"
        self.action = f"/api/v1/admin/memberships/{self.term.pk}/actions/"
        self.payload = {"sourceReference": "manual-fixture", "amount": "150.00", "method": "CASH",
                        "receivedAt": timezone.now().isoformat()}

    def test_pending_payment_requires_verification_and_is_owner_scoped(self):
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.post(self.invoice + "payments/", self.payload, format="json").status_code, 403)
        self.client.force_login(self.admin)
        created = self.client.post(self.invoice + "payments/", self.payload, format="json")
        self.assertEqual(created.status_code, 201, created.content)
        self.assertIsNone(created.json()["receiptNo"])
        self.assertEqual(created.json()["verificationStatus"], "PENDING")
        self.assertEqual(self.client.post(self.invoice + "payments/", self.payload, format="json").status_code, 200)
        self.assertEqual(self.client.post(self.action, {"action": "APPROVE"}, format="json").json()["code"], "balance_outstanding")
        self.assertEqual(self.client.get(self.invoice).json()["outstanding"], "150.00")
        payment = created.json()["id"]
        decision = f"/api/v1/admin/payments/{payment}/decision/"
        own_payment = f"/api/v1/member/payments/{payment}/"
        self.client.force_login(self.other.user)
        self.assertEqual(self.client.get(own_payment).status_code, 404)
        self.assertEqual(self.client.post(decision, {"action": "VERIFY"}, format="json").status_code, 403)
        self.client.force_login(self.member.user)
        self.assertEqual(self.client.get(own_payment).json()["verificationStatus"], "PENDING")
        self.assertEqual(self.client.get("/api/v1/member/payments/").json()["items"], [])
        self.client.force_login(self.admin)
        verified = self.client.post(decision, {"action": "VERIFY"}, format="json")
        self.assertEqual(verified.status_code, 200, verified.content)
        self.assertEqual(verified.json()["receiptNo"], payment)
        self.assertEqual(self.client.post(self.action, {"action": "APPROVE"}, format="json").json()["effectiveStatus"], "ACTIVE")
        self.assertEqual(self.client.get(self.invoice).json()["collectionState"], "SETTLED")
        self.assertEqual(self.client.post(decision, {"action": "REJECT", "reason": "Invalid state"}, format="json").status_code, 409)

    def test_full_reversal_is_a_separate_idempotent_record_and_reopens_balance(self):
        self.client.force_login(self.admin)
        data = self.client.post(self.invoice + "payments/", self.payload | {"verify": True}, format="json").json()
        self.assertEqual(data["verificationStatus"], "VERIFIED")
        self.assertEqual(self.client.post(self.action, {"action": "APPROVE"}, format="json").status_code, 200)
        reverse = f"/api/v1/admin/payments/{data['id']}/reversals/"
        result = self.client.post(reverse, {"reason": "Incorrect offline entry"}, format="json")
        self.assertEqual(result.status_code, 201, result.content)
        self.assertEqual(result.json()["reversalState"], "FULL")
        self.assertEqual(self.client.post(reverse, {"reason": "Incorrect offline entry"}, format="json").status_code, 200)
        self.assertEqual(PaymentReversal.objects.count(), 1)
        self.assertEqual(Payment.objects.get().amount, Decimal("150.00"))
        self.assertEqual(invoice_paid(self.term.invoice), Decimal("0.00"))
        self.term.refresh_from_db()
        self.assertEqual(self.term.status, Membership.Status.PENDING)
        self.assertEqual(self.client.post(self.action, {"action": "RENEW"}, format="json").status_code, 409)
        self.assertEqual(self.client.get(self.invoice).json()["outstanding"], "150.00")
        self.assertEqual(self.client.get("/api/v1/admin/invoices/?state=UNPAID").json()["items"][0]["id"], str(self.term.invoice.pk))

    def test_rejection_releases_pending_balance_without_issuing_a_receipt(self):
        self.client.force_login(self.admin)
        payment = self.client.post(self.invoice + "payments/", self.payload, format="json").json()
        decision = f"/api/v1/admin/payments/{payment['id']}/decision/"
        self.assertEqual(self.client.post(decision, {"action": "REJECT"}, format="json").status_code, 422)
        rejected = self.client.post(decision, {"action": "REJECT", "reason": "No transfer found"}, format="json")
        self.assertEqual(rejected.json()["verificationStatus"], "REJECTED")
        self.assertIsNone(rejected.json()["receiptNo"])
        self.assertEqual(self.client.post(decision, {"action": "VERIFY"}, format="json").status_code, 409)
        corrected = self.client.post(self.invoice + "payments/", self.payload | {"sourceReference": "corrected", "verify": True}, format="json")
        self.assertEqual(corrected.status_code, 201, corrected.content)
        self.assertEqual(invoice_paid(self.term.invoice), Decimal("150.00"))


class FinanceConcurrencyTests(TransactionTestCase):
    @skipUnlessDBFeature("has_select_for_update")
    def test_concurrent_recording_cannot_exceed_invoice_balance(self):
        if connection.vendor != "mysql":
            self.skipTest("Requires MySQL row locks.")
        admin, _, term = finance_fixture()
        invoice_id = term.invoice.pk
        barrier = Barrier(2)
        received = timezone.now()

        def record(reference):
            close_old_connections()
            try:
                barrier.wait(timeout=10)
                record_payment(invoice_id, admin, reference, Decimal("100.00"), Payment.Method.CASH, received, verify=True)
                return "recorded"
            except Conflict as exc:
                return exc.get_codes()
            finally:
                connections.close_all()

        with ThreadPoolExecutor(max_workers=2) as pool:
            self.assertCountEqual(pool.map(record, ["first", "second"]), ["recorded", "amount_exceeds_balance"])
        self.assertEqual(Payment.objects.count(), 1)
        self.assertEqual(invoice_paid(Invoice.objects.get(pk=invoice_id)), Decimal("100.00"))

    def test_migration_preserves_an_existing_admin_recorded_receipt(self):
        previous = ("club", "0011_eventregistration_eventattendance_and_more")
        admin, _, term = finance_fixture()
        invoice_id = term.invoice.pk
        executor = MigrationExecutor(connection)
        current = executor.loader.graph.leaf_nodes()
        executor.migrate([previous])
        try:
            old_payment = executor.loader.project_state([previous]).apps.get_model("club", "Payment")
            old = old_payment.objects.create(
                invoice_id=invoice_id, recorded_by_id=admin.pk, reference="legacy-receipt",
                amount=Decimal("75.00"), method="CASH", received_at=timezone.now(),
            )
        finally:
            MigrationExecutor(connection).migrate(current)
        migrated = Payment.objects.get(pk=old.pk)
        self.assertEqual((migrated.verification_status, migrated.amount, migrated.reference, migrated.recorded_by_id),
                         (Payment.Verification.VERIFIED, Decimal("75.00"), "legacy-receipt", admin.pk))
        self.assertEqual(invoice_paid(Invoice.objects.get(pk=invoice_id)), Decimal("75.00"))
