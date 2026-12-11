import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Theme } from '../../core/theme/theme';
import { Icon } from './icon';

@Component({
  selector: 'scx-theme-control',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label class="icon-button" title="Appearance">
      <scx-icon [name]="theme.mode() === 'dark' ? 'moon' : theme.mode() === 'light' ? 'sun' : 'display'" />
      <select #choice aria-label="Color theme" [value]="theme.mode()" (change)="theme.set(choice.value)">
        <option value="light">Light</option>
        <option value="dark">Dark</option>
        <option value="system">System</option>
      </select>
    </label>
  `,
  styles: [`
    label { position: relative; }
    label:focus-within { outline: 2px solid var(--focus-ring); outline-offset: 3px; }
    select { position: absolute; inset: 0; opacity: 0; width: 100%; cursor: pointer; }
  `],
})
export class ThemeControl {
  protected readonly theme = inject(Theme);
}
