import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../shared/ui/icon';
import { SportPreview } from './public-preview';

@Component({
  selector: 'scx-sport-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel">
      <div class="picture">
        <img [src]="sport().media.poster" [alt]="sport().media.posterAlt" width="760" height="500" loading="lazy" decoding="async">
        <span class="type-badge">{{ sport().type }}</span>
      </div>
      <div class="card-body">
        <div class="card-copy">
          <h3>{{ sport().media.name }}</h3>
          <p class="muted">{{ sport().tagline }}</p>
          <p class="surface-note"><scx-icon name="mapPin" /> {{ sport().surface }}</p>
        </div>
        <div class="card-actions">
          <button type="button" class="button button--outline button--small"
            [attr.aria-label]="'Explore ' + sport().media.name" (click)="inspect.emit(sport())">
            Explore <scx-icon name="diagonal" />
          </button>
          <button type="button" class="button button--primary button--small"
            [attr.aria-label]="'Play ' + sport().media.name + ' preview'" (click)="play.emit(sport())">
            <scx-icon name="play" /> Play
          </button>
        </div>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    article {
      height: 100%; display: flex; flex-direction: column; overflow: hidden;
      transition: box-shadow var(--motion-duration-standard) var(--motion-ease),
        border-color var(--motion-duration-standard) var(--motion-ease),
        transform var(--motion-duration-standard) var(--motion-ease);
    }
    .picture { position: relative; overflow: hidden; aspect-ratio: 1.53; background: var(--surface-muted); }
    img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform var(--motion-duration-standard) var(--motion-ease); }
    .type-badge {
      position: absolute; inset: .75rem auto auto .75rem;
      padding: .24rem .6rem; border-radius: 999px;
      background: rgb(9 25 24 / 78%); color: var(--mist-white);
      border: 1px solid rgb(220 239 232 / 24%);
      font-size: .68rem; font-weight: 750; letter-spacing: .04em; text-transform: uppercase;
    }
    .card-body { flex: 1; display: flex; flex-direction: column; justify-content: space-between; gap: 1rem; padding: clamp(.95rem, 2vw, 1.4rem); }
    h3 { font: 700 clamp(1.8rem, 3vw, 2.55rem) / 1 var(--font-display); text-transform: uppercase; }
    .card-copy > p { font-size: .85rem; margin-top: .45rem; }
    .surface-note { display: inline-flex; align-items: center; gap: .38rem; color: var(--ink-muted); font-size: .76rem; font-weight: 650; }
    .surface-note scx-icon { color: var(--accent-ink); }
    .card-actions { display: flex; flex-wrap: wrap; gap: .5rem; }
    .card-actions .button { flex: 1 1 6.5rem; }
    article:focus-within { box-shadow: var(--elevation-shadow); border-color: var(--accent-ink); }
    @media (hover: hover) and (pointer: fine) {
      article:hover { box-shadow: var(--elevation-shadow); border-color: var(--accent-ink); transform: translateY(-2px); }
      article:hover img { transform: scale(1.045); }
    }
    @media (prefers-reduced-motion: reduce) {
      article:hover { transform: none; }
      img { transform: none !important; }
    }
  `],
})
export class SportCard {
  readonly sport = input.required<SportPreview>();
  readonly inspect = output<SportPreview>();
  readonly play = output<SportPreview>();
}
