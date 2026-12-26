import type { EntityId, MoneyAmount, Timestamp } from './primitives';

export type PlanCode = 'SILVER' | 'GOLD' | 'PLATINUM';

export interface PlanVersion {
  readonly id: EntityId;
  readonly planCode: PlanCode;
  readonly planName: string;
  readonly version: number;
  readonly price: MoneyAmount;
  readonly currency: string;
  readonly termMonths: number;
  readonly activeBookingLimit: number;
  readonly weeklyBookingLimit: number;
  readonly advanceBookingDays: number;
  readonly benefits: { readonly includedBenefits?: readonly string[] };
}

export type MembershipStatus = 'PENDING' | 'SCHEDULED' | 'ACTIVE' | 'EXPIRED' | 'CANCELED' | 'SUSPENDED';

export type MembershipKind = 'INVOICED' | 'COMPLIMENTARY';

export interface Membership {
  readonly id: EntityId;
  readonly memberId: EntityId;
  readonly planVersionId: EntityId;
  readonly planCode: PlanCode;
  readonly activationKind?: MembershipKind;
  readonly priorTermId?: EntityId | null;
  readonly startsAt?: Timestamp | null;
  readonly endsAt?: Timestamp | null;
  readonly requestedAt: Timestamp;
  readonly effectiveStatus: MembershipStatus;
  readonly activatedAt?: Timestamp | null;
}

export interface MemberPass {
  readonly memberNo: string;
  readonly displayName: string;
  readonly planCode?: PlanCode | null;
  readonly effectiveStatus: MembershipStatus | 'NONE';
  readonly activationKind?: MembershipKind | null;
  readonly validThrough?: Timestamp | null;
  readonly evaluatedAt: Timestamp;
}

export type InvoiceLifecycle = 'DRAFT' | 'ISSUED' | 'VOID';
export type CollectionState = 'UNPAID' | 'PARTIAL' | 'SETTLED';
export type InvoiceAging = 'CURRENT' | 'OVERDUE';

export interface InvoiceBalance {
  readonly currency: string;
  readonly chargeTotal: MoneyAmount;
  readonly approvedAdjustments: MoneyAmount;
  readonly netApplied: MoneyAmount | null;
  readonly outstanding: MoneyAmount | null;
}

export interface InvoiceSummary extends InvoiceBalance {
  readonly id: EntityId;
  readonly membershipId?: EntityId | null;
  readonly memberId: EntityId;
  readonly invoiceNo?: string | null;
  readonly lifecycle: InvoiceLifecycle;
  readonly collectionState?: CollectionState | null;
  readonly aging?: InvoiceAging | null;
  readonly issuedAt?: Timestamp | null;
  readonly dueAt?: Timestamp | null;
}

export interface Invoice extends InvoiceSummary {
  readonly lines: readonly InvoiceCharge[];
  readonly adjustments: readonly InvoiceAdjustment[];
  readonly receipts: readonly PaymentReceipt[];
}

export interface InvoiceCharge {
  readonly label: string;
  readonly amount: MoneyAmount;
  readonly position: number;
}

export interface InvoiceAdjustment {
  readonly id: EntityId;
  readonly invoiceId: EntityId;
  readonly kind: 'DISCOUNT' | 'CREDIT' | 'DEBIT';
  readonly amount: MoneyAmount;
  readonly state: 'REQUESTED' | 'APPROVED' | 'REJECTED';
  readonly decidedAt?: Timestamp | null;
}

export type PaymentSource = 'MANUAL' | 'GATEWAY';
export type PaymentMethod = 'CASH' | 'TRANSFER' | 'TERMINAL';

export interface PaymentReceipt {
  readonly id: EntityId;
  readonly invoiceId: EntityId;
  readonly receiptNo: string | null;
  readonly verificationStatus?: 'PENDING' | 'VERIFIED' | 'REJECTED';
  readonly amount: MoneyAmount;
  readonly currency: string;
  readonly source: PaymentSource;
  readonly method: PaymentMethod;
  readonly receivedAt: Timestamp;
  readonly reconciledAt?: Timestamp | null;
  readonly reversalState: 'NONE' | 'PARTIAL' | 'FULL';
  readonly reversals: readonly PaymentReversal[];
}

export interface PaymentReversal {
  readonly id: EntityId;
  readonly paymentId: EntityId;
  readonly kind: 'REFUND' | 'CORRECTION';
  readonly amount: MoneyAmount;
  readonly state: 'REQUESTED' | 'APPROVED' | 'REJECTED' | 'CANCELED' | 'POSTED';
  readonly postedAt?: Timestamp | null;
}
