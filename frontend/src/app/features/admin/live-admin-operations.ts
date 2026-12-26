import { ChangeDetectionStrategy, Component, computed, inject, input, output, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map, switchMap } from 'rxjs';
import { AccountsApi } from '../../data-access/api/accounts-api';
import { ApiClient } from '../../data-access/api/api-client';
import { CatalogueAdminApi } from '../../data-access/api/catalogue-admin-api';
import { PaymentsApi } from '../../data-access/api/payments-api';
import { DataTable, type TableColumn } from '../../shared/ui/data-table';
import { Dialog } from '../../shared/ui/dialog';
import { FormField } from '../../shared/ui/form-field';
import { memberAction, memberList } from '../member/live-member-data';
import { collectPages } from '../public/directory-data';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { addCommands, columns, operationPath, operationTabs, rowCommands, type OperationCommand,
  type OperationField, type OperationRow, type OperationSection, type OperationTab } from './operations-config';

const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const clubTimeZone = 'Asia/Kolkata';
const clubTimeOffset = '+05:30';
interface OperatingHours {
  readonly timezone: string;
  readonly weeklyHours: readonly { weekday: number; opensAt: string; closesAt: string }[] | null;
}

@Component({
  selector: 'scx-live-operation-table',
  imports: [DataTable, Dialog, FormField, LiveCataloguePanel],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-operation-table.html',
  styleUrl: './admin-demo.scss',
})
export class LiveOperationTable {
  readonly view = input.required<OperationTab>();
  readonly scope = input('');
  readonly roster = output<OperationRow>();
  private readonly api = inject(ApiClient);
  private readonly accounts = inject(AccountsApi);
  private readonly payments = inject(PaymentsApi);
  protected readonly action = memberAction();
  protected readonly selected = signal<OperationRow | null>(null);
  protected readonly command = signal<OperationCommand | null>(null);
  protected readonly usesDates = computed(() => this.command()?.fields?.some(field => field.kind === 'datetime-local'));
  protected readonly path = computed(() => ['admin', ...operationPath(this.view(), this.scope())]);
  protected readonly tableColumns = computed<readonly TableColumn<OperationRow>[]>(() =>
    columns[this.view()].map(([id, label]) => ({ id, label, value: row => this.format(row[id], id) })),
  );
  protected readonly additions = computed(() => addCommands(this.view(), this.scope()));
  protected readonly commands = computed(() => {
    const row = this.selected();
    return row ? rowCommands(this.view(), this.scope(), row) : [];
  });
  protected readonly list = memberList<OperationRow>(query => this.api.getPage<OperationRow>(this.path(),
    this.view() === 'slots' ? { ...query, facilityId: this.scope() } : query), {}, false);
  protected readonly hours = rxResource({
    params: () => this.view() === 'hours' ? this.path() : undefined,
    stream: ({ params }) => this.api.get<OperatingHours>(params),
  });
  protected readonly invoice = rxResource({
    params: () => this.view() === 'invoices' ? this.selected()?.id : undefined,
    stream: ({ params }) => this.payments.getForAdmin(params),
  });
  protected readonly rowId = (row: OperationRow) => row.id;
  protected readonly canClose = () => !this.action.busy();
  private retry: { fingerprint: string; key: string } | undefined;

  ngOnInit(): void { if (this.view() !== 'hours') this.list.load(); }

  protected format(value: unknown, key: string): string | number {
    if ((key === 'memberName' || key === 'facilityName') && (typeof value !== 'string' || !value.trim())) {
      return 'Name unavailable';
    }
    if (value === null || value === undefined || value === '') return '—';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (key === 'attendance' && typeof value === 'object' && 'status' in value) return String(value.status);
    if (typeof value === 'string' && /At$/.test(key)) {
      const date = new Date(value);
      if (Number.isFinite(date.getTime())) return date.toLocaleString('en-IN', { timeZone: clubTimeZone });
    }
    return typeof value === 'number' ? value : String(value);
  }

  protected inspect(row: OperationRow, dialog: Dialog): void {
    this.selected.set(row);
    this.command.set(null);
    this.action.error.set('');
    dialog.open();
  }

  protected choose(command: OperationCommand, dialog: Dialog, add = false): void {
    if (add) this.selected.set(null);
    this.command.set(command);
    this.action.error.set('');
    dialog.open();
  }

  protected close(): void {
    this.selected.set(null);
    this.command.set(null);
    this.retry = undefined;
  }

  protected initial(field: OperationField): string {
    let value = this.command()?.useRowValues ? this.selected()?.[field.key] : undefined;
    if (field.kind === 'lines' && typeof value === 'object' && value && 'includedBenefits' in value) {
      value = Array.isArray(value.includedBenefits) ? value.includedBenefits.join('\n') : '';
    }
    if (field.kind === 'datetime-local' && typeof value === 'string') {
      const date = new Date(value);
      if (Number.isFinite(date.getTime())) {
        const parts = new Intl.DateTimeFormat('en-CA', {
          timeZone: clubTimeZone, year: 'numeric', month: '2-digit', day: '2-digit',
          hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
        }).formatToParts(date);
        const part = (type: Intl.DateTimeFormatPartTypes) => parts.find(item => item.type === type)!.value;
        const time = `${part('hour')}:${part('minute')}`;
        const seconds = part('second');
        return `${part('year')}-${part('month')}-${part('day')}T${time}${seconds === '00' ? '' : `:${seconds}`}`;
      }
    }
    return String(value ?? field.initial ?? (field.kind === 'select' ? field.choices?.[0] : '') ?? '');
  }

  protected submit(form: HTMLFormElement, dialog: Dialog): void {
    const command = this.command();
    if (!command || this.action.busy() || !form.reportValidity()) return;
    const data = new FormData(form);
    const body: Record<string, unknown> = { ...command.fixed };
    for (const field of command.fields ?? []) {
      const value = String(data.get(field.key) ?? '').trim();
      if (command.method === 'PATCH' && command.useRowValues &&
          (field.kind === 'checkbox' ? String(data.has(field.key)) : value) === this.initial(field).trim()) continue;
      if (field.kind === 'checkbox') body[field.key] = data.has(field.key);
      else if (field.kind === 'lines') body[field.key] = { includedBenefits: value.split('\n').map(line => line.trim()).filter(Boolean) };
      else if (!value && field.optional) {
        if (field.sendNull) body[field.key] = null;
      } else if (!value) {
        this.action.error.set(field.label + ' is required.');
        return;
      } else if (field.kind === 'datetime-local') {
        const date = new Date(value + clubTimeOffset);
        if (!Number.isFinite(date.getTime())) { this.action.error.set('Enter a valid date and time.'); return; }
        body[field.key] = date.toISOString();
      } else if (field.key === 'memberId' && /^M[0-9]+$/i.test(value)) body[field.key] = value.slice(1);
      else body[field.key] = field.kind === 'number' ? Number(value) : value;
    }
    if (command.method === 'PATCH' && !Object.keys(body).length) { dialog.close(); return; }
    const path = ['admin', ...command.path];
    const key = command.idempotent ? this.requestKey(path, body) : undefined;
    const request = this.accounts.bootstrapCsrf().pipe(switchMap(() => {
      switch (command.method) {
        case 'PATCH': return this.api.patch(path, body);
        case 'PUT': return this.api.put(path, body);
        case 'DELETE': return this.api.delete(path);
        case 'POST': return this.api.post(path, body, key ? { 'Idempotency-Key': key } : undefined);
      }
    }));
    this.action.run(request, 'Changes saved.', () => {
      this.retry = undefined;
      this.action.busy.set(false);
      dialog.close();
      this.list.refresh();
    });
  }

  private requestKey(path: readonly string[], body: Record<string, unknown>): string {
    const fingerprint = JSON.stringify([path, body]);
    if (this.retry?.fingerprint !== fingerprint) this.retry = { fingerprint, key: crypto.randomUUID() };
    return this.retry.key;
  }

  protected hoursText(hours: OperatingHours): string {
    return hours.weeklyHours?.map(rule => `${days[rule.weekday]} ${rule.opensAt}–${rule.closesAt}`).join('\n') ?? '';
  }

  protected saveHours(text: string | null): void {
    const weeklyHours: NonNullable<OperatingHours['weeklyHours']>[number][] | null = text === null ? null : [];
    for (const line of text?.split('\n').map(line => line.trim()).filter(Boolean) ?? []) {
      const match = /^(Mon|Tue|Wed|Thu|Fri|Sat|Sun)\s+(\d{2}:\d{2})\s*[-–]\s*(\d{2}:\d{2})$/.exec(line);
      if (!match) { this.action.error.set('Enter one window per line, such as Mon 08:00–18:00.'); return; }
      weeklyHours?.push({ weekday: days.indexOf(match[1]), opensAt: match[2], closesAt: match[3] });
    }
    const request = this.accounts.bootstrapCsrf().pipe(switchMap(() => this.api.put(this.path(), { weeklyHours })));
    this.action.run(request, 'Operating hours saved.', () => this.hours.reload());
  }
}

@Component({
  selector: 'scx-live-admin-operations',
  imports: [LiveOperationTable],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './admin-demo.scss',
  template: `
    <section class="admin-section" aria-label="Club operations">
      <nav class="admin-actions" aria-label="Operations views">
        @for (item of tabs(); track item.id) {
          <button type="button" class="button button--outline button--small" [attr.aria-pressed]="active() === item.id"
            [disabled]="item.id === 'registrations' && !event()" (click)="tab.set(item.id)">{{ item.label }}</button>
        }
      </nav>
      @if (section() === 'schedule') {
        <label>Facility
          <select #facility class="control" (change)="scope.set(facility.value)">
            <option value="">Choose a facility</option>
            @if (facilities.hasValue()) {
              @for (row of facilities.value(); track row.id) { <option [value]="row.id">{{ row.name }} (#{{ row.id }})</option> }
            }
          </select>
        </label>
        @if (facilities.isLoading()) { <p role="status">Loading facilities…</p> }
        @if (facilities.error()) {
          <p role="alert">Facilities could not be loaded.</p>
          <button class="button button--outline" type="button" (click)="facilities.reload()">Retry facilities</button>
        }
        @if (facilities.hasValue() && !facilities.value().length) { <p>No facilities are available to schedule.</p> }
      }
      @if (active() === 'registrations') { <h2>{{ event()?.['title'] }}</h2> }
      @for (entry of panel(); track entry.view + '/' + entry.scope) {
        <scx-live-operation-table [view]="entry.view" [scope]="entry.scope" (roster)="openRoster($event)" />
      }
    </section>
  `,
})
export class LiveAdminOperations {
  readonly section = input.required<OperationSection>();
  private readonly catalogue = inject(CatalogueAdminApi);
  protected readonly tab = signal<OperationTab | null>(null);
  protected readonly scope = signal('');
  protected readonly event = signal<OperationRow | null>(null);
  protected readonly tabs = computed(() => operationTabs[this.section()]);
  protected readonly active = computed(() => this.tab() ?? this.tabs()[0].id);
  protected readonly panel = computed(() => {
    const view = this.active();
    if (this.section() === 'schedule' && !this.scope()) return [];
    return [{ view, scope: view === 'registrations' ? this.event()?.id ?? '' : this.scope() }];
  });
  protected readonly facilities = rxResource({
    params: () => this.section() === 'schedule' || undefined,
    stream: () => collectPages(cursor => this.catalogue.list('facilities', { cursor, limit: 100 })).pipe(
      map(rows => rows.filter(row => 'kind' in row))),
  });

  protected openRoster(event: OperationRow): void { this.event.set(event); this.tab.set('registrations'); }
}
