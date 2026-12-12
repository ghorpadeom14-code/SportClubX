import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';

export interface ChartPoint {
  readonly id: string;
  readonly label: string;
  readonly value: number;
}

export interface DashboardChartModel {
  readonly title: string;
  readonly description?: string;
  readonly kind: 'line' | 'bar' | 'donut';
  readonly points: readonly ChartPoint[];
  readonly unit?: string;
  readonly empty?: string;
}

const palette = ['var(--accent-ink)', 'var(--ink-muted)', 'var(--warning)', 'var(--ink)'];

@Component({
  selector: 'scx-dashboard-chart',
  imports: [DecimalPipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './dashboard-chart.html',
  styleUrl: './dashboard-chart.scss',
})
export class DashboardChart {
  readonly chart = input.required<DashboardChartModel>();

  protected readonly points = computed(() => {
    const chart = this.chart();
    return chart.points.filter(point => Number.isFinite(point.value) && (chart.kind === 'line' || point.value >= 0));
  });

  private readonly range = computed(() => {
    const values = this.points().map(point => point.value);
    return { high: Math.max(0, ...values), low: Math.min(0, ...values) };
  });

  protected readonly maximum = computed(() => this.range().high || 1);
  protected readonly total = computed(() => this.points().reduce((sum, point) => sum + point.value, 0));
  protected readonly markers = computed(() => {
    const points = this.points();
    const { high, low } = this.range();
    const span = high - low;
    return points.map(({ id, value }, index) => ({
      id,
      x: points.length === 1 ? 160 : 10 + index * 300 / (points.length - 1),
      y: span ? 96 - (value - low) * 82 / span : 96,
    }));
  });

  protected readonly line = computed(() => this.markers().map(marker => marker.x + ',' + marker.y).join(' '));
  protected readonly colors = palette;
  protected readonly ring = computed(() => {
    const total = this.total();
    if (!total) return '';
    let end = 0;
    return 'conic-gradient(' + this.points().map((point, index) => {
      const start = end;
      end += point.value / total * 100;
      return palette[index % palette.length] + ' ' + start + '% ' + end + '%';
    }).join(', ') + ')';
  });
}
