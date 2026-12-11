import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Parallax } from '../../shared/motion/parallax';
import { Icon } from '../../shared/ui/icon';

export interface CoachProfileSummary {
  readonly role: string;
  readonly experience: string;
  readonly specialization: string;
}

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
  readonly availability?: string;
  readonly amenities?: readonly string[];
  readonly bookingAction?: string;
  readonly bookingLink?: string;
  readonly profile?: CoachProfileSummary;
}

@Component({
  selector: 'scx-editorial-card',
  imports: [RouterLink, Icon, Parallax],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article [id]="preview().id" [class.reverse]="preview().reverse">
      <div class="media-frame" scxParallax [parallaxRange]="16">
        <img [src]="preview().image" [alt]="preview().alt" width="1150" height="750" loading="lazy" decoding="async">
      </div>
      <div class="content">
        <p class="kicker">{{ preview().label }}</p>
        <h2 class="display-title">{{ preview().title }}</h2>
        <p class="muted">{{ preview().description }}</p>

        @if (preview().availability || preview().amenities?.length) {
          <div class="meta-panel panel">
            @if (preview().availability; as status) {
              <p class="availability"><scx-icon name="clock" /> <span>{{ status }}</span></p>
            }
            @if (preview().amenities; as amenities) {
              <ul class="amenities" aria-label="Facility amenities">
                @for (item of amenities; track item) {
                  <li><scx-icon name="check" /> {{ item }}</li>
                }
              </ul>
            }
          </div>
        }

        @if (preview().profile; as profile) {
          <dl class="coach-profile panel">
            <div>
              <dt><scx-icon name="team" /> Profile</dt>
              <dd>{{ profile.role }}</dd>
            </div>
            <div>
              <dt><scx-icon name="award" /> Experience</dt>
              <dd>{{ profile.experience }}</dd>
            </div>
            <div>
              <dt><scx-icon name="court" /> Specialization</dt>
              <dd>{{ profile.specialization }}</dd>
            </div>
          </dl>
        }

        <div class="editorial-actions">
          @if (preview().bookingAction && preview().bookingLink) {
            <a class="button button--outline" [routerLink]="preview().bookingLink">
              {{ preview().bookingAction }} <scx-icon name="diagonal" />
            </a>
          }
          <a class="text-link" [href]="preview().link">{{ preview().action }} <scx-icon name="arrow" /></a>
        </div>
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; }
    article { display: grid; grid-template-columns: 1.15fr .85fr; gap: clamp(1.25rem, 5vw, 5rem); align-items: center; }
    article.reverse { grid-template-columns: .85fr 1.15fr; }
    .reverse .media-frame { grid-column: 2; grid-row: 1; }
    .reverse .content { grid-column: 1; grid-row: 1; }
    .media-frame { overflow: hidden; border-radius: var(--radius-lg); background: var(--surface-muted); transform: translate3d(0, var(--parallax-y, 0px), 0); will-change: transform; }
    img { display: block; width: 100%; height: auto; aspect-ratio: 1.55; object-fit: cover; transition: transform var(--motion-duration-standard) var(--motion-ease); }
    @media (hover: hover) and (pointer: fine) {
      article:hover img { transform: scale(1.03); }
    }
    @media (prefers-reduced-motion: reduce) {
      .media-frame { transform: none !important; will-change: auto; }
      img { transform: none !important; }
    }
    h2 { margin: .55rem 0 .85rem; }
    .meta-panel, .coach-profile { margin-top: 1.1rem; padding: .9rem 1rem; display: grid; gap: .65rem; }
    .availability { display: flex; align-items: center; gap: .45rem; font-size: .8rem; font-weight: 750; color: var(--accent-ink); }
    .amenities { display: flex; flex-wrap: wrap; gap: .45rem .9rem; list-style: none; padding: 0; font-size: .82rem; }
    .amenities li { display: inline-flex; align-items: center; gap: .35rem; }
    .amenities scx-icon { color: var(--accent-ink); }
    .coach-profile { margin-bottom: 0; }
    .coach-profile div { display: grid; gap: .15rem; }
    .coach-profile dt { display: inline-flex; align-items: center; gap: .38rem; font-size: .72rem; font-weight: 800; letter-spacing: .06em; text-transform: uppercase; color: var(--accent-ink); }
    .coach-profile dd { margin: 0; font-size: .86rem; font-weight: 600; }
    .editorial-actions { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem 1.25rem; margin-top: 1.1rem; }
    @media (max-width: 720px) {
      article, article.reverse { grid-template-columns: 1fr; gap: 1.2rem; }
      .reverse .media-frame, .reverse .content { grid-column: auto; grid-row: auto; }
    }
  `],
})
export class EditorialCard {
  readonly preview = input.required<EditorialPreview>();
}
