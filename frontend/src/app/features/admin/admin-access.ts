import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, signal, viewChild } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NgTemplateOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { AdminAccessApi, type AdminAccessChallenge, type AdminAccessRow,
  type AdminLevel, type MutableAdminLevel } from '../../data-access/api/admin-access-api';
import { normalizeApiError } from '../../data-access/api/api-error';
import { MembersApi, type ManagedMember } from '../../data-access/api/members-api';
import { createCursorCatalogue } from '../../data-access/state/cursor-catalogue';
import { DataTable, type TableColumn } from '../../shared/ui/data-table';
import { Dialog } from '../../shared/ui/dialog';
import { StatCard, type DashboardMetric } from '../../shared/ui/stat-card';
import { ToastService } from '../../shared/ui/toast';
import { projectCatalogue } from '../public/live-catalogue-data';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';

interface Target {
  id: string; label: string; current: AdminLevel | 'none'; canPromote: boolean;
  promotionBlocker?: AdminAccessRow['promotionBlocker'];
}
const levels = { primary: 'Primary Admin', manager: 'Admin Manager', admin: 'Club Admin' } as const;

@Component({
  selector: 'scx-admin-access',
  imports: [Dialog, DataTable, StatCard, LiveCataloguePanel, NgTemplateOutlet, RouterLink],
  templateUrl: './admin-access.html',
  styleUrls: ['./admin-demo.scss', './admin-access.scss'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAccess {
  private readonly auth = inject(AuthSession);
  private readonly api = inject(AdminAccessApi);
  private readonly members = inject(MembersApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly editor = viewChild.required<Dialog>('editAccess');
  protected readonly allowed = computed(() => this.auth.user()?.capabilities.includes('admin.manage_access') === true);
  protected readonly canDelegate = computed(() => this.auth.user()?.capabilities.includes('admin.delegate_access') === true);
  protected readonly admins = rxResource({ params: () => this.allowed() ? true : undefined,
    stream: () => this.api.list() });
  private readonly writeSessionExpired = signal(false);
  protected readonly signInRequired = computed(() => this.writeSessionExpired() ||
    normalizeApiError(this.admins.error()).kind === 'unauthorized');
  protected readonly directory = computed(() => this.admins.hasValue() ? this.admins.value() : []);
  protected readonly metrics = computed<readonly DashboardMetric[]>(() => [
    { label: 'Total administrators', icon: 'team', detail: 'Accounts with administrative access',
      reading: { state: 'ready', value: this.directory().length } },
    ...Object.entries(levels).map(([level, label]) => ({
      label, icon: 'shield' as const, detail: level === 'primary' ? 'Protected account' : 'Assigned accounts',
      reading: { state: 'ready' as const, value: this.directory().filter(row => row.level === level).length },
    })),
  ]);
  protected readonly columns: readonly TableColumn<AdminAccessRow>[] = [
    { id: 'name', label: 'Administrator', value: row => row.name || row.email, sortable: true },
    { id: 'email', label: 'Email', value: row => row.email },
    { id: 'role', label: 'Role', value: row => levels[row.level], badge: () => 'neutral' },
    { id: 'status', label: 'Account status', value: row => row.isActive ? 'Active' : 'Disabled',
      badge: row => row.isActive ? 'success' : 'warning' },
  ];
  protected readonly roleFilters = Object.entries(levels).map(([id, label]) => ({
    id, label, matches: (row: AdminAccessRow) => row.level === id,
  }));
  protected readonly rowId = (row: AdminAccessRow) => row.id;
  protected readonly canManage = (row: AdminAccessRow) => this.allowed() && row.canChange && row.level !== 'primary' &&
    row.id !== this.auth.user()?.userId && (row.level !== 'manager' || this.canDelegate());
  protected readonly candidateSearch = signal(false);
  protected readonly candidates = createCursorCatalogue<ManagedMember, { q?: string }>(
    query => this.members.listForAdmin({ ...query, adminAccessEligible: true, limit: 8 }), {},
  );
  protected readonly candidateList = projectCatalogue(this.candidates, row => row);
  protected readonly selected = signal<Target | null>(null);
  protected readonly desired = signal<MutableAdminLevel | null>(null);
  protected readonly step = signal<AdminAccessChallenge | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly canClose = () => !this.busy();
  protected readonly levels = levels;

  protected searchMembers(query: string): void {
    if (!this.allowed()) return;
    this.candidateSearch.set(true);
    this.candidates.setCriteria({ q: query.trim() || undefined });
    this.candidates.load();
  }

  protected grant(member: ManagedMember): void {
    if (!this.allowed() || member.userId === this.auth.user()?.userId || member.roles.includes('admin') ||
      !member.isActive || !member.googleLinked || member.status !== 'ACTIVE') return;
    this.begin({ id: member.userId, label: `${member.displayName} (${member.email})`,
      current: 'none', canPromote: true }, 'admin');
  }

  protected manage(row: AdminAccessRow): void {
    if (!this.canManage(row)) return;
    this.begin({ id: row.id, label: row.name ? `${row.name} (${row.email})` : row.email,
      current: row.level, canPromote: row.canPromote, promotionBlocker: row.promotionBlocker }, null);
  }

  private begin(target: Target, level: MutableAdminLevel | null): void {
    this.selected.set(target);
    this.desired.set(level);
    this.resetProof();
    this.editor().open();
  }

  protected chooseLevel(level: MutableAdminLevel | null): void {
    this.desired.set(level);
    this.resetProof();
  }

  protected resetProof(): void {
    this.step.set(null);
    this.error.set('');
  }

  protected requestVerification(): void {
    const target = this.selected();
    const level = this.desired();
    if (!this.allowed() || this.signInRequired() || !target || !level || this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.api.challenge(target.id, level).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
    ).subscribe({ next: challenge => this.step.set(challenge), error: cause => this.showError(cause) });
  }

  protected confirmPassword(input: HTMLInputElement): void {
    const target = this.selected();
    const step = this.step();
    const level = this.desired();
    if (!this.allowed() || this.signInRequired() || !target || !step || !level || this.busy() || !input.reportValidity()) return;
    const password = input.value;
    input.value = '';
    this.busy.set(true);
    this.api.change(target.id, level, step.challengeId, password).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        this.busy.set(false);
        this.editor().close();
        this.admins.reload();
        if (this.candidateSearch()) this.candidates.refresh();
        this.toast.show('Admin access saved.', 'success');
      },
      error: cause => {
        this.step.set(null);
        this.showError(cause);
      },
    });
  }

  private showError(cause: unknown): void {
    const error = normalizeApiError(cause);
    if (error.kind === 'unauthorized') this.writeSessionExpired.set(true);
    else this.error.set(error.message);
  }

  protected errorMessage(cause: unknown): string { return normalizeApiError(cause).message; }
}
