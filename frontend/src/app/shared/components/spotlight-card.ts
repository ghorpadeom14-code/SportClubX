import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { Spotlight } from '../motion/spotlight';

@Component({
  selector: 'article[scxSpotlightCard]',
  hostDirectives: [Spotlight],
  template: '<ng-content />',
  styleUrl: './spotlight-card.scss',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    'class': 'catalogue-spotlight',
    '[style.--spotlight-size.px]': 'size()',
    '[style.--spotlight-strength]': 'strength()',
  },
})
export class SpotlightCardComponent {
  /** Spotlight radius in pixels and centre intensity as a fraction. */
  readonly radius = input(156);
  readonly intensity = input(.29);
  protected readonly size = computed(() => Number.isFinite(this.radius()) ? Math.max(1, this.radius()) : 156);
  protected readonly strength = computed(() => Number.isFinite(this.intensity())
    ? Math.min(1, Math.max(0, this.intensity())) * 100 + '%' : '29%');
}
