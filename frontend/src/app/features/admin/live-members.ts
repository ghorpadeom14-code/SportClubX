import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { normalizeApiError } from '../../data-access/api/api-error';
import { MembersApi, type ManagedMember, type ManagedMemberChanges, type MembersQuery } from '../../data-access/api/members-api';
import { createCursorCatalogue } from '../../data-access/state/cursor-catalogue';
import { DataTable, type TableColumn } from '../../shared/ui/data-table';
import { Dialog } from '../../shared/ui/dialog';
import { FormField } from '../../shared/ui/form-field';
import { ToastService } from '../../shared/ui/toast';
import { profileFields } from '../member/member-profile-page';
import { projectCatalogue } from '../public/live-catalogue-data';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { AdminAccess } from './admin-access';

@Component({
  selector: 'scx-live-members',
  imports: [DataTable, Dialog, FormField, LiveCataloguePanel, DatePipe, TitleCasePipe, AdminAccess],
  templateUrl: './live-members.html',
  styleUrl: './admin-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LiveMembers {
  private readonly api = inject(MembersApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  protected readonly fields = profileFields;
  protected readonly list = createCursorCatalogue<ManagedMember, Omit<MembersQuery, 'cursor'>>(
    query => this.api.listForAdmin({ ...query, limit: 6 }), {},
  );
  protected readonly listing = projectCatalogue(this.list, row => row);
  protected readonly selected = signal<string | undefined>(undefined);
  protected readonly detail = rxResource({ params: this.selected, stream: ({ params }) => this.api.getForAdmin(params) });
  protected readonly editing = signal(false);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly canClose = () => !this.busy();
  protected readonly rowId = (row: ManagedMember) => row.id;
  protected readonly columns: readonly TableColumn<ManagedMember>[] = [
    { id: 'name', label: 'Name', value: row => row.displayName },
    { id: 'id', label: 'Member ID', value: row => row.memberNo },
    { id: 'email', label: 'Email', value: row => row.email },
    { id: 'membership', label: 'Membership', value: row => row.latestMembership?.effectiveStatus ?? 'None' },
    { id: 'account', label: 'Account', value: row => row.isActive ? 'Active' : 'Disabled' },
  ];

  constructor() { this.list.load(); }

  protected filter(q: string, status: string, membership: string): void {
    this.list.setCriteria({ q: q.trim() || undefined, status: (status || undefined) as MembersQuery['status'],
      membership: membership || undefined });
  }

  protected open(row: ManagedMember, modal: Dialog): void {
    this.editing.set(false);
    this.error.set('');
    this.selected.set(row.id);
    modal.open();
  }

  protected close(): void {
    this.selected.set(undefined);
    this.editing.set(false);
  }

  protected save(form: HTMLFormElement, row: ManagedMember): void {
    if (this.busy() || !form.reportValidity()) return;
    this.error.set('');
    const data = new FormData(form);
    const isActive = data.get('accountActive') === 'true';
    if (row.isActive && !isActive && !data.has('confirmDisable')) {
      this.error.set('Confirm that you want to disable this member’s sign-in.');
      return;
    }
    const draft: ManagedMemberChanges = {
      ...Object.fromEntries(this.fields.flatMap(({ key }) => {
        const value = String(data.get(key) ?? '').trim();
        return value === (row[key] ?? '') ? [] : [[key, key === 'dateOfBirth' ? value || null : value]];
      })),
      ...(isActive === row.isActive ? {} : { isActive }),
    };
    if (!Object.keys(draft).length) { this.editing.set(false); return; }
    this.busy.set(true);
    this.api.updateForAdmin(row.id, draft).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: saved => {
        this.detail.set(saved);
        this.editing.set(false);
        this.list.refresh();
        this.toast.show('Member changes saved.', 'success');
      },
      error: cause => {
        const failure = normalizeApiError(cause);
        this.error.set(Object.values(failure.details.fields ?? {}).flat().join(' ') || failure.message);
      },
    });
  }
}
