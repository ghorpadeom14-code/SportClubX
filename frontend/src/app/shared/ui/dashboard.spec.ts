import { TestBed } from '@angular/core/testing';
import { DashboardChart } from './dashboard-chart';
import { DashboardFeed } from './dashboard-feed';
import { DashboardMetric, StatCard } from './stat-card';

describe('dashboard widgets', () => {
  it('distinguishes zero measurements from loading and unavailable KPIs', () => {
    const fixture = TestBed.createComponent(StatCard);
    const metric: DashboardMetric = { label: 'Capacity', icon: 'court', detail: 'Space available.' };
    const show = (reading: DashboardMetric['reading']) => {
      fixture.componentRef.setInput('metric', { ...metric, reading });
      fixture.detectChanges();
    };
    const host = fixture.nativeElement as HTMLElement;
    show({ state: 'unavailable' });
    expect(host.textContent).toContain('Unavailable');
    expect(host.querySelector('strong')).toBeNull();

    show({ state: 'loading' });
    expect(host.querySelector('[role="status"]')?.textContent).toContain('Loading capacity');
    expect(host.querySelector('.skeleton')?.getAttribute('aria-hidden')).toBe('true');

    show({ state: 'ready', value: 0, unit: 'spaces', comparison: { label: 'vs. prior week', trend: 'down' } });
    expect(host.querySelector('strong')?.textContent).toBe('0');
    expect(host.querySelector('.unit')?.textContent).toBe('spaces');
    expect(host.querySelector('.comparison')?.textContent).toContain('vs. prior week');
    expect(host.querySelector('.comparison .sr-only')?.textContent).toBe('Down.');
  });

  it('provides readable chart values and handles unavailable series', () => {
    const fixture = TestBed.createComponent(DashboardChart);
    const host = fixture.nativeElement as HTMLElement;
    const points = [{ id: 'a', label: 'Sports', value: 2 }, { id: 'b', label: 'Membership tiers', value: 4 }];
    const show = (kind: 'line' | 'bar' | 'donut', series = points) => {
      fixture.componentRef.setInput('chart', { title: 'Example catalogue', kind, points: series, unit: 'cards', empty: 'Catalogue unavailable.' });
      fixture.detectChanges();
    };

    show('line');
    expect(host.querySelector('figure')?.getAttribute('aria-label')).toBe('Example catalogue');
    expect(host.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    expect(host.querySelector('polyline')?.getAttribute('points')).toBe('10,55 310,14');
    expect(Array.from(host.querySelectorAll('dd'), cell => cell.textContent?.trim().replace(/\s+/g, ' '))).toEqual(['2 cards', '4 cards']);

    show('bar');
    expect(host.querySelector<HTMLElement>('.track span')?.style.inlineSize).toBe('50%');
    show('donut');
    expect(host.querySelector('.ring')?.textContent?.trim()).toBe('6');
    expect(host.querySelectorAll('.key')).toHaveLength(2);

    show('line', []);
    expect(host.querySelector('.chart-empty')?.textContent).toBe('Catalogue unavailable.');
    expect(host.querySelector('svg')).toBeNull();
  });

  it('keeps timestamp, status and disclosure information on feed entries', () => {
    const fixture = TestBed.createComponent(DashboardFeed);
    const feed = { title: 'Important alerts', icon: 'bell', empty: 'Alerts unavailable.' };
    fixture.componentRef.setInput('feed', feed);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('.empty')?.textContent).toBe('Alerts unavailable.');

    const timestamp = '2026-04-02T11:30:00Z';
    fixture.componentRef.setInput('feed', {
      ...feed, entries: [{ id: 'example', title: 'Test entry', detail: 'Example detail', timestamp, status: { label: 'Review', tone: 'warning' } }],
    });
    fixture.detectChanges();
    expect(host.querySelector('details summary')?.textContent).toBe('Test entry');
    expect(host.querySelector('time')?.getAttribute('datetime')).toBe(timestamp);
    expect(host.querySelector('time')?.textContent?.replace(/\s+/g, ' ')).toContain('5:00:00 PM');
    expect(host.querySelector('.status-badge--warning')?.textContent).toBe('Review');
  });
});
