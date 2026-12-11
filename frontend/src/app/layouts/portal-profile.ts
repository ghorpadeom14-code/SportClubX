import { ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../shared/ui/icon';

@Component({
  selector: 'scx-portal-profile',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <details #profile class="profile" (keydown.escape)="close()">
      <summary #trigger class="icon-button" aria-label="Preview profile menu">SC</summary>
      <div class="profile-menu panel">
        <p>{{ title() }}</p>
        <button type="button" (click)="account.emit(); close()">Account preview</button>
        <a routerLink="/auth/sign-in">Sign-in preview <scx-icon name="diagonal" /></a>
      </div>
    </details>
  `,
  styleUrl: './portal-profile.scss',
})
export class PortalProfile {
  readonly title = input.required<string>();
  readonly account = output();
  private readonly details = viewChild.required<ElementRef<HTMLDetailsElement>>('profile');
  private readonly trigger = viewChild.required<ElementRef<HTMLElement>>('trigger');

  protected close(): void {
    this.details().nativeElement.open = false;
    this.trigger().nativeElement.focus();
  }
}
