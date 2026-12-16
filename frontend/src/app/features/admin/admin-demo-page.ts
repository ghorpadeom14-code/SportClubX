import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { DemoSession } from '../../core/auth/demo-session';
import { BrandLogo } from '../../shared/ui/brand-logo';
import { DashboardChart } from '../../shared/ui/dashboard-chart';
import { DashboardFeed, type DashboardFeedModel } from '../../shared/ui/dashboard-feed';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { ThemeControl } from '../../shared/ui/theme-control';
import { PortalDashboard } from '../../layouts/portal-dashboard';
import { PortalProfile } from '../../layouts/portal-profile';
import { DemoConfirm } from '../member/demo-confirm';
import { AdminEntityPage } from './admin-entity-page';
import { adminDashboard } from './admin-demo-dashboard';
import { adminSections, demoAdmin } from '../../data-access/demo/demo-club-data';
import { AdminDemoStore } from '../../data-access/demo/demo-club-store';

@Component({
  selector: 'scx-admin-demo-page',
  imports: [RouterLink, BrandLogo, Dialog, Icon, ThemeControl, PortalProfile, PortalDashboard, DashboardChart, DashboardFeed, AdminEntityPage, DemoConfirm],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './admin-demo-page.html',
  styleUrls: ['../../layouts/portal-shell.scss', './admin-demo.scss'],
})
export class AdminDemoPage {
  protected readonly store = inject(AdminDemoStore);
  private readonly session = inject(DemoSession);
  private readonly router = inject(Router);
  private readonly query = toSignal(inject(ActivatedRoute).queryParamMap);
  protected readonly sections = adminSections;
  protected readonly identity = demoAdmin;
  protected readonly collapsed = signal(false);
  protected readonly current = computed(() => this.sections.find(item => item.id === this.query()?.get('section')) ?? this.sections[0]);
  protected readonly view = computed(() => adminDashboard(this.store));
  protected readonly inbox = computed<DashboardFeedModel>(() => ({
    title: 'Demo activity', icon: 'bell', empty: 'Actions in this demo will appear here.',
    entries: this.store.data().activity.slice(0, 12).map(log => ({
      id: log.id, title: log.title, timestamp: log.at, status: { label: log.read ? 'Read' : 'New', tone: 'neutral' },
    })),
  }));

  protected navigate(section: string): void {
    void this.router.navigate(['/admin'], { queryParams: section === 'overview' ? {} : { section } });
  }

  protected readonly resetWorkspace = () => { this.store.reset(); return null; };

  protected exit(): void {
    this.session.exit('admin');
    void this.router.navigateByUrl('/', { replaceUrl: true });
  }
}
