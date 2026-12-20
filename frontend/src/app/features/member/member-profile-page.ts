import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, HostListener, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NonNullableFormBuilder, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import { finalize } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { ApiError } from '../../data-access/api/api-error';
import type { AccountProfile, MemberProfileChanges } from '../../data-access/models/identity';
import { Dialog } from '../../shared/ui/dialog';
import { FormField } from '../../shared/ui/form-field';
import { Notice } from '../../shared/ui/notice';
import { ProfileAvatar } from '../../shared/ui/profile-avatar';
import { ToastService } from '../../shared/ui/toast';
import { MemberProfileStore } from './member-profile-store';
import { GooglePasswordSetup } from './google-password-setup';

export const profileFields = [
  { key: 'firstName', label: 'First name', type: 'text', autocomplete: 'given-name', max: 150 },
  { key: 'lastName', label: 'Last name', type: 'text', autocomplete: 'family-name', max: 150 },
  { key: 'displayName', label: 'Display name', type: 'text', autocomplete: 'nickname', max: 120 },
  { key: 'phone', label: 'Phone', type: 'tel', autocomplete: 'tel', max: 32 },
  { key: 'dateOfBirth', label: 'Date of birth', type: 'date', autocomplete: 'bday', max: null },
  { key: 'gender', label: 'Gender', type: 'text', autocomplete: 'sex', max: 40 },
  { key: 'address', label: 'Address', type: 'text', autocomplete: 'street-address', max: 300 },
] as const;
const fields = profileFields;

type Field = typeof fields[number];
type FieldKey = Field['key'];

@Component({
  selector: 'scx-member-profile-page',
  imports: [DatePipe, TitleCasePipe, Dialog, FormField, Notice, ProfileAvatar, ReactiveFormsModule, GooglePasswordSetup],
  templateUrl: './member-profile-page.html',
  styleUrl: './member-profile-page.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class MemberProfilePage {
  readonly settings = input(false);
  protected readonly store = inject(MemberProfileStore);
  private readonly auth = inject(AuthSession);
  protected readonly canSetupPassword = () => this.auth.user()?.capabilities.includes('account.setup_password') === true;
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  private readonly destroy = inject(DestroyRef);
  private readonly dialog = viewChild.required(Dialog);
  protected readonly fields = fields;
  protected readonly errors = signal<Partial<Record<FieldKey, string>>>({});
  protected readonly error = signal('');
  protected readonly logoutError = signal(false);
  protected readonly saving = signal(false);
  protected readonly signingOut = signal(false);
  protected readonly confirmDiscard = signal(false);
  private original: AccountProfile | undefined;
  private editing = false;
  private readonly today = new Date();
  protected readonly latestBirthDate = [
    this.today.getFullYear(), String(this.today.getMonth() + 1).padStart(2, '0'), String(this.today.getDate()).padStart(2, '0'),
  ].join('-');
  protected readonly form = inject(NonNullableFormBuilder).group({
    firstName: '', lastName: '', displayName: '', phone: '', dateOfBirth: '', gender: '', address: '',
  });

  protected edit(profile: AccountProfile): void {
    this.original = profile;
    this.errors.set({});
    this.error.set('');
    this.confirmDiscard.set(false);
    this.form.reset({
      firstName: profile.firstName, lastName: profile.lastName, displayName: profile.displayName, phone: profile.phone,
      dateOfBirth: profile.dateOfBirth ?? '', gender: profile.gender, address: profile.address,
    });
    this.editing = true;
    this.dialog().open();
  }

  protected clearError(event: Event): void {
    const input = event.target as HTMLInputElement;
    const field = fields.find(item => input.id === 'profile-' + item.key);
    if (field && this.errors()[field.key]) this.errors.update(errors => ({ ...errors, [field.key]: undefined }));
  }

  protected required(key: FieldKey): boolean {
    return (key === 'displayName' && !this.store.admin) ||
      ((key === 'displayName' || key === 'firstName' || key === 'lastName') && !!this.original?.[key]);
  }

  private validate(field: Field, value: string): string | undefined {
    if (this.required(field.key) && !value) return field.label + ' is required.';
    if (field.max && value.length > field.max) return 'Use no more than ' + field.max + ' characters.';
    if (field.key === 'dateOfBirth' && value > this.latestBirthDate) return 'Enter a date in the past or today.';
    if (field.key === 'phone' && value &&
        (!/^\+?[0-9 ()-]+$/.test(value) || !/^\d{7,15}$/.test(value.replace(/\D/g, '')))) {
      return 'Enter a phone number with 7 to 15 digits.';
    }
    return undefined;
  }

  protected save(): void {
    if (this.saving() || !this.original) return;
    this.error.set('');
    const values = this.form.getRawValue();
    const errors: Partial<Record<FieldKey, string>> = {};
    const changes: MemberProfileChanges = Object.fromEntries(fields.flatMap(field => {
      const value = values[field.key].trim();
      const message = this.validate(field, value);
      if (message) errors[field.key] = message;
      return value === (this.original?.[field.key] ?? '') ? [] : [[field.key, field.key === 'dateOfBirth' ? value || null : value]];
    }));
    this.errors.set(errors);
    if (Object.keys(errors).length) {
      this.error.set('Check the highlighted fields.');
      return;
    }
    if (!Object.keys(changes).length) {
      this.discard();
      return;
    }

    this.saving.set(true);
    this.store.save(changes).pipe(takeUntilDestroyed(this.destroy), finalize(() => this.saving.set(false))).subscribe({
      next: () => {
        this.saving.set(false);
        this.discard();
        this.toast.show('Profile saved.', 'success');
      },
      error: (failure: unknown) => {
        if (failure instanceof ApiError && failure.details.fields) {
          this.errors.set(Object.fromEntries(fields.flatMap(({ key }) => {
            const message = failure.details.fields?.[key]?.[0];
            return message ? [[key, message]] : [];
          })));
        }
        this.error.set(failure instanceof ApiError ? failure.message : 'Could not save your profile. Try again.');
      },
    });
  }

  protected readonly allowClose = (): boolean => {
    if (this.saving()) return false;
    if (!this.form.dirty) return true;
    this.confirmDiscard.set(true);
    return false;
  };

  protected discard(): void {
    this.confirmDiscard.set(false);
    this.form.markAsPristine();
    this.dialog().close();
  }

  protected editorClosed(): void { this.editing = false; }

  @HostListener('window:beforeunload', ['$event'])
  protected protectUnsaved(event: BeforeUnloadEvent): void {
    if (this.editing && this.form.dirty) event.preventDefault();
  }

  protected signOut(): void {
    if (this.signingOut()) return;
    this.signingOut.set(true);
    this.logoutError.set(false);
    this.auth.signOut().pipe(takeUntilDestroyed(this.destroy), finalize(() => this.signingOut.set(false))).subscribe({
      next: () => void this.router.navigateByUrl('/', { replaceUrl: true }),
      error: () => this.logoutError.set(true),
    });
  }
}
