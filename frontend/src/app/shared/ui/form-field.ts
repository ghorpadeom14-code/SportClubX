import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'scx-field',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <label [for]="controlId()">{{ label() }}</label>
    <ng-content />
    @if (error()) {
      <p class="error" [id]="controlId() + '-error'">{{ error() }}</p>
    } @else if (hint()) {
      <p class="hint muted" [id]="controlId() + '-hint'">{{ hint() }}</p>
    }
  `,
  styles: [`
    :host { display: grid; gap: .35rem; min-width: 0; }
    label { font-size: .82rem; font-weight: 750; }
    .error, .hint { font-size: .78rem; }
    .error { color: var(--danger); }
  `],
})
export class FormField {
  readonly label = input.required<string>();
  readonly controlId = input.required<string>();
  readonly error = input('');
  readonly hint = input('');
}
