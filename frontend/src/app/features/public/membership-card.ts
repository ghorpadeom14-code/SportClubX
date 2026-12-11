import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../../shared/ui/icon';
import { MembershipPreview } from './public-preview';

@Component({
  selector: 'scx-membership-card',
  imports: [RouterLink, Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel" [class.highlight]="plan().featured">
      <h3>{{ plan().name }}</h3>
      <p class="muted">{{ plan().description }}</p>
      <ul>
        @for (benefit of plan().benefits; track benefit) {
          <li><scx-icon name="check" /> {{ benefit }}</li>
        }
      </ul>
      <a routerLink="/auth/register" class="button" [class.button--primary]="plan().featured"
        [class.button--outline]="!plan().featured" [attr.aria-label]="'Preview joining with ' + plan().name">
        Join preview <scx-icon name="arrow" />
      </a>
    </article>
  `,
  styles: [`
    :host { display: block; }
    article { padding: clamp(1.25rem, 3vw, 2rem); height: 100%; display: flex; flex-direction: column; }
    article.highlight { border-color: var(--accent-ink); box-shadow: var(--elevation-shadow); }
    h3 { font: 800 2.65rem / 1 var(--font-display); text-transform: uppercase; }
    p { margin-top: .45rem; }
    ul { display: grid; gap: .7rem; margin-block: 1.45rem; list-style: none; padding: 0; }
    li { display: flex; gap: .5rem; align-items: center; font-size: .86rem; }
    li scx-icon { color: var(--accent-ink); }
    a { margin-top: auto; align-self: flex-start; }
  `],
})
export class MembershipCard {
  readonly plan = input.required<MembershipPreview>();
}
