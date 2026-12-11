import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

@Component({
  selector: 'scx-stat',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel">
      <div class="top"><h2>{{ label() }}</h2><scx-icon [name]="icon()" /></div>
      <strong aria-label="No data">—</strong>
      <p class="muted">{{ detail() }}</p>
    </article>
  `,
  styles: [`
    article { height: 100%; padding: 1.18rem; }
    .top { display: flex; gap: .5rem; align-items: flex-start; justify-content: space-between; }
    h2 { font-size: .86rem; }
    scx-icon { color: var(--accent-ink); }
    strong { display: block; font: 700 2.6rem / 1.15 var(--font-display); margin-block: .5rem .3rem; }
    p { font-size: .76rem; }
  `],
})
export class StatCard {
  readonly label = input.required<string>();
  readonly icon = input.required<IconName>();
  readonly detail = input.required<string>();
}
