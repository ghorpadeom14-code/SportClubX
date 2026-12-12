import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Parallax } from '../../shared/motion/parallax';

export interface EditorialPreview {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly image: string;
  readonly alt: string;
  readonly reverse?: boolean;
}

@Component({
  selector: 'scx-editorial-card',
  imports: [Parallax],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [id]="preview().id" [class.reverse]="preview().reverse">
      <div class="media-frame media-skeleton" scxParallax [parallaxRange]="16">
        <img [src]="preview().image" [alt]="preview().alt" width="1150" height="750" loading="lazy" decoding="async">
      </div>
      <div>
        <p class="kicker">{{ preview().label }}</p>
        <h2 class="display-title">{{ preview().title }}</h2>
        <p class="muted">{{ preview().description }}</p>
        <ng-content />
        <div class="editorial-actions"><ng-content select="[editorial-action]" /></div>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; }
    article { display: grid; grid-template-columns: 1.15fr .85fr; gap: clamp(1.25rem, 5vw, 5rem); align-items: center; }
    article.reverse { grid-template-columns: .85fr 1.15fr; }
    .reverse .media-frame { grid-column: 2; grid-row: 1; }
    .reverse .media-frame + div { grid-column: 1; grid-row: 1; }
    .media-frame { overflow: hidden; border-radius: var(--radius-lg); transform: translate3d(0, var(--parallax-y, 0px), 0); will-change: transform; }
    img { display: block; width: 100%; height: auto; aspect-ratio: 1.55; object-fit: cover; transition: transform var(--motion-duration-standard) var(--motion-ease); }
    @media (hover: hover) and (pointer: fine) { article:hover img { transform: scale(1.03); } }
    @media (prefers-reduced-motion: reduce) {
      .media-frame { transform: none !important; will-change: auto; }
      img { transform: none !important; }
    }
    h2 { margin: .55rem 0 .85rem; }
    .editorial-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.25rem; margin-top: 1.1rem; }
    @media (max-width: 720px) {
      article, article.reverse { grid-template-columns: 1fr; gap: 1.2rem; }
      .reverse .media-frame, .reverse .media-frame + div { grid-column: auto; grid-row: auto; }
    }
  `],
})
export class EditorialCard {
  readonly preview = input.required<EditorialPreview>();
}
