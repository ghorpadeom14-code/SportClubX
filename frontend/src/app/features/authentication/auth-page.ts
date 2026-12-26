import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { DemoSession, type DemoRole } from '../../core/auth/demo-session';
import { portalDestination, portalForUrl } from '../../core/auth/portal-access';
import { ApiError } from '../../data-access/api/api-error';
import { DEMO_ACCESS_ENABLED, FRONTEND_ONLY } from '../../data-access/api/api-config';
import { authHero } from '../../data-access/media/club-media';
import { VideoBackground } from '../../shared/motion/video-background';
import { BrandLogo } from '../../shared/ui/brand-logo';
import { FormField } from '../../shared/ui/form-field';
import { Icon } from '../../shared/ui/icon';
import { Notice, type NoticeTone } from '../../shared/ui/notice';
import { ThemeControl } from '../../shared/ui/theme-control';
import { GoogleSignIn } from './google-sign-in';

type AuthMode = 'sign-in' | 'register' | 'recovery';
type Field = 'name' | 'email' | 'password' | 'confirmation';

const copyByMode = {
  'sign-in': { title: 'Sign in', introduction: 'Step back into your club.', submit: 'Sign in', pending: 'Signing in…' },
  register: { title: 'Create your account', introduction: 'Find your place at SportClubX.', submit: 'Create account', pending: 'Creating account…' },
  recovery: { title: 'Reset your password', introduction: 'Enter your club account email to preview recovery.', submit: 'Request reset', pending: 'Checking…' },
} as const;

@Component({
  selector: 'scx-auth-page',
  imports: [
    ReactiveFormsModule, RouterLink, VideoBackground, BrandLogo, GoogleSignIn, FormField,
    Icon, Notice, ThemeControl,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  readonly authMode = input<AuthMode>('sign-in');
  private readonly session = inject(AuthSession);
  private readonly demo = inject(DemoSession);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  private readonly params = toSignal(inject(ActivatedRoute).queryParamMap);
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('formElement');
  private readonly demoHeading = viewChild<ElementRef<HTMLHeadingElement>>('demoHeading');
  private readonly serverFields = signal<ApiError['details']['fields']>(undefined);
  protected readonly hero = authHero;
  protected readonly frontendOnly = inject(FRONTEND_ONLY);
  protected readonly demoEnabled = inject(DEMO_ACCESS_ENABLED);
  protected readonly googlePreviewSucceeded = signal(false);
  protected readonly copy = computed(() => copyByMode[this.authMode()]);
  protected readonly reveal = signal(false);
  protected readonly busy = signal(false);
  protected readonly notice = signal<{ message: string; tone: NoticeTone } | null>(null);
  protected readonly returnQuery = computed(() => {
    const returnTo = this.params()?.get('returnTo') ?? null;
    return portalForUrl(this.router, returnTo) ? { returnTo } : {};
  });
  protected readonly signInMessage = computed(() => {
    const params = this.params();
    if (params?.get('registered') === '1') {
      return 'Sign in with your email and password. If you already have an account, use its existing password.';
    }
    if (params?.get('session') === 'expired') return 'Your session ended. Sign in to continue.';
    if (params?.get('session') === 'unavailable') return 'We could not check your session. Try signing in again.';
    return '';
  });

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.maxLength(120) }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    password: new FormControl('', { nonNullable: true, validators: Validators.maxLength(256) }),
    confirmation: new FormControl('', { nonNullable: true }),
  });

  protected clearFieldErrors(): void {
    this.serverFields.set(undefined);
  }

  protected fieldError(field: Field): string {
    const control = this.form.controls[field];
    if (!control.touched) return '';
    const value = control.value;
    if (field === 'name') {
      if (!value.trim()) return 'Enter your name.';
      if (control.invalid) return 'Use 120 characters or fewer.';
    }
    if (field === 'email') {
      if (!value.trim()) return 'Enter your email address.';
      if (control.invalid) return 'Enter a valid email address.';
    }
    if (field === 'password') {
      if (!value) return 'Enter a password.';
      if (control.invalid) return 'Use 256 characters or fewer.';
      if (this.authMode() === 'register' && value.length < 10) return 'Use at least 10 characters.';
    }
    if (field === 'confirmation') {
      if (!value) return 'Confirm your password.';
      if (value !== this.form.controls.password.value) return 'Enter the same password in both fields.';
    }
    return this.serverFields()?.[field === 'name' ? 'displayName' : field]?.[0] ?? '';
  }

  protected exploreDemo(role: DemoRole = 'member'): void {
    if (!this.demoEnabled || this.busy()) return;
    this.demo.start(role);
    void this.router.navigateByUrl('/' + role);
  }

  protected submit(): void {
    if (this.busy()) return;
    this.notice.set(null);
    this.clearFieldErrors();
    this.form.markAllAsTouched();
    const mode = this.authMode();
    const fields: Field[] = mode === 'register' ? ['name', 'email', 'password', 'confirmation']
      : mode === 'recovery' ? ['email'] : ['email', 'password'];
    const invalid = fields.find(field => this.fieldError(field));
    if (invalid) {
      this.focusField(invalid);
      return;
    }
    if (mode === 'recovery') {
      this.notice.set({ message: 'This preview checked your email format. No message was sent.', tone: 'info' });
      return;
    }

    if (this.frontendOnly) {
      this.clearPasswords();
      this.notice.set({ message: 'Email sign-in and account creation are unavailable in this preview. Choose a demo portal to continue.', tone: 'info' });
      return;
    }

    const { name, email, password } = this.form.getRawValue();
    const credentials = { email: email.trim(), password };
    this.busy.set(true);
    if (mode === 'register') {
      this.session.register({ ...credentials, displayName: name.trim() }).pipe(
        takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
      ).subscribe({
        next: () => {
          this.clearPasswords();
          void this.router.navigate(['/auth/sign-in'], { queryParams: { ...this.returnQuery(), registered: '1' } });
        },
        error: error => this.showError(error, fields),
      });
    } else {
      this.session.signIn(credentials).pipe(
        takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
      ).subscribe({
        next: user => {
          this.clearPasswords();
          void this.router.navigateByUrl(portalDestination(this.router, user, this.returnQuery().returnTo ?? null));
        },
        error: error => this.showError(error, fields),
      });
    }
  }

  protected submitGoogle(credential: string): void {
    if (this.busy()) return;
    this.notice.set(null);
    this.clearFieldErrors();
    if (this.frontendOnly) {
      this.clearPasswords();
      this.googlePreviewSucceeded.set(true);
      return;
    }
    this.busy.set(true);
    this.session.signInWithGoogle(credential).pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: user => {
        this.clearPasswords();
        void this.router.navigateByUrl(portalDestination(this.router, user, this.returnQuery().returnTo ?? null));
      },
      error: error => {
        let message = 'Google Sign-In could not complete. Try again or use your email.';
        if (error instanceof ApiError && error.details.code === 'google_link_required') {
          message = 'This email already has a club account. Sign in with its password first. Google must be linked separately.';
        } else if (error instanceof ApiError && error.kind === 'unauthorized') {
          message = 'Google could not verify this sign-in. Try again or use your email.';
        }
        this.notice.set({ message, tone: 'danger' });
      },
    });
  }

  protected showDemoOptions(): void {
    if (this.demoEnabled) this.demoHeading()?.nativeElement.focus();
  }

  private clearPasswords(): void {
    this.form.controls.password.reset();
    this.form.controls.confirmation.reset();
    this.reveal.set(false);
  }

  private focusField(field: Field): void {
    this.formElement()?.nativeElement.querySelector<HTMLInputElement>('#auth-' + field)?.focus();
  }

  private showError(error: unknown, fields: Field[]): void {
    let message = 'The club service could not complete your request. Try again.';
    if (error instanceof ApiError) {
      this.serverFields.set(error.details.fields);
      if (error.details.code === 'invalid_credentials' || error.kind === 'unauthorized') {
        message = 'The email address or password is incorrect.';
      } else if (error.kind === 'validation') {
        message = 'Check the highlighted fields and try again.';
      } else if (error.kind === 'rate-limited') {
        message = 'Too many attempts. Wait a moment and try again.';
      } else if (error.kind === 'network' || error.kind === 'timeout') {
        message = 'The club service could not be reached. Check your connection and try again.';
      }
    }
    this.notice.set({ message, tone: 'danger' });
    const invalid = fields.find(field => this.fieldError(field));
    if (invalid) this.focusField(invalid);
  }
}
