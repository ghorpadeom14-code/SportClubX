import { ChangeDetectionStrategy, Component, ElementRef, inject, input, output } from '@angular/core';

export interface TabOption { readonly id: string; readonly label: string; }

@Component({
  selector: 'scx-tabs',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div role="tablist" [attr.aria-label]="label()">
      @for (option of options(); track option.id; let index = $index) {
        <button type="button" role="tab" [id]="group() + '-tab-' + option.id"
          [attr.aria-selected]="option.id === selected()" [tabIndex]="option.id === selected() ? 0 : -1"
          [attr.aria-controls]="group() + '-panel-' + option.id"
          (click)="selectedChange.emit(option.id)" (keydown)="navigate($event, index)">
          {{ option.label }}
        </button>
      }
    </div>
  `,
  styles: [`
    div { display: flex; gap: .25rem; flex-wrap: wrap; border-bottom: 1px solid var(--border); }
    button { min-height: 44px; border: none; border-bottom: 2px solid transparent; padding: .5rem .9rem; background: transparent; color: var(--ink-muted); font-size: .84rem; font-weight: 750; }
    button[aria-selected='true'] { color: var(--accent-ink); border-bottom-color: var(--accent-ink); }
    button:hover { color: var(--ink); }
  `],
})
export class Tabs {
  readonly options = input.required<readonly TabOption[]>();
  readonly label = input.required<string>();
  readonly group = input.required<string>();
  readonly selected = input.required<string>();
  readonly selectedChange = output<string>();
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  protected navigate(event: KeyboardEvent, index: number): void {
    const options = this.options();
    let target: number;
    switch (event.key) {
      case 'ArrowRight': target = (index + 1) % options.length; break;
      case 'ArrowLeft': target = (index + options.length - 1) % options.length; break;
      case 'Home': target = 0; break;
      case 'End': target = options.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.selectedChange.emit(options[target].id);
    this.host.nativeElement.querySelectorAll<HTMLButtonElement>('[role="tab"]')[target]?.focus();
  }
}
