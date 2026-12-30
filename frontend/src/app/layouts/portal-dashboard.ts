import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, model, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { DashboardChart } from '../shared/ui/dashboard-chart';
import { DashboardFeed } from '../shared/ui/dashboard-feed';
import { Icon } from '../shared/ui/icon';
import { StatCard } from '../shared/ui/stat-card';
import { Tabs } from '../shared/ui/tabs';
import type { PortalPreview } from './portal-previews';

@Component({
  selector: 'scx-portal-dashboard',
  imports: [NgTemplateOutlet, RouterLink, DashboardChart, DashboardFeed, Icon, StatCard, Tabs],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './portal-dashboard.html',
  styleUrl: './portal-dashboard.scss',
  host: { '[class.member-overview]': 'compactMemberOverview()' },
})
export class PortalDashboard {
  readonly showExamples = input(true);
  readonly compactMemberOverview = input(false);
  readonly config = input.required<PortalPreview>();
  readonly navigate = output<string>();
  readonly selectedTab = model('activity');
  protected readonly tabs = [{ id: 'activity', label: 'Recent activity' }, { id: 'updates', label: 'Updates' }];
}
