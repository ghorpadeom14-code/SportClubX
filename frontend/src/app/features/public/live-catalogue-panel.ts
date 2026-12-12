import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { CatalogueState } from '../../shared/ui/catalogue-state';
import type { LiveCatalogueView } from './live-catalogue-data';

@Component({
  selector: 'scx-live-catalogue-panel',
  imports: [CatalogueState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let view = catalogue();
    <scx-catalogue-state [state]="view.feedback()" [empty]="view.empty()" [itemsLabel]="itemsLabel()"
      [emptyTitle]="'No ' + itemsLabel() + ' found'" [emptyDescription]="emptyDescription()">
      <ng-content />
    </scx-catalogue-state>
    <div class="catalogue-actions">
      @if (view.status().kind === 'success') {
        <span class="result-count" role="status">{{ view.resultCount() }} shown</span>
      }
      @if (view.hasPages()) {
        <nav [attr.aria-label]="itemsLabel() + ' pages'">
          <button class="button button--outline button--small" type="button" [attr.aria-disabled]="!view.canGoBack()"
            (click)="view.previous()">Previous</button>
          <span role="status">Page {{ view.pageNumber() }}</span>
          <button class="button button--outline button--small" type="button" [attr.aria-disabled]="!view.canGoNext()"
            (click)="view.next()">Next</button>
        </nav>
      }
      <button class="button button--ghost button--small" type="button" [attr.aria-disabled]="view.busy()"
        (click)="refresh(view)">{{ view.feedback().kind === 'error' ? 'Retry' : 'Refresh' }}</button>
    </div>
  `,
  styles: [`
    .catalogue-actions, nav { display: flex; align-items: center; flex-wrap: wrap; gap: .45rem; }
    .catalogue-actions { margin-top: .55rem; }
    nav span, .result-count { color: var(--ink-muted); font-size: .78rem; }
  `],
})
export class LiveCataloguePanel {
  readonly catalogue = input.required<LiveCatalogueView>();
  readonly itemsLabel = input.required<string>();
  readonly emptyDescription = input('There are no published records in this section.');

  protected refresh(view: LiveCatalogueView): void {
    if (view.busy()) return;
    if (view.feedback().kind === 'error') view.retry();
    else view.refresh();
  }
}
