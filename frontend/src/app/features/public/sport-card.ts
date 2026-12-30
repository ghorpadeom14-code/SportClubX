import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SpotlightCardComponent } from '../../shared/components/spotlight-card';
import { ImageFallback } from '../../shared/ui/image-fallback';
import { Icon } from '../../shared/ui/icon';
import type { SportCardModel } from './public-preview';
import { CoachPhoto } from './coach-photo';

@Component({
  selector: 'scx-sport-card',
  imports: [Icon, RouterLink, SpotlightCardComponent, ImageFallback, CoachPhoto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel catalogue-card" scxSpotlightCard>
      <div class="picture">
        @if (sport().photoUrl; as photo) {
          <scx-coach-photo frame="landscape" [src]="photo" [alt]="sport().name" [name]="sport().name" [eager]="priority()" />
        } @else if (sport().media; as media) {
          <img [src]="media.poster" [scxImageFallback]="media.poster" [alt]="media.posterAlt"
            width="760" height="500" [attr.loading]="priority() ? 'eager' : 'lazy'" decoding="async">
        }
        @if (sport().type) { <span class="status-badge type-badge">{{ sport().type }}</span> }
      </div>
      <div class="card-body">
        <div class="card-copy">
          <h3>{{ sport().name }}</h3>
          @if (sport().tagline) { <p class="muted">{{ sport().tagline }}</p> }
          @if (sport().surface) { <p class="surface-note"><scx-icon name="mapPin" /> {{ sport().surface }}</p> }
        </div>
        <div class="card-actions">
          @if (detailPath(); as path) {
            <a [routerLink]="path" class="button button--outline button--small" [attr.aria-label]="'Explore ' + sport().name">
              Explore <scx-icon name="diagonal" />
            </a>
          } @else {
            <button type="button" class="button button--outline button--small"
              [attr.aria-label]="'Explore ' + sport().name" (click)="inspect.emit(sport())">
              Explore <scx-icon name="diagonal" />
            </button>
          }
          @if (!detailPath() && sport().media) {
            <button type="button" class="button button--primary button--small"
              [attr.aria-label]="'Play ' + sport().name + ' preview'" (click)="play.emit(sport())">
              <scx-icon name="play" /> Play
            </button>
          }
        </div>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    article { height: 100%; display: flex; flex-direction: column; overflow: hidden; }
    .picture {
      position: relative; overflow: hidden; aspect-ratio: 16 / 9;
      background: linear-gradient(145deg, var(--graphite-green), var(--midnight-forest));
    }
    .picture::after {
      content: ''; position: absolute; inset: 0; pointer-events: none;
      background: linear-gradient(157deg, rgb(9 25 24 / 32%), transparent 60%);
    }
    img { display: block; width: 100%; height: 100%; object-fit: cover; }
    scx-coach-photo { block-size: 100%; }
    .type-badge {
      position: absolute; inset: .75rem auto auto .75rem; z-index: 1;
      padding: .24rem .6rem;
      background: rgb(9 25 24 / 78%); color: var(--mist-white);
      border: 1px solid rgb(220 239 232 / 24%);
      letter-spacing: .04em; text-transform: uppercase;
    }
    .card-body { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; padding: clamp(.95rem, 2vw, 1.4rem); }
    h3 { font: 700 clamp(1.8rem, 3vw, 2.55rem) / 1 var(--font-display); text-transform: uppercase; }
    .card-copy > p { font-size: .85rem; margin-top: .45rem; }
    .surface-note { display: inline-flex; align-items: center; gap: .38rem; color: var(--ink-muted); font-size: .76rem; font-weight: 650; }
    .surface-note scx-icon { color: var(--accent-ink); }
    .card-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    .card-actions .button { flex: 1 1 6.5rem; }
    @media (max-width: 640px) {
      .picture { aspect-ratio: 2 / 1; }
      .card-body { padding: .75rem; gap: .65rem; }
      h3 { font-size: 1.6rem; }
      .card-copy > p { margin-top: .3rem; }
    }
    article:focus-within { box-shadow: var(--elevation-shadow); border-color: var(--accent-ink); }
  `],
})
export class SportCard {
  readonly detailPath = input<readonly string[]>();
  readonly sport = input.required<SportCardModel>();
  readonly priority = input(false);
  readonly inspect = output<SportCardModel>();
  readonly play = output<SportCardModel>();
}
