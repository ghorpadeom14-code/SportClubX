import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { BrandLogo } from '../../ui/brand-logo';
import { Icon } from '../../ui/icon';
import { ThemeControl } from '../../ui/theme-control';

@Component({
  selector: 'scx-route-shell',
  imports: [RouterLink, BrandLogo, Icon, ThemeControl],
  template: `
    <header class="container">
      <a routerLink="/" aria-label="SportClubX home"><scx-brand /></a>
      <scx-theme-control />
    </header>
    <main class="container" id="main-content" tabindex="-1">
      <h1 class="display-title">{{ heading() }}</h1>
      <p class="muted">{{ description() }}</p>
      <a routerLink="/" class="button button--primary">Back to the club <scx-icon name="arrow" /></a>
    </main>
  `,
  styles: [`
    header { min-height: 74px; display: flex; justify-content: space-between; gap: 1rem; align-items: center; }
    header a { display: flex; }
    main { padding-block: 3rem; }
    p { margin-block: .75rem 1.3rem; }
  `],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteShell {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
