import { ChangeDetectionStrategy, Component, ElementRef, input, viewChild } from '@angular/core';
import { Icon } from './icon';

@Component({
  selector: 'scx-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <dialog #panel [class.drawer]="drawer()" [attr.aria-label]="title()">
      <header>
        <h2>{{ title() }}</h2>
        <button type="button" class="icon-button" (click)="close()" aria-label="Close dialog" autofocus>
          <scx-icon name="close" />
        </button>
      </header>
      <div class="dialog-content"><ng-content /></div>
    </dialog>
  `,
  styles: [`
    dialog {
      width: min(30rem, 100% - 2rem);
      max-height: calc(100dvh - 2rem);
      padding: 0;
      color: var(--ink);
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: var(--radius-lg);
      box-shadow: var(--elevation-shadow);
      opacity: 0;
      transform: translateY(.8rem);
      transition: opacity var(--motion-duration-standard), transform var(--motion-duration-standard),
        display var(--motion-duration-standard) allow-discrete, overlay var(--motion-duration-standard) allow-discrete;
    }
    dialog[open] { opacity: 1; transform: translateY(0); }
    @starting-style { dialog[open] { opacity: 0; transform: translateY(.8rem); } }
    dialog::backdrop { background: rgb(9 25 24 / 68%); }
    dialog.drawer { margin: .6rem .6rem auto auto; }
    header { display: flex; gap: 1rem; justify-content: space-between; align-items: center; padding: 1rem 1.25rem; border-bottom: 1px solid var(--border); }
    h2 { font-size: 1.15rem; }
    .dialog-content { padding: 1.25rem; }
  `],
})
export class Dialog {
  readonly title = input.required<string>();
  readonly drawer = input(false);
  private readonly panel = viewChild.required<ElementRef<HTMLDialogElement>>('panel');

  open(): void {
    const panel = this.panel().nativeElement;
    if (!panel.open) panel.showModal();
  }

  close(): void {
    const panel = this.panel().nativeElement;
    if (panel.open) panel.close();
  }
}
