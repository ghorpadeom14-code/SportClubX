import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'scx-brand',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (symbol()) {
      <img src="brand/sportclubx-symbol.svg" alt="SportClubX" width="48" height="48">
    } @else {
      <span [class.on-dark]="onDark()">
        <img class="logo-light" src="brand/sportclubx-horizontal.svg" alt="SportClubX" width="175" height="48">
        <img class="logo-dark" src="brand/sportclubx-on-dark.svg" alt="SportClubX" width="175" height="48">
      </span>
    }
  `,
  styles: [`
    :host { display: inline-flex; }
    img { display: block; inline-size: var(--logo-width, 156px); block-size: auto; }
    :host > img { inline-size: var(--logo-width, 42px); }
    .logo-light { display: var(--logo-light-display, block); }
    .logo-dark { display: var(--logo-dark-display, none); }
    .on-dark { --logo-light-display: none; --logo-dark-display: block; }
  `],
})
export class BrandLogo {
  readonly onDark = input(false);
  readonly symbol = input(false);
}
