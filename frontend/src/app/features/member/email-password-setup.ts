import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize, timer } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { AccountsApi, type PasswordSetupChallenge } from '../../data-access/api/accounts-api';
import { normalizeApiError } from '../../data-access/api/api-error';
import { ToastService } from '../../shared/ui/toast';

@Component({
  selector: 'scx-email-password-setup',
  imports: [RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './email-password-setup.html',
  styles: [`section, form { display: grid; gap: .75rem; }
    section { padding: 1rem; } label { display: grid; gap: .25rem; } .control { inline-size: 100%; }
    button, a { justify-self: start; }`],
})
export class EmailPasswordSetup {
  private readonly accounts = inject(AccountsApi);
  private readonly auth = inject(AuthSession);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  protected readonly router = inject(Router);
  protected readonly challenge = signal<PasswordSetupChallenge | null>(null);
  protected readonly sending = signal(false);
  protected readonly verifying = signal(false);
  protected readonly coolingDown = signal(false);
  protected readonly busy = () => this.sending() || this.verifying();
  protected readonly error = signal('');
  protected readonly needsSignIn = signal(false);

  protected begin(): void {
    if (this.busy() || this.needsSignIn() || this.coolingDown()) return;
    this.error.set('');
    this.sending.set(true);
    this.accounts.beginPasswordSetup().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.sending.set(false)))
      .subscribe({
        next: value => {
          this.challenge.set(value);
          this.cooldown(value.resendAfter);
          timer(value.expiresIn * 1000).pipe(takeUntilDestroyed(this.destroy)).subscribe(() => {
            if (this.challenge()?.challengeId === value.challengeId) {
              this.challenge.set(null);
              this.error.set('The verification code expired. Request a new code.');
            }
          });
        },
        error: cause => this.showError(cause),
      });
  }

  protected complete(form: HTMLFormElement, code: HTMLInputElement, password: HTMLInputElement,
                     confirm: HTMLInputElement): void {
    const challenge = this.challenge();
    if (!challenge || this.busy() || !form.reportValidity()) return;
    if (password.value !== confirm.value) {
      this.error.set('Enter the same password twice.');
      confirm.focus();
      return;
    }
    const proof = { challengeId: challenge.challengeId, code: code.value, password: password.value, confirmation: confirm.value };
    code.value = '';
    password.value = '';
    confirm.value = '';
    this.error.set('');
    this.verifying.set(true);
    this.auth.setupPassword(proof).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.verifying.set(false)))
      .subscribe({
        next: () => {
          this.challenge.set(null);
          this.toast.show('Password set. You can still sign in with Google.', 'success');
        },
        error: cause => this.showError(cause),
      });
  }

  private showError(cause: unknown): void {
    const error = normalizeApiError(cause);
    this.needsSignIn.set(error.kind === 'unauthorized' || error.details.code === 'password_setup_sign_in_required');
    if (error.details.code === 'password_setup_restart') this.challenge.set(null);
    if (error.kind === 'rate-limited') this.cooldown(Number(error.details.retryAfter) || 60);
    this.error.set(this.needsSignIn() ? 'Sign in again with your linked Google account to set up your password.' :
      error.details.fields?.['password']?.[0] ?? error.details.fields?.['confirmation']?.[0] ?? error.message);
  }

  private cooldown(seconds: number): void {
    if (seconds <= 0) return;
    this.coolingDown.set(true);
    timer(seconds * 1000).pipe(takeUntilDestroyed(this.destroy)).subscribe(() => this.coolingDown.set(false));
  }
}
