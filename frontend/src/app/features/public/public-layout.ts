import { ChangeDetectionStrategy, Component, ElementRef, HostListener, computed, inject, signal, viewChild } from '@angular/core';
import { AuthSession } from '../../core/auth/auth-session';
import { DemoSession } from '../../core/auth/demo-session';
import { RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { PillNavComponent } from '../../shared/components/pill-nav';
import { BrandLogo } from '../../shared/ui/brand-logo';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { ThemeControl } from '../../shared/ui/theme-control';

@Component({
  selector: 'scx-public-layout',
  imports: [RouterLink, RouterLinkActive, RouterOutlet, PillNavComponent, BrandLogo, Dialog, Icon, ThemeControl],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './public-layout.html',
  styleUrl: './public-layout.scss',
})
export class PublicLayout {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly portalsTrigger = viewChild<ElementRef<HTMLButtonElement>>('portalsTrigger');
  protected readonly portalsOpen = signal(false);

  protected readonly links = [
    { route: '/', label: 'Home' }, { route: '/sports', label: 'Sports' }, { route: '/facilities', label: 'Facilities' },
    { route: '/memberships', label: 'Memberships' }, { route: '/coaches', label: 'Coaches' },
    { route: '/events', label: 'Events' }, { route: '/about', label: 'About' }, { route: '/contact', label: 'Contact' },
  ];

  protected readonly navItems = this.links.map(link => ({ ...link, value: link.route }));

  private readonly session = inject(AuthSession);
  protected readonly demo = inject(DemoSession);
  protected readonly portalLinks = computed(() => [
    { role: 'member', route: '/member', label: 'Member portal', hint: 'Sessions & bookings' },
    { role: 'admin', route: '/admin', label: 'Admin portal', hint: 'Club operations' },
  ].filter(portal => !this.demo.active() && this.session.user()?.portals.some(role => role === portal.role)));
  protected readonly dashboard = computed(() => this.portalLinks().at(-1));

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
