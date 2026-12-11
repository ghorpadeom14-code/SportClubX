import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../shared/ui/icon';

@Component({
  selector: 'scx-portal-profile',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details #profile class="profile" (keydown.escape)="close(true)">
      <summary #trigger class="icon-button" aria-label="Preview profile menu">SC</summary>
      <div class="profile-menu panel" role="menu">
        <p>{{ title() }}</p>
        <button type="button" role="menuitem" (click)="account.emit(); close()">Account preview</button>
        <a routerLink="/auth/sign-in" role="menuitem" (click)="close()">Sign-in preview <scx-icon name="diagonal" /></a>
      </div>
    </details>
  `,
  styleUrl: './portal-profile.scss',
})
export class PortalProfile {
  readonly title = input.required<string>();
  readonly account = output();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly details = viewChild.required<ElementRef<HTMLDetailsElement>>('profile');
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');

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
