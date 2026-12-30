import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

export type MetricReading =
  | { readonly state: 'unavailable' | 'loading' }
  | {
    readonly state: 'ready';
    readonly value: number | string;
    readonly unit?: string;
    readonly comparison?: {
      readonly label: string;
      readonly trend?: 'up' | 'down' | 'flat';
    };
  };

export interface DashboardMetric {
  readonly label: string;
  readonly icon: IconName;
  readonly detail: string;
  readonly reading?: MetricReading;
}

@Component({
  selector: 'scx-stat',
  imports: [DecimalPipe, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let item = metric();
    @let reading = item.reading;
    <article class="panel">
      <div class="top"><h3>{{ item.label }}</h3><scx-icon [name]="item.icon" /></div>
      @if (reading?.state === 'ready') {
        <p class="reading">
          <strong>{{ typeof reading.value === 'number' ? (reading.value | number) : reading.value }}</strong>
          @if (reading.unit) { <span class="unit">{{ reading.unit }}</span> }
        </p>
        @if (reading.comparison; as comparison) {
          <p class="comparison status-badge">
            @switch (comparison.trend) {
              @case ('up') { <span aria-hidden="true">↑</span><span class="sr-only">Up.</span> }
              @case ('down') { <span aria-hidden="true">↓</span><span class="sr-only">Down.</span> }
              @case ('flat') { <span aria-hidden="true">↔</span><span class="sr-only">No change.</span> }
            }
            {{ comparison.label }}
          </p>
        }
      } @else if (reading?.state === 'loading') {
        <span class="skeleton media-skeleton" aria-hidden="true"></span>
        <p role="status" class="muted state">Loading {{ item.label.toLowerCase() }}…</p>
      } @else {
        <p class="muted state">Unavailable</p>
      }
      <p class="muted detail">{{ item.detail }}</p>
    </article>
  `,
  styles: [`
    :host { display: block; min-inline-size: 0; }
    article { height: 100%; padding: var(--stat-padding, clamp(.9rem, 2vw, 1.18rem)); overflow-wrap: anywhere; }
    .top { display: flex; gap: .5rem; align-items: flex-start; justify-content: space-between; }
    h3 { font-size: .9rem; }
    scx-icon { flex: none; color: var(--accent-ink); }
    .reading, .state, .skeleton { margin-block: .55rem .25rem; }
    .reading { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: .35rem; }
    strong { font: 700 var(--stat-reading-size, 2.35rem) / 1 var(--font-display); font-variant-numeric: tabular-nums; }
    .unit, .detail { font-size: .8rem; }
    .state { font-size: .92rem; font-weight: 800; }
    .comparison { margin-block: .1rem .35rem; gap: .25rem; }
    .skeleton { display: block; inline-size: 5.5rem; max-inline-size: 100%; block-size: 1.3rem; border-radius: var(--radius-sm); }
  `],
})
export class StatCard {
  readonly metric = input.required<DashboardMetric>();
}
