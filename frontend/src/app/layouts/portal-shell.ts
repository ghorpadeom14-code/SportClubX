import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { CATALOGUE_MODE } from '../data-access/catalogue-mode';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { DemoSession } from '../core/auth/demo-session';
import { createDemoDashboard } from '../features/member/demo-dashboard';
import { DemoActivities } from '../features/member/demo-activities';
import { DemoAccount, DemoInbox } from '../features/member/demo-account';
import { DemoFinance } from '../features/member/demo-finance';
import { MemberDemoStore } from '../features/member/member-demo-store';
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
    DemoActivities, DemoAccount, DemoInbox, DemoFinance,
  ],
  templateUrl: './portal-shell.html',
  styleUrl: './portal-shell.scss',
})
export class PortalShell {
  readonly portalKind = input.required<PortalKind>();
  private readonly demo = inject(DemoSession);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap);
  private readonly preview = inject(CATALOGUE_MODE) === 'preview';
  private readonly localSection = signal('overview');
  protected readonly demoActive = computed(() => this.portalKind() === 'member' && this.demo.role() === 'member');
  protected readonly showExamples = computed(() => this.preview || this.demoActive());
  private readonly injector = inject(Injector);
  protected readonly collapsed = signal(false);
  protected readonly demoStore = computed(() => this.demoActive() ? this.injector.get(MemberDemoStore) : null);
  protected readonly demoName = computed(() => this.demoStore()?.data().profile.name ?? '');
  protected readonly demoInitials = computed(() => this.demoName().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase());
  protected readonly config = computed(() => {
    const demo = this.demoStore();
    return demo ? createDemoDashboard(demo) : portalPreviews[this.portalKind()];
  });
  protected readonly sectionId = computed(() => {
    if (!this.demoActive()) return this.localSection();
    const section = this.query()?.get('section');
    return this.config().items.find(item => item.id === section)?.id ?? 'overview';
  });
  protected readonly selected = computed(() =>
    this.config().items.find(item => item.id === this.sectionId()) ?? this.config().items[0],
  );
  protected readonly focusTab = signal('activity');

  private readonly workspace = viewChild.required<ElementRef<HTMLElement>>('workspace');

  protected choose(sectionId: string, moveFocus = false): void {
    if (this.demoActive()) {
      void this.router.navigate([], {
        relativeTo: this.route,
        queryParams: { section: sectionId === 'overview' ? null : sectionId },
      }).then(navigated => {
        if (navigated && moveFocus) this.workspace().nativeElement.focus();
      });
      return;
    }
    this.localSection.set(sectionId);
    if (moveFocus) afterNextRender(() => this.workspace().nativeElement.focus(), { injector: this.injector });
  }

  protected exitDemo(): void {
    this.demo.exit();
    void this.router.navigateByUrl('/', { replaceUrl: true });
  }
}
