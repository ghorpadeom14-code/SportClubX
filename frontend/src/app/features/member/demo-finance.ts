import { DatePipe, DOCUMENT } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DataTable, type TableColumn, type TableFilter } from '../../shared/ui/data-table';
import { Dialog } from '../../shared/ui/dialog';
import { ToastService } from '../../shared/ui/toast';
import { DemoConfirm } from './demo-confirm';
import { money } from './demo-dashboard';
import { demoPlans, type DemoPayment } from './member-demo-data';
import { MemberDemoStore } from './member-demo-store';

@Component({
  selector: 'scx-demo-finance',
  imports: [DatePipe, DataTable, Dialog, DemoConfirm, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './member-demo.scss',
  template: `
    <scx-demo-confirm #confirm />
    @if (section() === 'membership') {
      <section class="member-section" aria-labelledby="member-plan-heading">
        <h2 id="member-plan-heading">Current membership</h2>
        <article class="panel member-card">
          <span class="status-badge" [class.status-badge--success]="store.isActive()">{{ store.isActive() ? 'Active' : 'Expired' }}</span>
          <h3>{{ store.activePlan().name }}</h3>
          <dl>
            <div><dt>Started</dt><dd>{{ store.membership().startsAt | date:'longDate' }}</dd></div>
            <div><dt>Expiry</dt><dd>{{ store.membership().expiresAt | date:'longDate' }}</dd></div>
            <div><dt>Benefits</dt><dd>{{ store.activePlan().benefits.join(' · ') }}</dd></div>
          </dl>
          @if (!store.isActive()) { <p role="status">Renew your sample membership to make new demo bookings.</p> }
        </article>
        <h3>Compare sample plans</h3>
        <p class="muted section-copy">Renewal and upgrades create sample receipts only. Amounts below are fictional.</p>
        <div class="member-grid">
          @for (plan of plans; track plan.id) {
            <article class="panel member-card">
              <h3>{{ plan.name }}</h3>
              <strong>{{ formatMoney(plan.amount) }} / 30 days</strong>
              <ul>@for (benefit of plan.benefits; track benefit) { <li>{{ benefit }}</li> }</ul>
              @if (!store.isActive() || plan.amount >= store.activePlan().amount) {
                <button class="button button--outline button--small" type="button" (click)="changePlan(confirm, plan.id)">
                  {{ plan.id === store.activePlan().id ? 'Demo renewal' : store.isActive() ? 'Demo upgrade' : 'Choose demo plan' }}
                </button>
              } @else { <p class="muted">Available after your current plan expires.</p> }
            </article>
          }
        </div>
        <details class="panel member-card">
          <summary>Plan comparison table</summary>
          <scx-data-table label="Sample plan comparison" [records]="plans" [columns]="planColumns" [rowId]="planId" [searchable]="false" />
        </details>
        <details class="panel member-card">
          <summary>Membership history</summary>
          <ul>@for (term of store.data().memberships; track $index) {
            <li>{{ planName(term.plan) }} · {{ term.startsAt | date:'mediumDate' }} to {{ term.expiresAt | date:'mediumDate' }}</li>
          }</ul>
        </details>
        <a class="text-link" routerLink="/memberships">View public membership options</a>
      </section>
    } @else {
      <section class="member-section" aria-labelledby="demo-payments-title">
        <h2 id="demo-payments-title">Payment history</h2>
        <div class="member-grid">
          <article class="panel member-card"><h3>Sample total paid</h3><strong>{{ formatMoney(store.paidTotal()) }}</strong></article>
          <article class="panel member-card"><h3>Transactions</h3><strong>{{ store.data().payments.length }}</strong><p class="muted">Demonstration records</p></article>
        </div>
        <scx-data-table label="Sample transaction history" [records]="store.data().payments" [columns]="columns" [filters]="filters"
          [rowId]="paymentId" actionLabel="View receipt" (rowAction)="selected.set($event); receipt.open()" />
      </section>
    }
    <scx-dialog #receipt title="Demo receipt" description="Sample record for demonstration purposes.">
      @if (selected(); as payment) {
        <dl class="demo-receipt">
          <div><dt>Reference</dt><dd>{{ payment.id }}</dd></div>
          <div><dt>Transaction</dt><dd>{{ payment.label }}</dd></div>
          <div><dt>Date</dt><dd>{{ payment.at | date:'medium' }}</dd></div>
          <div><dt>Status</dt><dd>{{ payment.status }}</dd></div>
          <div><dt>Sample amount</dt><dd>{{ formatMoney(payment.amount) }}</dd></div>
        </dl>
        @if (payment.status === 'Paid') { <button class="button button--outline" type="button" (click)="print(payment)">Print demo receipt</button> }
      }
    </scx-dialog>
  `,
})
export class DemoFinance {
  readonly section = input.required<string>();
  protected readonly store = inject(MemberDemoStore);
  private readonly doc = inject(DOCUMENT);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  protected readonly plans = demoPlans;
  protected readonly formatMoney = money;
  protected readonly selected = signal<DemoPayment | null>(null);
  protected readonly paymentId = (payment: DemoPayment) => payment.id;
  protected readonly planId = (plan: typeof demoPlans[number]) => plan.id;
  protected readonly planColumns: readonly TableColumn<typeof demoPlans[number]>[] = [
    { id: 'plan', label: 'Plan', value: plan => plan.name },
    { id: 'amount', label: 'Sample amount', value: plan => money(plan.amount) },
    { id: 'benefits', label: 'Benefits', value: plan => plan.benefits.join(' · ') },
  ];
  private printFrame?: HTMLIFrameElement;
  protected readonly columns: readonly TableColumn<DemoPayment>[] = [
    { id: 'reference', label: 'Reference', value: payment => payment.id },
    { id: 'item', label: 'Transaction', value: payment => payment.label },
    { id: 'date', label: 'Date', value: payment => new Date(payment.at).toLocaleDateString() },
    { id: 'status', label: 'Status', value: payment => payment.status, badge: payment => payment.status === 'Paid' ? 'success' : 'danger' },
    { id: 'amount', label: 'Amount', value: payment => money(payment.amount), align: 'end' },
  ];
  protected readonly filters: readonly TableFilter<DemoPayment>[] = [
    { id: 'paid', label: 'Paid', matches: payment => payment.status === 'Paid' },
    { id: 'declined', label: 'Declined', matches: payment => payment.status === 'Declined' },
  ];

  constructor() { this.destroy.onDestroy(() => this.printFrame?.remove()); }

  protected planName(id: string): string { return this.plans.find(plan => plan.id === id)?.name ?? 'Sample plan'; }

  protected changePlan(confirm: DemoConfirm, id: string): void {
    confirm.open('Simulate ' + this.planName(id), () => this.store.changePlan(id));
  }

  protected print(payment: DemoPayment): void {
    this.printFrame?.remove();
    const frame = this.doc.createElement('iframe');
    frame.title = 'Printable demo receipt';
    frame.style.cssText = 'position:fixed; width:0; height:0; border:0;';
    this.doc.body.append(frame);
    const document = frame.contentDocument;
    const view = frame.contentWindow;
    if (!document || !view || !document.body) {
      frame.remove();
      this.toast.show('Printing is unavailable in this browser.', 'warning');
      return;
    }
    this.printFrame = frame;
    document.title = 'SportClubX demo receipt';
    const heading = document.createElement('h1');
    heading.textContent = 'SportClubX · Demo receipt';
    document.body.append(heading);
    for (const text of [payment.id, payment.label, new Date(payment.at).toLocaleString(),
      money(payment.amount), 'Sample transaction for demonstration only.']) {
      const line = document.createElement('p');
      line.textContent = text;
      document.body.append(line);
    }
    view.addEventListener('afterprint', () => frame.remove(), { once: true });
    try {
      view.print();
    } catch {
      frame.remove();
      this.toast.show('Printing is unavailable in this browser.', 'warning');
    }
  }
}
