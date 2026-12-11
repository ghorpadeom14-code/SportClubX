import { ChangeDetectionStrategy, Component, input } from '@angular/core';

@Component({
  selector: 'scx-route-shell',
  template: `
    <h1>{{ heading() }}</h1>
    <p>{{ description() }}</p>
  `,
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RouteShell {
  readonly heading = input.required<string>();
  readonly description = input.required<string>();
}
