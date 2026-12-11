import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/ui/icon';
import { MembershipPreview } from './public-preview';

@Component({
  selector: 'scx-membership-card',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel" [class.highlight]="plan().featured" [class.platinum]="plan().tier === 'platinum'">
      <div class="tier-head">
        <span class="tier-tag" [class.featured-tag]="plan().featured">{{ plan().tierTag }}</span>
        <span class="cadence">{{ plan().cadence }}</span>
      </div>
      <h3>{{ plan().name }}</h3>
      <p class="muted">{{ plan().description }}</p>
      <ul>
        @for (benefit of plan().benefits; track benefit) {
          <li><scx-icon name="check" /> {{ benefit }}</li>
        }
      </ul>
      <a routerLink="/auth/register" class="button"
        [class.button--primary]="plan().featured"
        [class.button--platinum]="plan().tier === 'platinum'"
        [class.button--outline]="!plan().featured && plan().tier !== 'platinum'"
        [attr.aria-label]="'Preview joining with ' + plan().name">
        Join {{ plan().name }} preview <scx-icon name="arrow" />
      </a>
    </article>
  `,
  styles: [`
    :host { display: block; }
    article {
      padding: clamp(1.25rem, 3vw, 2rem); height: 100%; display: flex; flex-direction: column;
      transition: transform var(--motion-duration-standard) var(--motion-ease),
        box-shadow var(--motion-duration-standard) var(--motion-ease),
        border-color var(--motion-duration-standard) var(--motion-ease);
    }
    article.highlight { border-color: var(--accent-ink); box-shadow: var(--elevation-shadow); }
    article.platinum { border-color: var(--ink-muted); }
    @media (hover: hover) and (pointer: fine) {
      article:hover { transform: translateY(-2px); box-shadow: var(--elevation-shadow); }
    }
    @media (prefers-reduced-motion: reduce) { article:hover { transform: none; } }
    .tier-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem; margin-bottom: .75rem; }
    .tier-tag {
      padding: .2rem .6rem; border-radius: 999px; font-size: .7rem; font-weight: 800;
      letter-spacing: .06em; text-transform: uppercase; background: var(--surface-muted); color: var(--accent-ink);
    }
    .tier-tag.featured-tag { background: var(--action); color: var(--action-ink); }
    .cadence { font-size: .72rem; color: var(--ink-muted); font-weight: 600; }
    h3 { font: 800 2.65rem / 1 var(--font-display); text-transform: uppercase; }
    p { margin-top: .45rem; }
    ul { display: grid; gap: .7rem; margin-block: 1.45rem; list-style: none; padding: 0; }
    li { display: flex; gap: .5rem; align-items: center; font-size: .86rem; }
    li scx-icon { color: var(--accent-ink); }
    a { margin-top: auto; align-self: flex-start; }
    .button--platinum { background: var(--ink); color: var(--page); border-color: var(--ink); }
    .button--platinum:hover { opacity: .9; }
  `],
})
export class MembershipCard {
  readonly plan = input.required<MembershipPreview>();
}
