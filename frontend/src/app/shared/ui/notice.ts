import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'scx-notice',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel">
      <scx-icon name="info" />
      <p role="status">{{ message() }}</p>
      <button type="button" class="icon-button" aria-label="Dismiss notice" (click)="dismiss.emit()"><scx-icon name="close" /></button>
    </div>
  `,
  styles: [`
    .panel { display: flex; align-items: center; gap: .6rem; padding: .35rem .55rem .35rem .75rem; background: var(--surface-muted); }
    p { flex: 1; font-size: .82rem; }
    .icon-button { border-color: transparent; }
  `],
})
export class Notice {
  readonly message = input.required<string>();
  readonly dismiss = output();
}
