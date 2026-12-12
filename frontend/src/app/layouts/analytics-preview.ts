import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { CATALOGUE_MODE } from '../data-access/catalogue-mode';
import { events, plans, sports } from '../features/public/public-preview';
import { DashboardChart, DashboardChartModel } from '../shared/ui/dashboard-chart';

const catalogue = [
  { id: 'sports', label: 'Sports', value: sports.length },
  { id: 'memberships', label: 'Membership tiers', value: plans.length },
  { id: 'events', label: 'Event formats', value: events.length },
];

@Component({
  selector: 'scx-analytics-preview',
  imports: [DashboardChart],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="analytics-preview-title">
      <h2 id="analytics-preview-title">Club analytics preview</h2>
      <p class="muted">Operating metrics require approved club data.
        @if (showExamples) { The chart example uses counts of public preview cards. }</p>
      <div class="charts">
        <scx-dashboard-chart [chart]="revenue" />
        <scx-dashboard-chart [chart]="membership" />
      </div>
      @if (showExamples) {
      <label class="filter example-control">
        Chart view
        <select #view class="control" [value]="mode()" (change)="setMode(view.value)">
          <option value="sections">Cards by section</option>
          <option value="running">Running total in catalogue order</option>
        </select>
      </label>
      <scx-dashboard-chart [chart]="example()" />
      }
    </section>
  `,
  styles: [`
    :host { display: block; }
    section > p { font-size: .88rem; margin-block: .45rem 1rem; }
    .charts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: .75rem; }
    .example-control { inline-size: min(100%, 18rem); margin-block: 1rem .65rem; }
  `],
})
export class AnalyticsPreview {
  protected readonly showExamples = inject(CATALOGUE_MODE) === 'preview';
  protected readonly mode = signal<'sections' | 'running'>('sections');

  protected readonly revenue: DashboardChartModel = {
    title: 'Revenue history', kind: 'line', points: [], empty: 'Approved revenue reports are unavailable in this preview.',
  };

  protected readonly membership: DashboardChartModel = {
    title: 'Membership distribution', kind: 'donut', points: [], empty: 'Enrolment totals by plan are unavailable.',
  };

  protected readonly example = computed<DashboardChartModel>(() => {
    const bySection = this.mode() === 'sections';
    let total = 0;
    return {
      title: bySection ? 'Example catalogue composition' : 'Example catalogue running total',
      description: bySection ? 'Example cards grouped by public catalogue section.' : 'Each point includes the cards in the preceding sections.',
      kind: bySection ? 'donut' : 'line',
      points: bySection ? catalogue : catalogue.map(point => ({ ...point, value: total += point.value })),
      unit: 'cards',
    };
  });

  protected setMode(value: string): void {
    if (value === 'sections' || value === 'running') this.mode.set(value);
  }
}
