import { ChangeDetectionStrategy, Component, ElementRef, computed, input, signal, viewChild } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { authHero } from '../../data-access/media/club-media';
import { VideoBackground } from '../../shared/motion/video-background';
import { BrandLogo } from '../../shared/ui/brand-logo';
import { Dialog } from '../../shared/ui/dialog';
import { FormField } from '../../shared/ui/form-field';
import { Icon } from '../../shared/ui/icon';
import { Notice } from '../../shared/ui/notice';
import { ThemeControl } from '../../shared/ui/theme-control';

type AuthMode = 'sign-in' | 'register' | 'recovery';
type Field = 'name' | 'email' | 'password';

const copyByMode = {
  'sign-in': { title: 'Sign in', introduction: 'Step back into your club.', submit: 'Sign in', notice: 'This preview checked your form. No session was started.' },
  register: { title: 'Create your account', introduction: 'Find your place at SportClubX.', submit: 'Create account', notice: 'This preview checked your form. No account was created.' },
  recovery: { title: 'Reset your password', introduction: 'Enter your club account email to preview recovery.', submit: 'Request reset', notice: 'This preview checked your email format. No message was sent.' },
} as const;

@Component({
  selector: 'scx-auth-page',
  imports: [
    ReactiveFormsModule, RouterLink, VideoBackground, BrandLogo, Dialog, FormField,
    Icon, Notice, ThemeControl,
  ],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './auth-page.html',
  styleUrl: './auth-page.scss',
})
export class AuthPage {
  readonly authMode = input<AuthMode>('sign-in');
  protected readonly hero = authHero;
  protected readonly copy = computed(() => copyByMode[this.authMode()]);
  protected readonly reveal = signal(false);
  protected readonly notice = signal('');
  private readonly formElement = viewChild<ElementRef<HTMLFormElement>>('formElement');

  protected readonly form = new FormGroup({
    name: new FormControl('', { nonNullable: true, validators: Validators.maxLength(100) }),
    email: new FormControl('', { nonNullable: true, validators: [Validators.required, Validators.email, Validators.maxLength(254)] }),
    password: new FormControl('', { nonNullable: true, validators: Validators.maxLength(128) }),
    remember: new FormControl(false, { nonNullable: true }),
  });

  protected fieldError(field: Field): string {
    const control = this.form.controls[field];
    if (!control.touched) return '';
    const value = control.value;
    if (field === 'name') {
      if (!value.trim()) return 'Enter your name.';
      if (control.invalid) return 'Use 100 characters or fewer.';
    }
    if (field === 'email') {
      if (!value.trim()) return 'Enter your email address.';
      if (control.invalid) return 'Enter a valid email address.';
    }
    if (field === 'password') {
      if (!value) return 'Enter a password.';
      if (control.invalid) return 'Use 128 characters or fewer.';
      if (this.authMode() === 'register' && value.length < 10) return 'Use at least 10 characters.';
    }
    return '';
  }

  protected submit(): void {
    this.notice.set('');
    this.form.markAllAsTouched();
    const fields: Field[] = this.authMode() === 'register' ? ['name', 'email', 'password']
      : this.authMode() === 'recovery' ? ['email'] : ['email', 'password'];
    const invalid = fields.find(field => this.fieldError(field));
    if (invalid) {
      this.formElement()?.nativeElement.querySelector<HTMLInputElement>('#auth-' + invalid)?.focus();
      return;
    }

    this.notice.set(this.copy().notice);
    this.form.controls.password.reset();
    this.reveal.set(false);
  }
}
