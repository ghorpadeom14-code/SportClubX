import { ChangeDetectionStrategy, Component, Injectable, inject, signal } from '@angular/core';
import { Icon, IconName } from './icon';
import type { NoticeTone } from './notice';

export interface ToastItem {
  readonly id: number;
  readonly message: string;
  readonly tone: NoticeTone;
}

const iconByTone: Record<NoticeTone, IconName> = {
  info: 'info',
  success: 'check',
  warning: 'info',
  danger: 'info',
};

@Injectable({ providedIn: 'root' })
export class ToastService {
  private nextId = 0;
  private readonly timers = new Map<number, ReturnType<typeof setTimeout>>();
  private readonly timed = new Set<number>();
  readonly items = signal<readonly ToastItem[]>([]);

  show(message: string, tone: NoticeTone = 'info', durationMs = 4500): number {
    const id = ++this.nextId;
    const current = this.items();
    for (const item of current.slice(0, -2)) this.clearDuration(item.id);
    this.items.set([...current.slice(-2), { id, message, tone }]);
    if (durationMs > 0) {
      this.timed.add(id);
      this.scheduleDismiss(id, durationMs);
    }
    return id;
  }

  dismiss(id: number): void {
    this.clearDuration(id);
    this.items.update(current => current.filter(item => item.id !== id));
  }

  pause(id: number): void {
    this.clearTimer(id);
  }

  resume(id: number, durationMs = 2500): void {
    if (this.timed.has(id)) this.scheduleDismiss(id, durationMs);
  }

  private clearDuration(id: number): void {
    this.timed.delete(id);
    this.clearTimer(id);
  }

  private scheduleDismiss(id: number, durationMs: number): void {
    this.clearTimer(id);
    this.timers.set(id, setTimeout(() => this.dismiss(id), durationMs));
  }

  private clearTimer(id: number): void {
    const timer = this.timers.get(id);
    if (timer !== undefined) {
      clearTimeout(timer);
      this.timers.delete(id);
    }
  }
}

@Component({
  selector: 'scx-toast-region',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (toast.items().length) {
      <section class="toast-region" aria-label="Notifications" aria-live="polite">
        @for (item of toast.items(); track item.id) {
          <div #notification class="toast panel" [attr.data-tone]="item.tone" role="status"
            (mouseenter)="toast.pause(item.id)" (mouseleave)="resumeWhenIdle(item.id, notification)"
            (focusin)="toast.pause(item.id)" (focusout)="resumeWhenIdle(item.id, notification)"
            (keydown.escape)="toast.dismiss(item.id)">
            <scx-icon class="tone-icon" [name]="iconFor(item.tone)" />
            <p>{{ item.message }}</p>
            <button type="button" class="icon-button" aria-label="Dismiss notification" (click)="toast.dismiss(item.id)">
              <scx-icon name="close" />
            </button>
          </div>
        }
      </section>
    }
  `,
  styles: [`
    .toast-region {
      position: fixed;
      z-index: 40;
      inset: auto 1rem 1rem auto;
      display: grid;
      gap: .5rem;
      width: min(24rem, calc(100vw - 2rem));
      pointer-events: none;
    }
    .toast {
      pointer-events: auto;
      display: flex;
      align-items: center;
      gap: .65rem;
      padding: .55rem .55rem .55rem .85rem;
      box-shadow: var(--elevation-shadow);
      border-inline-start: 3px solid var(--accent-ink);
      animation: toast-in var(--motion-duration-standard) var(--motion-ease);
    }
    .toast[data-tone='success'] { border-inline-start-color: var(--success); }
    .toast[data-tone='warning'] { border-inline-start-color: var(--warning); }
    .toast[data-tone='danger'] { border-inline-start-color: var(--danger); }
    .tone-icon { color: var(--accent-ink); }
    .toast[data-tone='success'] .tone-icon { color: var(--success); }
    .toast[data-tone='warning'] .tone-icon { color: var(--warning); }
    .toast[data-tone='danger'] .tone-icon { color: var(--danger); }
    p { flex: 1; font-size: .82rem; font-weight: 600; }
    .icon-button { border-color: transparent; }
    @keyframes toast-in { from { opacity: 0; transform: translateY(.5rem); } }
    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `],
})
export class ToastRegion {
  protected readonly toast = inject(ToastService);

  protected resumeWhenIdle(id: number, element: HTMLElement): void {
    queueMicrotask(() => {
      if (!element.matches(':hover, :focus-within')) this.toast.resume(id);
    });
  }

  protected iconFor(tone: NoticeTone): IconName {
    return iconByTone[tone];
  }
}
