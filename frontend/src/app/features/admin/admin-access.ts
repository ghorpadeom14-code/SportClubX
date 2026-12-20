import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, output, signal, viewChild } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { AdminAccessApi, type AdminAccessChallenge, type AdminAccessRow,
  type AdminLevel, type MutableAdminLevel } from '../../data-access/api/admin-access-api';
import { normalizeApiError } from '../../data-access/api/api-error';
import type { ManagedMember } from '../../data-access/api/members-api';
import { Dialog } from '../../shared/ui/dialog';
import { ToastService } from '../../shared/ui/toast';

interface Target { id: string; label: string; remove: boolean }
type EligibleMember = Pick<ManagedMember, 'userId' | 'displayName' | 'email' | 'isActive' | 'googleLinked' | 'status' | 'roles'>;

@Component({
  selector: 'scx-admin-access',
  imports: [Dialog],
  templateUrl: './admin-access.html',
  styleUrl: './admin-demo.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AdminAccess {
  readonly changed = output<void>();
  private readonly auth = inject(AuthSession);
  private readonly api = inject(AdminAccessApi);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  private readonly editor = viewChild.required<Dialog>('editAccess');
  protected readonly allowed = computed(() => this.auth.user()?.capabilities.includes('admin.manage_access') === true);
  protected readonly canDelegate = computed(() => this.auth.user()?.capabilities.includes('admin.delegate_access') === true);
  protected readonly opened = signal(false);
  protected readonly admins = rxResource({ params: () => this.opened() && this.allowed() ? true : undefined,
    stream: () => this.api.list() });
  protected readonly selected = signal<Target | null>(null);
  protected readonly delegate = signal(false);
  protected readonly step = signal<{ challenge: AdminAccessChallenge; level: MutableAdminLevel } | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly canClose = () => !this.busy();
  protected readonly levels: Record<AdminLevel, string> = {
    primary: 'Primary Admin', manager: 'Admin Manager', admin: 'Club Admin',
  };

  canGrant(member: EligibleMember): boolean {
    return this.allowed() && member.isActive && member.googleLinked && member.status !== 'ARCHIVED' &&
      member.status !== 'SUSPENDED' && !member.roles.includes('admin') && member.userId !== this.auth.user()?.userId;
  }

  grant(member: EligibleMember): void {
    if (!this.canGrant(member)) return;
    this.begin({ id: member.userId, label: `${member.displayName} (${member.email})`, remove: false }, false);
  }

  protected edit(row: AdminAccessRow, remove: boolean): void {
    if (!row.canChange) return;
    this.begin({ id: row.id, label: row.name ? `${row.name} (${row.email})` : row.email, remove }, row.level === 'manager');
  }

  private begin(target: Target, delegated: boolean): void {
    this.selected.set(target);
    this.delegate.set(delegated);
    this.resetProof();
    this.editor().open();
  }

  protected resetProof(): void {
    this.step.set(null);
    this.error.set('');
  }

  protected requestVerification(): void {
    const target = this.selected();
    if (!target || this.busy()) return;
    const level = target.remove ? 'none' : this.canDelegate() && this.delegate() ? 'manager' : 'admin';
    this.busy.set(true);
    this.error.set('');
    this.api.challenge(target.id, level).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
    ).subscribe({ next: challenge => this.step.set({ challenge, level }), error: cause => this.showError(cause) });
  }

  protected confirmPassword(input: HTMLInputElement): void {
    const target = this.selected();
    const step = this.step();
    if (!target || !step || this.busy() || !input.reportValidity()) return;
    const password = input.value;
    input.value = '';
    this.busy.set(true);
    this.api.change(target.id, step.level, step.challenge.challengeId, password).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => {
        this.busy.set(false);
        this.editor().close();
        this.admins.reload();
        this.changed.emit();
        this.toast.show('Admin access saved.', 'success');
      },
      error: cause => {
        this.step.set(null);
        this.showError(cause);
      },
    });
  }

  private showError(cause: unknown): void {
    this.error.set(normalizeApiError(cause).message);
  }
}
