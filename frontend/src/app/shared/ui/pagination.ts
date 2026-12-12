import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';

@Component({
  selector: 'scx-pagination',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (pages() > 1) {
      <nav [attr.aria-label]="label()">
        <button type="button" class="button button--outline button--small" [attr.aria-disabled]="page() === 1"
          (click)="move(-1)">Previous</button>
        <span>Page {{ page() }} of {{ pages() }}</span>
        <button type="button" class="button button--outline button--small" [attr.aria-disabled]="page() === pages()"
          (click)="move(1)">Next</button>
      </nav>
    }
  `,
  styles: [`
    nav { display: flex; align-items: center; flex-wrap: wrap; gap: .35rem .6rem; }
    span { color: var(--ink-muted); font-size: .78rem; font-variant-numeric: tabular-nums; }
  `],
})
export class Pagination {
  readonly label = input('Results pages');
  readonly page = input.required<number>();
  readonly pages = input.required<number>();
  readonly pageChange = output<number>();

  protected move(delta: number): void {
    const page = this.page() + delta;
    if (page >= 1 && page <= this.pages()) this.pageChange.emit(page);
  }
}
