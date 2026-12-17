import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { MembershipsApi } from '../../data-access/api/memberships-api';
import { PaymentsApi, type PaymentsQuery } from '../../data-access/api/payments-api';
import type { PaymentReceipt } from '../../data-access/models/finance';
import { Dialog } from '../../shared/ui/dialog';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { memberList } from './live-member-data';

@Component({
  selector: 'scx-live-member-finance',
  imports: [DatePipe, TitleCasePipe, Dialog, LiveCataloguePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-member-finance.html',
  styleUrl: './live-member.scss',
})
export class LiveMemberFinance {
  readonly membership = input(false);
  private readonly memberships = inject(MembershipsApi);
  private readonly payments = inject(PaymentsApi);
  protected readonly terms = memberList(query => this.memberships.listOwnTerms(query), {}, false);
  protected readonly invoices = memberList(query => this.payments.listOwnInvoices(query), {}, false);
  protected readonly receipts = memberList<PaymentReceipt, Omit<PaymentsQuery, 'cursor'>>(
    query => this.payments.listOwnReceipts(query), {}, false,
  );
  protected readonly pass = rxResource({
    params: () => this.membership() || undefined, stream: () => this.memberships.getOwnPass(),
  });
  protected readonly plans = rxResource({
    params: () => this.membership() || undefined, stream: () => this.memberships.listPublicPlans(),
  });
  protected readonly invoiceId = signal<string | undefined>(undefined);
  protected readonly invoice = rxResource({
    params: this.invoiceId, stream: ({ params }) => this.payments.getOwnInvoice(params),
  });

  constructor() {
    effect(() => {
      const membership = this.membership();
      untracked(() => {
        if (membership) this.terms.load();
        else { this.invoices.load(); this.receipts.load(); }
      });
    });
  }

  protected filterPayments(value: string) {
    this.receipts.setCriteria({ verificationStatus: (value || undefined) as PaymentReceipt['verificationStatus'] });
  }
}
