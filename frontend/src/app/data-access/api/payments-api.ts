import { Injectable, inject } from '@angular/core';
import type { TimeFilters } from '../contracts/list-queries';
import type { CursorQuery } from '../contracts/pagination';
import type { CollectionState, Invoice, InvoiceAging, InvoiceLifecycle, InvoiceSummary, PaymentReceipt } from '../models/finance';
import type { EntityId } from '../models/primitives';
import { ApiClient } from './api-client';

export type InvoicesQuery = CursorQuery & TimeFilters & {
  readonly state?: InvoiceLifecycle | CollectionState;
  readonly aging?: InvoiceAging;
  readonly sort?: 'issuedAt' | '-issuedAt' | 'dueAt';
};

export type StaffInvoicesQuery = InvoicesQuery & {
  readonly q?: string;
  readonly memberId?: EntityId;
};

export type PaymentsQuery = CursorQuery & TimeFilters & {
  readonly invoiceId?: EntityId;
  readonly sort?: 'receivedAt' | '-receivedAt' | '-amount';
  readonly verificationStatus?: PaymentReceipt['verificationStatus'];
};

@Injectable({ providedIn: 'root' })
export class PaymentsApi {
  private readonly api = inject(ApiClient);

  listOwnInvoices(query?: InvoicesQuery) {
    return this.api.getPage<InvoiceSummary>(['member', 'invoices'], query);
  }

  getOwnInvoice(invoiceId: EntityId) {
    return this.api.get<Invoice>(['member', 'invoices', invoiceId]);
  }

  listOwnReceipts(query?: PaymentsQuery) {
    return this.api.getPage<PaymentReceipt>(['member', 'payments'], query);
  }

  listInvoicesForAdmin(query?: StaffInvoicesQuery) {
    return this.api.getPage<InvoiceSummary>(['admin', 'invoices'], query);
  }

  getForAdmin(invoiceId: EntityId) {
    return this.api.get<Invoice>(['admin', 'invoices', invoiceId]);
  }
}
