import { ChangeDetectionStrategy, Component, ElementRef, HostListener, inject, signal, viewChild } from '@angular/core';
import { RouterLink, RouterOutlet } from '@angular/router';
import { BrandLogo } from '../../shared/ui/brand-logo';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { ThemeControl } from '../../shared/ui/theme-control';

@Component({
  selector: 'scx-public-layout',
  imports: [RouterLink, RouterOutlet, BrandLogo, Dialog, Icon, ThemeControl],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.scss',
})
export class PublicLayout {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly portalsTrigger = viewChild<ElementRef<HTMLButtonElement>>('portalsTrigger');
  protected readonly portalsOpen = signal(false);

  protected readonly links = [
    { href: '#sports', label: 'Sports' }, { href: '#facilities', label: 'Facilities' },
    { href: '#membership', label: 'Membership' }, { href: '#coaches', label: 'Coaches' },
    { href: '#events', label: 'Events' }, { href: '#purpose', label: 'Our Purpose' },
  ];

  protected readonly portalLinks = [
    { route: '/member', label: 'Member portal', hint: 'Sessions & bookings' },
    { route: '/admin', label: 'Admin portal', hint: 'Club operations' },
    { route: '/super-admin', label: 'Super Admin portal', hint: 'Governance & audit' },
  ];

  protected togglePortals(): void {
    this.portalsOpen.update(open => !open);
  }

  protected closePortals(restoreFocus = false): void {
    if (!this.portalsOpen()) return;
    this.portalsOpen.set(false);
    if (restoreFocus) this.portalsTrigger()?.nativeElement.focus();
  }

  @HostListener('document:click', ['$event'])
  protected onDocumentClick(event: MouseEvent): void {
    if (!this.portalsOpen()) return;
    const dropdown = this.host.querySelector('.nav-dropdown');
    if (dropdown && event.target instanceof Node && !dropdown.contains(event.target)) {
      this.portalsOpen.set(false);
    }
  }
}
