import { DatePipe } from '@angular/common';
import { afterNextRender, ChangeDetectionStrategy, Component, ElementRef, inject, Injector, input, signal, viewChild } from '@angular/core';
import { NonNullableFormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Theme } from '../../core/theme/theme';
import { FormField } from '../../shared/ui/form-field';
import { PreviewState } from '../../shared/ui/preview-state';
import { ToastService } from '../../shared/ui/toast';
import { MemberDemoStore } from './member-demo-store';

@Component({
  selector: 'scx-demo-inbox',
  imports: [DatePipe, PreviewState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './member-demo.scss',
  template: `
    <div class="member-section">
      <p role="status">{{ store.unread() }} unread</p>
      @if (store.unread()) {
        <div class="actions"><button type="button" class="button button--outline button--small" (click)="store.updateMessages('read')">Mark all as read</button></div>
      }
      @if (store.inbox().length) {
        <ul class="inbox-list">
          @for (message of store.inbox(); track message.id) {
            <li><article class="panel" [class.is-unread]="!message.read">
              <div>
                <span class="status-badge">{{ message.example ? 'Example announcement' : 'Demo activity' }}</span>
                @if (!message.read) { <span class="status-badge status-badge--success">Unread</span> }
                <p>{{ message.title }}</p><time [attr.datetime]="message.at">{{ message.at | date:'medium' }}</time>
              </div>
              <div class="actions">
                @if (!message.read) { <button class="button button--ghost button--small" type="button" (click)="store.updateMessages('read', message.id)">Mark as read</button> }
                <button class="button button--outline button--small" type="button" (click)="store.updateMessages('dismiss', message.id)">Dismiss</button>
              </div>
            </article></li>
          }
        </ul>
      } @else {
        <scx-preview-state title="Inbox clear" description="Demo actions appear here when alerts are enabled." icon="bell" />
      }
    </div>
  `,
})
export class DemoInbox {
  protected readonly store = inject(MemberDemoStore);
}

@Component({
  selector: 'scx-demo-account',
  imports: [ReactiveFormsModule, FormField, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './member-demo.scss',
  template: `
    @if (section() === 'account') {
      <section #profilePanel class="panel member-card demo-profile" aria-labelledby="demo-profile-name">
        <h2 id="demo-profile-name">{{ store.data().profile.name }}</h2>
        <p class="muted">Fictional member profile. Use sample details for this demo.</p>
        @if (!editing()) {
          <dl>
            <div><dt>Email</dt><dd>{{ store.data().profile.email }}</dd></div>
            <div><dt>Phone</dt><dd>{{ store.data().profile.phone || 'Optional' }}</dd></div>
            <div><dt>City</dt><dd>{{ store.data().profile.city || 'Optional' }}</dd></div>
            <div><dt>Membership</dt><dd>{{ store.activePlan().name }}</dd></div>
          </dl>
          <div class="actions">
            <button class="button button--primary profile-edit" type="button" (click)="edit()">Edit profile</button>
            <a class="button button--outline" routerLink="/member" [queryParams]="{section:'settings'}">Account preferences</a>
          </div>
        } @else {
          <form class="form-grid" [formGroup]="form" (ngSubmit)="save()" novalidate>
            @for (field of fields; track field.name) {
              <scx-field [label]="field.label" [controlId]="'demo-' + field.name" [error]="fieldError(field.name)">
                <input class="control" [type]="field.type" [id]="'demo-' + field.name" [formControlName]="field.name"
                  autocomplete="off" [required]="field.name === 'name' || field.name === 'email'"
                  [attr.aria-invalid]="fieldError(field.name) ? 'true' : null"
                  [attr.aria-describedby]="fieldError(field.name) ? 'demo-' + field.name + '-error' : null">
              </scx-field>
            }
            @if (error()) { <p role="alert">{{ error() }}</p> }
            <div class="actions">
              <button type="submit" class="button button--primary">Save profile</button>
              <button type="button" class="button button--outline" (click)="closeEditor()">Cancel</button>
            </div>
          </form>
        }
      </section>
    } @else {
      <section class="member-section" aria-labelledby="demo-settings-heading">
        <h2 id="demo-settings-heading">Account preferences</h2>
        <div class="member-grid">
          <article class="panel member-card">
            <h3>Appearance</h3>
            <label for="demo-theme">Theme</label>
            <select id="demo-theme" class="control" #preference [value]="theme.mode()" (change)="theme.set(preference.value)">
              <option value="system">System</option><option value="light">Light</option><option value="dark">Dark</option>
            </select>
          </article>
          <article class="panel member-card">
            <h3>Demo alerts</h3>
            <label><input type="checkbox" #alerts [checked]="store.data().alerts" (change)="saveAlerts(alerts.checked)"> Show updates from demo actions</label>
            <p class="muted">Turning alerts off leaves your activity history available on the dashboard.</p>
          </article>
        </div>
      </section>
    }
  `,
})
export class DemoAccount {
  readonly section = input.required<string>();
  private readonly builder = inject(NonNullableFormBuilder);
  private readonly injector = inject(Injector);
  private readonly profilePanel = viewChild<ElementRef<HTMLElement>>('profilePanel');
  protected readonly store = inject(MemberDemoStore);
  protected readonly theme = inject(Theme);
  private readonly toast = inject(ToastService);
  protected readonly editing = signal(false);
  protected readonly error = signal('');
  protected readonly fields = [
    { name: 'name', label: 'Full name', type: 'text' }, { name: 'email', label: 'Sample email', type: 'email' },
    { name: 'phone', label: 'Sample phone (optional)', type: 'tel' }, { name: 'city', label: 'City (optional)', type: 'text' },
  ] as const;
  protected readonly form = this.builder.group({
    name: ['', [Validators.required, Validators.maxLength(70), Validators.pattern(/.*\S.*/)]],
    email: ['', [Validators.required, Validators.email, Validators.maxLength(100)]],
    phone: ['', Validators.pattern(/^\+?[\d ()-]{7,20}$/)],
    city: ['', Validators.maxLength(60)],
  });

  protected edit(): void {
    this.form.reset(this.store.data().profile);
    this.error.set('');
    this.editing.set(true);
    this.focusAfterRender('#demo-name');
  }

  protected closeEditor(): void {
    this.editing.set(false);
    this.focusAfterRender('.profile-edit');
  }

  protected fieldError(field: keyof typeof this.form.controls): string {
    const control = this.form.controls[field];
    if (!control.touched || !control.invalid) return '';
    if (field === 'email') return 'Enter a valid sample email address.';
    if (field === 'phone') return 'Enter a valid sample phone number or leave it blank.';
    return field === 'name' ? 'Enter a name up to 70 characters.' : 'Use 60 characters or fewer.';
  }

  protected save(): void {
    this.form.markAllAsTouched();
    if (!this.form.valid) {
      this.focusAfterRender('input[aria-invalid="true"]');
      return;
    }
    const error = this.store.saveProfile(this.form.getRawValue());
    this.error.set(error ?? '');
    if (error) return;
    this.closeEditor();
    this.toast.show('Demo profile saved.', 'success');
  }

  private focusAfterRender(selector: string): void {
    afterNextRender(() => this.profilePanel()?.nativeElement.querySelector<HTMLElement>(selector)?.focus(),
      { injector: this.injector });
  }

  protected saveAlerts(enabled: boolean): void {
    this.store.setAlerts(enabled);
    this.toast.show('Demo alert preference saved.', 'success');
  }
}
