import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../shared/ui/icon';
import { SportPreview } from './public-preview';

@Component({
  selector: 'scx-sport-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel">
      <div class="picture"><img [src]="sport().image" [alt]="sport().alt" width="760" height="500" loading="lazy" decoding="async"></div>
      <div class="card-body">
        <div><h3>{{ sport().name }}</h3><p class="muted">{{ sport().tagline }}</p></div>
        <button type="button" class="icon-button" [attr.aria-label]="'Explore ' + sport().name" (click)="inspect.emit(sport())">
          <scx-icon name="diagonal" />
        </button>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    article { height: 100%; overflow: hidden; transition: box-shadow var(--motion-duration-standard), border-color var(--motion-duration-standard); }
    .picture { overflow: hidden; aspect-ratio: 1.53; background: var(--surface-muted); }
    img { display: block; width: 100%; height: 100%; object-fit: cover; transition: transform var(--motion-duration-standard); }
    .card-body { display: flex; justify-content: space-between; align-items: flex-start; gap: .75rem; padding: clamp(.9rem, 2vw, 1.4rem); }
    h3 { font: 700 clamp(1.8rem, 3vw, 2.7rem) / 1 var(--font-display); text-transform: uppercase; }
    p { font-size: .85rem; margin-top: .45rem; }
    button { border-radius: 50%; color: var(--accent-ink); }
    article:focus-within { box-shadow: var(--elevation-shadow); }
    @media (hover: hover) and (pointer: fine) {
      article:hover { box-shadow: var(--elevation-shadow); }
      article:hover img { transform: scale(1.045); }
    }
    @media (prefers-reduced-motion: reduce) { img { transform: none !important; } }
  `],
})
export class SportCard {
  readonly sport = input.required<SportPreview>();
  readonly inspect = output<SportPreview>();
}
