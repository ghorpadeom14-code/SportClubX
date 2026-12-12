import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, signal, viewChild } from '@angular/core';
import { Theme, ThemeMode } from '../../core/theme/theme';
import { Icon, IconName } from './icon';

const options: readonly { mode: ThemeMode; label: string; icon: IconName }[] = [
  { mode: 'light', label: 'Light', icon: 'sun' },
  { mode: 'dark', label: 'Dark', icon: 'moon' },
  { mode: 'system', label: 'System', icon: 'display' },
];
let nextId = 0;

@Component({
  selector: 'scx-theme-control',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <button #trigger type="button" class="icon-button tooltip-anchor" aria-label="Color theme" aria-haspopup="menu"
      [attr.popovertarget]="menuId" [attr.aria-controls]="menuId" [attr.aria-expanded]="expanded()"
      [attr.data-tooltip-dismissed]="tooltipDismissed() ? '' : null" (focus)="tooltipDismissed.set(false)"
      (pointerenter)="tooltipDismissed.set(false)" (keydown)="onTriggerKey($event)">
      <scx-icon [name]="selected().icon" />
      <span class="control-tooltip" aria-hidden="true">Color theme</span>
    </button>
    <div #menu [id]="menuId" popover="auto" class="theme-menu" role="menu" aria-label="Color theme"
      (toggle)="onToggle()" (keydown)="onMenuKey($event)">
      @for (option of options; track option.mode) {
        <button type="button" role="menuitemradio" tabindex="-1" [value]="option.mode"
          [attr.aria-checked]="theme.mode() === option.mode" (click)="choose(option.mode)">
          <scx-icon [name]="option.icon" />
          <span>{{ option.label }}</span>
          @if (theme.mode() === option.mode) { <scx-icon class="check" name="check" /> }
        </button>
      }
    </div>
  `,
  styles: [`
    :host { display: inline-flex; }
    :host > button[aria-expanded='true'] { background: var(--hover-surface); border-color: var(--accent-ink); }
    .theme-menu {
      position: fixed;
      inset: auto;
      margin: 0;
      padding: .35rem;
      inline-size: min(12rem, calc(100vw - 1rem));
      max-block-size: calc(100dvh - 1rem);
      overflow: auto;
      color: var(--popover-ink);
      background: var(--popover-surface);
      border: 1px solid var(--popover-border);
      border-radius: var(--radius-md);
      box-shadow: var(--elevation-shadow), 0 4px 12px rgb(9 25 24 / 12%);
      visibility: hidden;
    }
    .theme-menu[data-positioned] { visibility: visible; }
    .theme-menu button {
      inline-size: 100%; min-block-size: 44px; display: grid;
      grid-template-columns: 1.2em 1fr 1.2em; gap: .65rem; align-items: center;
      padding: .5rem .65rem; border: 0; border-radius: var(--radius-sm);
      background: transparent; color: inherit; text-align: start; font-size: .85rem; font-weight: 700;
      transition: background-color var(--motion-duration-fast) var(--motion-ease);
    }
    @media (prefers-reduced-motion: reduce) { .theme-menu button { transition: none; } }
    .theme-menu button[aria-checked='true'] { background: var(--popover-selected); }
    .theme-menu button:hover { background: var(--popover-hover); }
    .theme-menu button:focus-visible { outline: 2px solid var(--popover-focus); outline-offset: -2px; }
    .check { color: var(--popover-accent); }
  `],
})
export class ThemeControl {
  protected readonly theme = inject(Theme);
  protected readonly options = options;
  protected readonly menuId = 'color-theme-' + ++nextId;
  protected readonly expanded = signal(false);
  protected readonly tooltipDismissed = signal(false);
  private readonly trigger = viewChild.required<ElementRef<HTMLButtonElement>>('trigger');
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  private firstFocus: number | null = null;
  private tracking?: AbortController;

  constructor() {
    inject(DestroyRef).onDestroy(() => this.tracking?.abort());
  }

  protected selected() {
    return options.find(option => option.mode === this.theme.mode()) ?? options[2];
  }

  protected onToggle(): void {
    const menu = this.menu().nativeElement;
    const open = menu.matches(':popover-open');
    this.expanded.set(open);
    this.tracking?.abort();

    if (!open) {
      menu.removeAttribute('data-positioned');
      this.firstFocus = null;
      return;
    }

    this.position();
    const index = this.firstFocus ?? options.indexOf(this.selected());
    this.firstFocus = null;
    this.items()[index]?.focus();

    this.tracking = new AbortController();
    const view = menu.ownerDocument.defaultView;
    view?.addEventListener('resize', this.position, { signal: this.tracking.signal });
    view?.addEventListener('scroll', this.position, { capture: true, passive: true, signal: this.tracking.signal });
  }

  protected onTriggerKey(event: KeyboardEvent): void {
    if (event.key === 'Escape') this.tooltipDismissed.set(true);
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
    event.preventDefault();
    const index = event.key === 'ArrowDown' ? 0 : options.length - 1;
    const menu = this.menu().nativeElement;
    if (menu.matches(':popover-open')) {
      this.items()[index]?.focus();
    } else {
      this.firstFocus = index;
      menu.showPopover();
    }
  }

  protected onMenuKey(event: KeyboardEvent): void {
    const items = this.items();
    const active = items.indexOf(this.menu().nativeElement.ownerDocument.activeElement as HTMLButtonElement);
    switch (event.key) {
      case 'Escape':
        event.preventDefault();
        event.stopPropagation();
        this.close();
        return;
      case 'Tab':
        // Continue the page's tab order from the trigger.
        this.close();
        return;
      case 'ArrowDown':
        items[(active + 1) % items.length]?.focus();
        break;
      case 'ArrowUp':
        items[(active - 1 + items.length) % items.length]?.focus();
        break;
      case 'Home':
        items[0]?.focus();
        break;
      case 'End':
        items.at(-1)?.focus();
        break;
      default:
        return;
    }
    event.preventDefault();
  }

  protected choose(mode: ThemeMode): void {
    this.theme.set(mode);
    this.close();
  }

  private items(): HTMLButtonElement[] {
    return Array.from(this.menu().nativeElement.querySelectorAll<HTMLButtonElement>('button'));
  }

  private close(): void {
    this.menu().nativeElement.hidePopover();
    this.trigger().nativeElement.focus();
    this.tooltipDismissed.set(true);
  }

  private readonly position = () => {
    const menu = this.menu().nativeElement;
    if (!menu.matches(':popover-open')) return;
    const anchor = this.trigger().nativeElement.getBoundingClientRect();
    const viewport = menu.ownerDocument.documentElement;
    const gap = 8;
    const left = Math.max(gap, Math.min(anchor.right - menu.offsetWidth, viewport.clientWidth - menu.offsetWidth - gap));
    const below = anchor.bottom + gap;
    const above = anchor.top - menu.offsetHeight - gap;
    const top = below + menu.offsetHeight <= viewport.clientHeight - gap ? below : above;
    menu.style.left = left + 'px';
    menu.style.top = Math.max(gap, top) + 'px';
    menu.setAttribute('data-positioned', '');
  };
}
