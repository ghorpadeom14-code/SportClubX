import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon, IconName } from './icon';

export type NoticeTone = 'info' | 'success' | 'warning' | 'danger';

const iconByTone: Record<NoticeTone, IconName> = {
  info: 'info',
  success: 'check',
  warning: 'info',
  danger: 'info',
};

@Component({
  selector: 'scx-notice',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="panel" [attr.data-tone]="tone()">
      <scx-icon class="tone-icon" [name]="iconName()" />
      <p role="status">{{ message() }}</p>
      <button type="button" class="icon-button" aria-label="Dismiss notice" (click)="dismiss.emit()"><scx-icon name="close" /></button>
    </div>
  `,
  styles: [`
    .panel {
      display: flex;
      align-items: center;
      gap: .6rem;
      padding: .45rem .55rem .45rem .8rem;
      background: var(--surface-muted);
      border-inline-start: 3px solid var(--accent-ink);
    }
    .panel[data-tone='success'] { border-inline-start-color: var(--success); }
    .panel[data-tone='warning'] { border-inline-start-color: var(--warning); }
    .panel[data-tone='danger'] { border-inline-start-color: var(--danger); }
    .tone-icon { color: var(--accent-ink); }
    .panel[data-tone='success'] .tone-icon { color: var(--success); }
    .panel[data-tone='warning'] .tone-icon { color: var(--warning); }
    .panel[data-tone='danger'] .tone-icon { color: var(--danger); }
    p { flex: 1; font-size: .82rem; }
    .icon-button { border-color: transparent; }
  `],
})
export class Notice {
  readonly message = input.required<string>();
  readonly tone = input<NoticeTone>('info');
  readonly dismiss = output();

  protected iconName(): IconName {
    return iconByTone[this.tone()];
  }
}
