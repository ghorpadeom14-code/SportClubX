import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { AccountsApi, type PasswordSetupChallenge } from '../../data-access/api/accounts-api';
import { normalizeApiError } from '../../data-access/api/api-error';
import { ToastService } from '../../shared/ui/toast';
import { GoogleSignIn } from '../authentication/google-sign-in';

@Component({
  selector: 'scx-google-password-setup',
  imports: [GoogleSignIn, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './google-password-setup.html',
  styles: [`section, form { display: grid; gap: .75rem; }
    section { padding: 1rem; } label { display: grid; gap: .25rem; } .control { inline-size: 100%; }
    button, a { justify-self: start; }`],
})
export class GooglePasswordSetup {
  private readonly accounts = inject(AccountsApi);
  private readonly auth = inject(AuthSession);
  private readonly destroy = inject(DestroyRef);
  private readonly toast = inject(ToastService);
  protected readonly router = inject(Router);
  protected readonly challenge = signal<PasswordSetupChallenge | null>(null);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  protected readonly needsSignIn = signal(false);

  protected begin(): void {
    if (this.busy() || this.needsSignIn()) return;
    this.error.set('');
    this.busy.set(true);
    this.accounts.beginPasswordSetup().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({ next: value => this.challenge.set(value), error: cause => this.showError(cause) });
  }

  protected complete(credential: string, password: HTMLInputElement, confirm: HTMLInputElement): void {
    const challenge = this.challenge();
    if (!challenge || this.busy() || !password.reportValidity() || !confirm.reportValidity()) return;
    if (password.value !== confirm.value) {
      this.error.set('Enter the same password twice.');
      confirm.focus();
      return;
    }
    const proof = { challengeId: challenge.challengeId, credential, password: password.value, confirmation: confirm.value };
    password.value = '';
    confirm.value = '';
    this.error.set('');
    this.busy.set(true);
    this.auth.setupGooglePassword(proof).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)))
      .subscribe({
        next: () => {
          this.challenge.set(null);
          this.toast.show('Password set. You can still sign in with Google.', 'success');
        },
        error: cause => { this.challenge.set(null); this.showError(cause); },
      });
  }

  private showError(cause: unknown): void {
    const error = normalizeApiError(cause);
    this.needsSignIn.set(error.kind === 'unauthorized');
    this.error.set(this.needsSignIn() ? 'Sign in again to set up your password.' :
      error.details.fields?.['password']?.[0] ?? error.details.fields?.['confirmation']?.[0] ?? error.message);
  }
}
