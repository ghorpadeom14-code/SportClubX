import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { RouterLink } from '@angular/router';
import { MembershipsApi } from '../../data-access/api/memberships-api';
import { PaymentsApi, type PaymentsQuery } from '../../data-access/api/payments-api';
import { ApiError } from '../../data-access/api/api-error';
import type { PaymentReceipt, PlanVersion } from '../../data-access/models/finance';
import { Dialog } from '../../shared/ui/dialog';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { collectPages } from '../public/directory-data';
import { memberAction, memberList, retryMemberRead } from './live-member-data';

@Component({
  selector: 'scx-live-member-finance',
  imports: [DatePipe, TitleCasePipe, Dialog, LiveCataloguePanel, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-member-finance.html',
  styleUrl: './live-member.scss',
})
export class LiveMemberFinance {
  readonly membership = input(false);
  readonly activated = output<void>();
  private readonly memberships = inject(MembershipsApi);
  private readonly payments = inject(PaymentsApi);
  protected readonly terms = memberList(query => this.memberships.listOwnTerms(query), {}, false);
  protected readonly invoices = memberList(query => this.payments.listOwnInvoices(query), {}, false);
  protected readonly receipts = memberList<PaymentReceipt, Omit<PaymentsQuery, 'cursor'>>(
    query => this.payments.listOwnReceipts(query), {}, false,
  );
  protected readonly pass = rxResource({
    params: () => this.membership() || undefined, stream: () => retryMemberRead(this.memberships.getOwnPass()),
  });
  protected readonly plans = rxResource({
    params: () => this.membership() || undefined, stream: () => collectPages(cursor => retryMemberRead(this.memberships.listPublicPlans({ cursor }))),
  });
  protected readonly chosenPlan = signal<PlanVersion | null>(null);
  protected readonly activation = memberAction();
  protected readonly canActivate = computed(() => this.pass.hasValue() &&
    ['NONE', 'CANCELED', 'EXPIRED'].includes(this.pass.value().effectiveStatus));
  private attempt?: { planId: string; key: string };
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

  protected selectPlan(plan: PlanVersion, dialog: Dialog): void {
    this.activation.error.set('');
    this.chosenPlan.set(plan);
    dialog.open();
  }

  protected activatePlan(dialog: Dialog): void {
    const plan = this.chosenPlan();
    if (!plan || !this.canActivate() || this.activation.busy()) return;
    if (this.attempt?.planId !== plan.id) this.attempt = { planId: plan.id, key: crypto.randomUUID() };
    const request = this.memberships.activate(plan.id, this.attempt.key).pipe(map(term => {
      if (term.effectiveStatus !== 'ACTIVE') {
        this.attempt = undefined;
        throw new ApiError('conflict', {}, 'This activation has ended. Check your membership pass before trying again.');
      }
      return term;
    }));
    this.activation.run(request, 'Complimentary membership activated.', () => {
      this.attempt = undefined;
      dialog.close();
      this.chosenPlan.set(null);
      this.pass.reload();
      this.terms.refresh();
      this.activated.emit();
    }, failure => {
      if (failure.kind === 'conflict') this.pass.reload();
    });
  }

  protected filterPayments(value: string) {
    this.receipts.setCriteria({ verificationStatus: (value || undefined) as PaymentReceipt['verificationStatus'] });
  }
}
