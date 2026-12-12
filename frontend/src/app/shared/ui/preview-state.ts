import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon, IconName } from './icon';

@Component({
  selector: 'scx-preview-state',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel" [class.error]="tone() === 'error'">
      <span class="mark"><scx-icon [name]="icon()" /></span>
      <div>
        <h2>{{ title() }}</h2>
        <p class="muted">{{ description() }}</p>
        <ng-content />
      </div>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .panel { padding: clamp(1rem, 3vw, 2rem); display: flex; align-items: flex-start; gap: 1rem; }
    .mark { display: grid; place-items: center; background: var(--surface-muted); border-radius: .75rem; width: 44px; height: 44px; flex: none; color: var(--accent-ink); }
    .error .mark { color: var(--danger); }
    h2 { font-size: 1.13rem; margin: .1rem 0 .35rem; }
    p { font-size: .9rem; }
  `],
})
export class PreviewState {
  readonly icon = input<IconName>('info');
  readonly tone = input<'empty' | 'error'>('empty');
  readonly title = input.required<string>();
  readonly description = input.required<string>();
}
