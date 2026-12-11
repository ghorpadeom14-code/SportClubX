import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../shared/ui/icon';

export interface EditorialPreview {
  readonly id: string;
  readonly label: string;
  readonly title: string;
  readonly description: string;
  readonly image: string;
  readonly alt: string;
  readonly link: string;
  readonly action: string;
  readonly reverse?: boolean;
}

@Component({
  selector: 'scx-editorial-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [id]="preview().id" [class.reverse]="preview().reverse">
      <img [src]="preview().image" [alt]="preview().alt" width="1150" height="750" loading="lazy" decoding="async">
      <div>
        <p class="kicker">{{ preview().label }}</p>
        <h2 class="display-title">{{ preview().title }}</h2>
        <p class="muted">{{ preview().description }}</p>
        <a class="text-link" [href]="preview().link">{{ preview().action }} <scx-icon name="arrow" /></a>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; }
    article { display: grid; grid-template-columns: 1.18fr .82fr; gap: clamp(1rem, 6vw, 6rem); align-items: center; }
    article.reverse { grid-template-columns: .82fr 1.18fr; }
    .reverse img { grid-column: 2; grid-row: 1; }
    .reverse div { grid-column: 1; grid-row: 1; }
    img { width: 100%; height: auto; aspect-ratio: 1.55; object-fit: cover; border-radius: var(--radius-lg); background: var(--surface-muted); }
    h2 { margin: .55rem 0 .85rem; }
    a { margin-top: .6rem; }
    @media (max-width: 720px) {
      article, article.reverse { grid-template-columns: 1fr; gap: 1.2rem; }
      .reverse img, .reverse div { grid-column: auto; grid-row: auto; }
    }
  `],
})
export class EditorialCard {
  readonly preview = input.required<EditorialPreview>();
}
