import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, inject, input, output, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AuthSession } from '../core/auth/auth-session';
import { ProfileAvatar } from '../shared/ui/profile-avatar';

@Component({
  selector: 'scx-portal-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProfileAvatar],
  template: `
    <details #profile class="profile" (keydown.escape)="close(true)">
      <summary #trigger class="icon-button" aria-label="Account menu">
        @if (memberIdentity(); as member) {
          <scx-profile-avatar [initials]="member.initials" [pictureUrl]="member.pictureUrl" />
        } @else { {{ demoInitials() || 'SC' }} }
      </summary>
      <div class="profile-menu panel" role="menu">
        @if (memberIdentity(); as member) {
          <p class="member-identity"><strong>{{ member.name }}</strong><span>{{ member.email }}</span><span>{{ member.roles }}</span></p>
        } @else { <p>{{ title() }}</p> }
        @if (demoInitials()) {
          <button type="button" role="menuitem" (click)="account.emit(); close()">{{ demoProfileLabel() }}</button>
          @if (showDemoSettings()) {
            <button type="button" role="menuitem" (click)="settings.emit(); close()">Settings</button>
          }
          <button type="button" role="menuitem" (click)="exitDemo.emit(); close()">Exit Demo</button>
        } @else {
          <button type="button" role="menuitem" (click)="account.emit(); close()">{{ memberIdentity() ? 'My profile' : 'Account preview' }}</button>
          @if (memberIdentity()) {
            <button type="button" role="menuitem" (click)="settings.emit(); close()">Account settings</button>
          }
          <button type="button" role="menuitem" [disabled]="busy()" (click)="signOut()">{{ busy() ? 'Signing out…' : 'Sign out' }}</button>
        }
        @if (error()) { <p role="alert">{{ error() }}</p> }
      </div>
    </details>
  `,
  styleUrl: './portal-profile.scss',
})
export class PortalProfile {
  private readonly session = inject(AuthSession);
  private readonly router = inject(Router);
  private readonly destroy = inject(DestroyRef);
  protected readonly busy = signal(false);
  protected readonly error = signal('');
  readonly title = input.required<string>();
  readonly memberIdentity = input<{ name: string; initials: string; email: string; pictureUrl: string | null; roles: string }>();
  readonly demoInitials = input('');
  readonly demoProfileLabel = input('Member profile');
  readonly showDemoSettings = input(true);
  readonly account = output();
  readonly settings = output();
  readonly exitDemo = output();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly details = viewChild.required<ElementRef<HTMLDetailsElement>>('profile');
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');

  protected signOut(): void {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set('');
    this.session.signOut().pipe(
      takeUntilDestroyed(this.destroy), finalize(() => this.busy.set(false)),
    ).subscribe({
      next: () => void this.router.navigateByUrl('/', { replaceUrl: true }),
      error: () => this.error.set('We could not sign you out. Please try again.'),
    });
  }

  focusMenu(): void {
    this.trigger().nativeElement.focus();
  }

  protected close(restoreFocus = false): void {
    const details = this.details().nativeElement;
    if (!details.open) return;
    details.open = false;
    if (restoreFocus) this.focusMenu();
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.details().nativeElement.open && event.target instanceof Node && !this.host.contains(event.target)) {
      this.details().nativeElement.open = false;
    }
  }
}
