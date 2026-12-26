import { ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, computed, inject, input, signal, viewChild } from '@angular/core';
import { NgTemplateOutlet } from '@angular/common';
import { CATALOGUE_MODE } from '../data-access/catalogue-mode';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { DemoSession } from '../core/auth/demo-session';
import { AuthSession } from '../core/auth/auth-session';
import { FRONTEND_ONLY } from '../data-access/api/api-config';
import { MemberProfilePage } from '../features/member/member-profile-page';
import { MemberProfileStore } from '../features/member/member-profile-store';
import { createDemoDashboard } from '../features/member/demo-dashboard';
import { LiveCoaches } from '../features/admin/live-coaches';
import { LiveAdminDashboard } from '../features/admin/live-admin-dashboard';
import { LiveCatalogueAdmin } from '../features/admin/live-catalogue-admin';
import { LiveMembers } from '../features/admin/live-members';
import { AdminAccess } from '../features/admin/admin-access';
import { DemoActivities } from '../features/member/demo-activities';
import { DemoAccount, DemoInbox } from '../features/member/demo-account';
import { DemoFinance } from '../features/member/demo-finance';
import { MemberDemoStore } from '../features/member/member-demo-store';
import { LiveMemberOverview } from '../features/member/live-member-overview';
import { LiveMemberBookings } from '../features/member/live-member-bookings';
import { LiveMemberEvents } from '../features/member/live-member-events';
import { LiveMemberFinance } from '../features/member/live-member-finance';
import { LiveMemberInbox } from '../features/member/live-member-inbox';
import { LiveAdminOperations } from '../features/admin/live-admin-operations';
import { adminOperationLinks, operationTabs, type OperationSection } from '../features/admin/operations-config';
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
import { PortalKind, portalPreviews, type PortalPreview } from './portal-previews';

const portalGroups = {
  admin: [
    ['Dashboard', ['overview']],
    ['Club Management', ['members', 'sports', 'facilities', 'coaches', 'programs']],
    ['Operations', ['schedule', 'bookings', 'events', 'memberships', 'finance']],
    ['Administration', ['admin-management', 'account', 'settings']],
  ],
  member: [
    ['Dashboard', ['overview']],
    ['My Activities', ['reservations', 'training', 'events', 'attendance', 'sports']],
    ['Membership & Billing', ['membership', 'payments']],
    ['My Account', ['notifications', 'account', 'settings']],
  ],
} as const;

const memberLabels: Record<string, string> = {
  reservations: 'My Bookings', training: 'Training & Sessions', events: 'Events',
  membership: 'My Membership', payments: 'Payments & Invoices',
};

@Component({
  selector: 'scx-portal-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    RouterLink, NgTemplateOutlet, BrandLogo, Dialog, Icon, PreviewState, ThemeControl, PortalProfile,
    DashboardFeed, PortalDashboard, FacilitiesTablePreview, AnalyticsPreview, StaffAccessPreview,
    DemoActivities, DemoAccount, DemoInbox, DemoFinance, MemberProfilePage, LiveCoaches, LiveAdminDashboard, LiveCatalogueAdmin, LiveMembers,
    LiveMemberOverview, LiveMemberBookings, LiveMemberEvents, LiveMemberFinance, LiveMemberInbox,
    LiveAdminOperations, AdminAccess,
  ],
  providers: [MemberProfileStore],
  templateUrl: './portal-shell.html',
  styleUrls: ['./portal-shell.scss', './portal-sidebar.scss'],
})
export class PortalShell {
  readonly portalKind = input.required<PortalKind>();
  private readonly demo = inject(DemoSession);
  private readonly auth = inject(AuthSession);
  private readonly frontendOnly = inject(FRONTEND_ONLY);
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);
  private readonly query = toSignal(this.route.queryParamMap);
  private readonly preview = inject(CATALOGUE_MODE) === 'preview';
  private readonly localSection = signal('overview');
  protected readonly demoActive = computed(() => this.portalKind() === 'member' && this.demo.role() === 'member');
  protected readonly liveMember = computed(() => this.portalKind() === 'member' && !this.frontendOnly &&
    !this.demo.active() && this.auth.user()?.portals.includes('member'));
  protected readonly profileStore = computed(() => this.liveMember() || this.authenticatedAdmin()
    ? this.injector.get(MemberProfileStore) : null);
  protected readonly liveAdmin = computed(() => this.portalKind() === 'admin' && !this.preview);
  protected readonly authenticatedAdmin = computed(() => this.portalKind() === 'admin' && !this.frontendOnly &&
    !this.demo.active() && this.auth.user()?.portals.includes('admin'));
  protected readonly adminManagement = computed(() => this.authenticatedAdmin() &&
    this.auth.user()?.capabilities.includes('admin.manage_access') === true);
  protected readonly deniedAdminManagement = computed(() => this.authenticatedAdmin() &&
    this.query()?.get('section') === 'admin-management' && !this.adminManagement());
  protected readonly showExamples = computed(() => this.preview || this.demoActive());
  private readonly injector = inject(Injector);
  protected readonly collapsed = signal(false);
  protected readonly liveInboxOpen = signal(false);
  protected readonly drawerOpen = signal(false);
  protected readonly demoStore = computed(() => this.demoActive() ? this.injector.get(MemberDemoStore) : null);
  protected readonly demoName = computed(() => this.demoStore()?.data().profile.name ?? '');
  protected readonly demoInitials = computed(() => this.demoName().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase());
  protected readonly config = computed<PortalPreview>(() => {
    const demo = this.demoStore();
    if (demo) return createDemoDashboard(demo);
    const view = portalPreviews[this.portalKind()];
    if (this.authenticatedAdmin()) return { ...view, items: [...view.items, ...adminOperationLinks,
      ...(this.adminManagement() ? [{ id: 'admin-management', label: 'Admin Management', icon: 'shield' as const,
        description: 'Manage access to club administration.' }] : []),
    ] };
    return this.liveMember() ? {
      ...view, items: [...view.items,
        { id: 'notifications', label: 'Notifications', icon: 'bell' as const, description: 'Read club activity updates.' },
        { id: 'attendance', label: 'Attendance', icon: 'check' as const, description: 'Review your event attendance.' },
      ],
    } : view;
  });
  protected readonly navigation = computed(() => {
    const kind = this.portalKind();
    const items = this.config().items;
    if (kind === 'super-admin') return [{ heading: this.config().section, items }];
    const titles = kind === 'member' && !this.demoActive() ? memberLabels : { finance: 'Invoices & Payments' } as Record<string, string>;
    const links = new Map(items.map(item => [item.id, { ...item, label: titles[item.id] ?? item.label }]));
    return portalGroups[kind].map(([heading, ids]) => ({
      heading,
      items: ids.flatMap(id => links.has(id) ? [links.get(id)!] : []),
    })).filter(group => group.items.length);
  });
  protected readonly sectionId = computed(() => {
    if (!this.demoActive() && !this.liveAdmin() && !this.profileStore()) return this.localSection();
    const section = this.query()?.get('section');
    return this.config().items.find(item => item.id === section)?.id ?? 'overview';
  });
  protected readonly selected = computed(() =>
    this.config().items.find(item => item.id === this.sectionId()) ?? this.config().items[0],
  );
  protected readonly operationsSection = computed(() => {
    const section = this.sectionId();
    return this.authenticatedAdmin() && Object.hasOwn(operationTabs, section) ? section as OperationSection : null;
  });
  protected readonly focusTab = signal('activity');

  private readonly workspace = viewChild.required<ElementRef<HTMLElement>>('workspace');
  protected readonly liveOverview = viewChild(LiveMemberOverview);

  protected choose(sectionId: string, moveFocus = false): void {
    if (this.demoActive() || this.liveAdmin() || this.profileStore()) {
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
