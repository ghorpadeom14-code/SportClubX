import type { PortalPreview } from '../../layouts/portal-previews';
import type { DashboardChartModel } from '../../shared/ui/dashboard-chart';
import type { DashboardMetric } from '../../shared/ui/stat-card';
import { adminSections, demoAdmin } from '../../data-access/demo/demo-club-data';
import type { AdminKind } from '../../data-access/demo/demo-club-data';
import type { AdminDemoStore } from '../../data-access/demo/demo-club-store';

export function adminDashboard(store: AdminDemoStore) {
  const members = store.members();
  const registrations = [...members].sort((a, b) => b.registeredAt.localeCompare(a.registeredAt));
  const sports = store.sports();
  const active = (kind: AdminKind) => store.records(kind).filter(record => record.status === 'Active').length;
  const memberships = members.filter(member => store.membershipStatus(member) === 'Active').length;
  const metrics: DashboardMetric[] = [
    { label: 'Registered members', icon: 'team', detail: active('members') + ' active accounts', reading: { state: 'ready', value: members.length } },
    { label: 'Active memberships', icon: 'award', detail: 'Active plans on active accounts', reading: { state: 'ready', value: memberships } },
    { label: 'Sports offered', icon: 'court', detail: sports.length + ' in the directory', reading: { state: 'ready', value: active('sports') } },
    { label: 'Active coaches', icon: 'team', detail: store.records('coaches').length + ' coach profiles', reading: { state: 'ready', value: active('coaches') } },
    { label: 'Available facilities', icon: 'mapPin', detail: 'Active facilities in this demo', reading: { state: 'ready', value: active('facilities') } },
    { label: 'Active staff', icon: 'card', detail: store.records('staff').length + ' staff records', reading: { state: 'ready', value: active('staff') } },
  ];
  const expiryAlerts = members.filter(member => member.status === 'Active' && member.membership === 'Expired');
  const inactiveFacilities = store.records('facilities').filter(facility => facility.status === 'Inactive');
  const membershipChart: DashboardChartModel = {
    title: 'Membership status', kind: 'donut', description: 'Plan status across the demo roster.',
    points: ['Active', 'Expired', 'Paused', 'None'].map(label => ({
      id: label, label: label === 'None' ? 'No plan' : label,
      value: members.filter(member => store.membershipStatus(member) === label).length,
    })),
  };
  const sportsChart: DashboardChartModel = {
    title: 'Sports enrolment', kind: 'bar', description: 'Active members enrolled in each demo sport.',
    points: sports.filter(sport => sport.status === 'Active').map(sport => ({ id: sport.id, label: sport.name, value: store.enrolmentCount(sport.id) })),
  };
  const config: PortalPreview = {
    title: 'Admin portal', section: 'Club operations',
    headline: 'Welcome, ' + demoAdmin.name + '.',
    description: 'Manage the sample club roster and keep sports, people and facilities in sync.',
    summaryTitle: 'Club operations at a glance',
    items: adminSections.map(section => ({ ...section, description: '' })),
    metrics,
    activity: [
      { title: 'Recent member registrations', icon: 'team', empty: 'Add a demo member to get started.', entries: registrations.slice(0, 4).map(member => ({
        id: member.id, title: member.name, detail: member.id, timestamp: member.registeredAt,
      })) },
      { title: 'Upcoming operations', icon: 'calendar', empty: 'No upcoming sample operations.', entries: store.upcoming().map(operation => ({
        id: operation.id, title: operation.title, timestamp: operation.startsAt, detail: operation.participants + ' sample participants',
      })) },
    ],
    updates: [
      { title: 'Recent administrative actions', icon: 'clock', empty: 'Demo changes will appear here.', entries: store.data().activity.slice(0, 6).map(log => ({
        id: log.id, title: log.title, timestamp: log.at,
      })) },
      { title: 'Records needing attention', icon: 'info', empty: 'There are no membership or facility alerts.', entries: [
        ...expiryAlerts.map(member => ({ id: member.id, title: member.name + ' has an expired sample membership' })),
        ...inactiveFacilities.map(facility => ({ id: facility.id, title: facility.name + ' is unavailable' })),
      ] },
    ],
    quickActions: [
      { section: 'members', label: 'Manage members' },
      { section: 'sports', label: 'Review sports' },
      { section: 'facilities', label: 'Manage facilities' },
    ],
  };
  return { config, charts: [membershipChart, sportsChart] };
}
