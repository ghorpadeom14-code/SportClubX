import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, HostListener, inject, input, output, signal, viewChild } from '@angular/core';
import { Router } from '@angular/router';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { finalize } from 'rxjs';
import { AuthSession } from '../core/auth/auth-session';

@Component({
  selector: 'scx-portal-profile',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details #profile class="profile" (keydown.escape)="close(true)">
      <summary #trigger class="icon-button" aria-label="Account menu">SC</summary>
      <div class="profile-menu panel" role="menu">
        <p>{{ title() }}</p>
        <button type="button" role="menuitem" (click)="account.emit(); close()">Account preview</button>
        <button type="button" role="menuitem" [disabled]="busy()" (click)="signOut()">{{ busy() ? 'Signing out…' : 'Sign out' }}</button>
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
  readonly account = output();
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

  protected close(restoreFocus = false): void {
    const details = this.details().nativeElement;
    if (!details.open) return;
    details.open = false;
    if (restoreFocus) this.trigger().nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (this.details().nativeElement.open && event.target instanceof Node && !this.host.contains(event.target)) {
      this.details().nativeElement.open = false;
    }
  }
}
