# Membership, billing and finance

Each membership period keeps its governing plan version. An invoice keeps its original charges. Corrections and reversals are separately attributable rows. See [Business rules](../BUSINESS_RULES.md) for locking and state derivations.

## Entity catalogue

Each entity uses the [database conventions](../DATABASE.md). Fields are required unless marked optional. The primary key is id (BIGINT) except where explicitly stated.

| Entity and purpose | Fields and relationships | Constraints, indexes and validation | Access and retention |
| --- | --- | --- | --- |
| **membership_plans** · Stable tier identity | code:enum(SILVER, GOLD, PLATINUM), name:v80, status:enum(ACTIVE, RETIRED) | UQ(code), seed the three approved names in a later migration. Retired plan can retain historical versions and terms. | Public when saleable. Plan configuration capability writes. R-Catalogue. |
| **membership_plan_versions** · Immutable published commercial terms | plan_id:ref(membership_plans), version:uint, status:enum(DRAFT, PUBLISHED, RETIRED), visible_from:ts?, price:money, currency:char3, term_months:uint, active_booking_limit:uint, weekly_booking_limit:uint, advance_booking_days:uint, benefits:json | UQ(plan_id,version), IX(plan_id,status,visible_from,id). Nonnegative price, positive limits/duration, validated benefits keys and configured currency. Plan lock serializes publishing a single saleable version. Retire terms in use through a recorded version transition. | Public projection exposes prices and benefits. Plan configuration capability writes. R-Catalogue. |
| **memberships** · One member term or pending term request | member_id:ref(members), plan_version_id:ref(membership_plan_versions), prior_term_id:ref(memberships)?, status:enum(PENDING, SCHEDULED, ACTIVE, EXPIRED, CANCELED), starts_at:ts?, ends_at:ts?, requested_at:ts, activated_at:ts?, closed_at:ts? | IX(member_id,status,starts_at,id), IX(status,ends_at,id). Term dates are both present or both absent, and required once scheduled. No overlapping effective terms and at most one pending/scheduled successor under member lock. Suspension is derived from membership_suspensions. Canceled successors stay linked for history and are excluded from the live successor limit. | Owner and membership staff. Preserve term and plan snapshot under R-History. |
| **membership_suspensions** · Suspension interval and reason | membership_id:ref(memberships), opened_by_id:ref(users), closed_by_id:ref(users)?, starts_at:ts, ends_at:ts?, reason:v240 | IX(membership_id,starts_at,ends_at). At most one open suspension under member lock, within effective term. State is derived from interval; history is append-only except an authorized close. | Owner sees dates and safe reason summary. R-History. |
| **invoices** · Member receivable and issued reference | member_id:ref(members), membership_id:one(memberships)?, invoice_no:v32?, currency:char3, status:enum(DRAFT, ISSUED, VOID), created_at:ts, issued_at:ts?, due_at:ts?, voided_at:ts? | UQ(invoice_no) when issued, UQ(membership_id), IX(member_id,status,issued_at,id), IX(status,due_at,id). Member must match term. Nonempty item set except for an authorized zero-price membership, unique stable reference, due date at or after issue, and explicit void rules. Balance and aging are derived. | Owner and scoped finance. R-Finance. |
| **invoice_lines** · Original positive charge items | invoice_id:ref(invoices), position:uint, label:v160, amount:money | UQ(invoice_id,position), amount > 0, same currency as invoice. Freeze after issue. A zero-price membership uses a zero-total invoice with no line, allowed only for the explicitly authorized zero-price membership case. | Same access as invoice. R-Finance. |
| **invoice_adjustments** · Authorized discounts, credits and debits | invoice_id:ref(invoices), requested_by_id:ref(users), decided_by_id:ref(users)?, kind:enum(DISCOUNT, CREDIT, DEBIT), state:enum(REQUESTED, APPROVED, REJECTED), amount:money, reason:v240, created_at:ts, decided_at:ts? | IX(invoice_id,state,id), IX(state,created_at,id). Amount > 0. Only APPROVED changes the receivable. Simple sign by type, no edits after approval, different requester and approver. Balance restrictions enforced under invoice lock. | Member sees approved entries only. Restricted financial approval. R-Finance. |
| **payments** · Manual receipts and future provider-confirmed receipts | invoice_id:ref(invoices), recorded_by_id:ref(users)?, reconciled_by_id:ref(users)?, replacement_for_id:one(payments)?, amount:money, source:enum(MANUAL, GATEWAY), method:enum(CASH, TRANSFER, TERMINAL), receipt_no:v32, source_reference:v120?, reconciliation_ref:v120?, provider:v40?, provider_payment_ref:v128?, received_at:ts, recorded_at:ts, reconciled_at:ts? | UQ(receipt_no), UQ(source,method,source_reference) for original manual receipts, UQ(provider,provider_payment_ref) for verified provider receipts. IX(invoice_id,id), IX(received_at,id), IX(reconciled_at,id). Require amount > 0 and ≤ outstanding on posting. MANUAL requires a recorder and either a source reference or a replacement link. Replacement requires a fully corrected manual receipt and approval across the related invoices. GATEWAY is reserved for verified later integration. All rows are recorded receipts. Derive reconciliation and reversal state separately. | Member sees own sanitized receipt. Cashier writes manual records only, finance reconciles. R-Finance. |
| **payment_reversals** · Authorized refund or bookkeeping correction | payment_id:ref(payments), requested_by_id:ref(users), approved_by_id:ref(users)?, posted_by_id:ref(users)?, kind:enum(REFUND, CORRECTION), state:enum(REQUESTED, APPROVED, REJECTED, CANCELED, POSTED), amount:money, reason:v240, settlement_ref:v120?, created_at:ts, decided_at:ts?, posted_at:ts? | IX(payment_id,state,id), IX(state,created_at,id), IX(posted_at,id). Amount > 0, refundable remainder checked under invoice lock. POSTED is immutable. Refund requires actual disbursement evidence, correction makes no disbursement. Requester and approver differ. | Member sees posted entries and permitted context. Restricted finance scope. R-Finance. |

## Relationships

```mermaid
erDiagram
    membership_plans ||..o{ membership_plan_versions : plan_id
    members ||..o{ memberships : member_id
    membership_plan_versions ||..o{ memberships : plan_version_id
    memberships |o..o{ memberships : prior_term_id
    memberships ||..o{ membership_suspensions : membership_id
    users ||..o{ membership_suspensions : opened_by_id
    users |o..o{ membership_suspensions : closed_by_id
    members ||..o{ invoices : member_id
    memberships |o..o| invoices : membership_id
    invoices ||..o{ invoice_lines : invoice_id
    invoices ||..o{ invoice_adjustments : invoice_id
    users ||..o{ invoice_adjustments : requested_by_id
    users |o..o{ invoice_adjustments : decided_by_id
    invoices ||..o{ payments : invoice_id
    users |o..o{ payments : recorded_by_id
    users |o..o{ payments : reconciled_by_id
    payments |o..o| payments : replacement_for_id
    payments ||..o{ payment_reversals : payment_id
    users ||..o{ payment_reversals : requested_by_id
    users |o..o{ payment_reversals : approved_by_id
    users |o..o{ payment_reversals : posted_by_id
```
