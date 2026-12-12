import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { CATALOGUE_MODE } from '../data-access/catalogue-mode';
import { RouterLink } from '@angular/router';
import { BrandLogo } from '../shared/ui/brand-logo';
import { Dialog } from '../shared/ui/dialog';
import { Icon } from '../shared/ui/icon';
import { PreviewState } from '../shared/ui/preview-state';
import { DashboardFeed } from '../shared/ui/dashboard-feed';
import { ThemeControl } from '../shared/ui/theme-control';
import { AnalyticsPreview } from './analytics-preview';
import { PortalDashboard } from './portal-dashboard';
import { StaffAccessPreview } from './staff-access-preview';
import { FacilitiesTablePreview } from './facilities-table-preview';
import { PortalProfile } from './portal-profile';
import { PortalKind, portalPreviews } from './portal-previews';

@Component({
  selector: 'scx-portal-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, BrandLogo, Dialog, Icon, PreviewState, ThemeControl, PortalProfile,
    DashboardFeed, PortalDashboard, FacilitiesTablePreview, AnalyticsPreview, StaffAccessPreview,
  ],
  templateUrl: './portal-shell.html',
  styleUrl: './portal-shell.scss',
})
export class PortalShell {
  readonly portalKind = input.required<PortalKind>();
  protected readonly showExamples = inject(CATALOGUE_MODE) === 'preview';
  protected readonly config = computed(() => portalPreviews[this.portalKind()]);
  protected readonly sectionId = signal('overview');
  protected readonly selected = computed(() =>
    this.config().items.find(item => item.id === this.sectionId()) ?? this.config().items[0],
  );
  protected readonly focusTab = signal('activity');

  private readonly workspace = viewChild.required<ElementRef<HTMLElement>>('workspace');
  private readonly injector = inject(Injector);

  protected choose(sectionId: string, moveFocus = false): void {
    this.sectionId.set(sectionId);
    if (moveFocus) afterNextRender(() => this.workspace().nativeElement.focus(), { injector: this.injector });
  }
}
