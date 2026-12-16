import { ChangeDetectionStrategy, Component, ElementRef, input, output, viewChild } from '@angular/core';
import { Icon } from './icon';

let nextDescriptionId = 0;

@Component({
  selector: 'scx-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <dialog #panel [class.drawer]="drawer()" [attr.aria-label]="title()"
      [attr.aria-describedby]="description() ? descriptionId : null"
      (click)="onBackdropClick($event)" (cancel)="handleCancel($event)" (close)="handleClose()">
      <header>
        <h2>{{ title() }}</h2>
        <button type="button" class="icon-button" (click)="close()" aria-label="Close dialog" autofocus>
          <scx-icon name="close" />
        </button>
      </header>
      <div class="dialog-content">
        @if (description()) { <p class="muted" [id]="descriptionId">{{ description() }}</p> }
        <ng-content />
      </div>
    </dialog>
  `,
  styles: [`
    dialog {
      width: min(30rem, 100% - 2rem);
      max-height: calc(100dvh - 2rem);
      padding: 0;
      display: grid;
      grid-template-rows: auto minmax(0, 1fr);
      overflow: hidden;
      color: var(--ink);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      box-shadow: var(--elevation-shadow);
      opacity: 0;
      transform: translateY(.65rem) scale(.985);
      transition: opacity var(--motion-duration-standard) var(--motion-ease),
        transform var(--motion-duration-standard) var(--motion-ease),
        display var(--motion-duration-standard) allow-discrete,
        overlay var(--motion-duration-standard) allow-discrete;
    }
    dialog:not([open]) { display: none; }
    dialog[open] { opacity: 1; transform: translateY(0) scale(1); }
    @starting-style { dialog[open] { opacity: 0; transform: translateY(.65rem) scale(.985); } }
    dialog::backdrop {
      background: rgb(9 25 24 / 0%);
      backdrop-filter: blur(0px);
      transition: background-color var(--motion-duration-standard) var(--motion-ease),
        backdrop-filter var(--motion-duration-standard) var(--motion-ease),
        display var(--motion-duration-standard) allow-discrete,
        overlay var(--motion-duration-standard) allow-discrete;
    }
    dialog[open]::backdrop { background: rgb(9 25 24 / 68%); backdrop-filter: blur(3px); }
    @starting-style { dialog[open]::backdrop { background: rgb(9 25 24 / 0%); backdrop-filter: blur(0px); } }
    dialog.drawer {
      margin: .6rem .6rem auto auto;
      transform: translateX(1.25rem);
    }
    dialog.drawer[open] { transform: translateX(0); }
    @starting-style { dialog.drawer[open] { opacity: 0; transform: translateX(1.25rem); } }
    @media (prefers-reduced-motion: reduce) {
      dialog, dialog::backdrop, dialog.drawer { transition: none; transform: none; }
    }
    header { display: flex; gap: 1rem; justify-content: space-between; align-items: center; padding: 1rem 1.25rem; border-bottom: 1px solid var(--border); }
    h2 { font-size: 1.15rem; }
    .dialog-content { padding: 1.25rem; overflow-y: auto; overscroll-behavior: contain; }
  `],
})
export class Dialog {
  readonly title = input.required<string>();
  readonly drawer = input(false);
  readonly description = input('');
  readonly dismissOnBackdrop = input(true);
  readonly allowClose = input<() => boolean>();
  protected readonly descriptionId = 'dialog-description-' + ++nextDescriptionId;
  readonly closed = output();
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');
  private previousFocus: HTMLElement | null = null;

  open(): void {
    const panel = this.panel().nativeElement;
    if (!panel.open) {
      this.previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
      panel.showModal();
    }
  }

  close(): void {
    const panel = this.panel().nativeElement;
    if (panel.open && (this.allowClose()?.() ?? true)) panel.close();
  }

  protected handleCancel(event: Event): void {
    if (this.allowClose()?.() === false) event.preventDefault();
  }
  protected onBackdropClick(event: MouseEvent): void {
    if (this.dismissOnBackdrop() && event.target === this.panel().nativeElement) this.close();
  }

  protected handleClose(): void {
    if (!this.panel().nativeElement.open) {
      this.closed.emit();
      if (this.previousFocus?.isConnected && document.activeElement === document.body) {
        this.previousFocus.focus();
      }
      this.previousFocus = null;
    }
  }
}
