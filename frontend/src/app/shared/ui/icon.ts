import { ChangeDetectionStrategy, Component, input } from '@angular/core';

const paths = {
  arrow: 'M4 12h15m-6-6 6 6-6 6',
  diagonal: 'M6 18 18 6M8 6h10v10',
  chevron: 'm6 9 6 6 6-6',
  menu: 'M4 6h16M4 12h16M4 18h16',
  close: 'm6 6 12 12M18 6 6 18',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M4.9 4.9l1.4 1.4m11.4 11.4 1.4 1.4M19.1 4.9l-1.4 1.4M6.3 17.7l-1.4 1.4M16 12a4 4 0 1 1-8 0 4 4 0 0 1 8 0Z',
  moon: 'M20.9 13.4A8.9 8.9 0 1 1 10.6 3.1a7 7 0 0 0 10.3 10.3Z',
  display: 'M4 4h16v12H4zM8 21h8m-4-5v5',
  play: 'm9 5 11 7-11 7Z',
  pause: 'M9 5v14m6-14v14',
  eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7-10-7-10-7Zm13 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  eyeOff: 'm3 3 18 18M10.6 5.2a10 10 0 0 1 1.4-.2c6 0 10 7 10 7a16 16 0 0 1-2.4 2.8M6.5 6.5C3.6 8.7 2 12 2 12s4 7 10 7a10 10 0 0 0 5.5-1.6',
  bell: 'M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9Zm-8 12a2 2 0 0 0 4 0',
  grid: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM14 14h6v6h-6z',
  calendar: 'M4 6h16v14H4zM8 3v6m8-6v6M4 11h16',
  court: 'M3 5h18v14H3zM12 5v14M3 9h4v6H3m18-6h-4v6h4',
  card: 'M3 6h18v12H3zM3 10h18m-14 4h5',
  chart: 'M4 3v17h17M8 16v-4m5 4V8m5 8V5',
  team: 'M9 13a4 4 0 1 0 0-8 4 4 0 0 0 0 8Zm-7 8a7 5 0 0 1 14 0m2-15a3.5 3.5 0 0 1 0 7m1 4a5 4 0 0 1 3 4',
  shield: 'm12 3 8 3v5c0 5-3 8-8 10-5-2-8-5-8-10V6l8-3Zm-3 9 2 2 4-4',
  check: 'm5 12 4 4L19 6',
  info: 'M12 11v6m0-11h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  search: 'M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16Zm10 2-4.35-4.35',
  mapPin: 'M12 21s-6-5.35-6-10a6 6 0 1 1 12 0c0 4.65-6 10-6 10Zm0-8a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z',
  award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12Zm-3.5-1.2L7 21l5-2.5L17 21l-1.5-7.2',
  clock: 'M12 6v6l4 2m6-2a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
} as const;

export type IconName = keyof typeof paths;

@Component({
  selector: 'scx-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none"
    stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
    <path [attr.d]="paths[name()]" />
  </svg>`,
  styles: [':host { display: inline-flex; inline-size: 1.2em; block-size: 1.2em; flex: none; } svg { inline-size: 100%; block-size: 100%; }'],
})
export class Icon {
  readonly paths = paths;
  readonly name = input.required<IconName>();
}
