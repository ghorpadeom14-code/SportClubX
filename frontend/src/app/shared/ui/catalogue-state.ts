import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { PreviewState } from './preview-state';

export type ResultsState = { kind: 'ready' | 'loading' | 'refreshing' } | { kind: 'error'; message: string };

@Component({
  selector: 'scx-catalogue-state',
  imports: [PreviewState],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let current = state();
    @if (current.kind === 'loading') {
      <p role="status" class="muted loading">Loading {{ itemsLabel() }}…</p>
      <div class="panel skeleton" aria-hidden="true">
        <span class="media-skeleton"></span><span class="media-skeleton"></span><span class="media-skeleton"></span>
      </div>
    } @else if (current.kind === 'error') {
      <div role="alert"><scx-preview-state tone="error" title="Couldn't load results" [description]="current.message" /></div>
    } @else if (empty() && current.kind !== 'refreshing') {
      <scx-preview-state icon="search" [title]="emptyTitle()" [description]="emptyDescription()">
        <ng-content select="[empty-action]" />
      </scx-preview-state>
    } @else {
      @if (current.kind === 'refreshing') { <p role="status" class="muted loading">Refreshing {{ itemsLabel() }}…</p> }
      <ng-content />
    }
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .loading { margin-bottom: .45rem; font-size: .85rem; }
    .skeleton { display: grid; gap: .7rem; padding: 1rem; }
    .skeleton span { height: .85rem; max-width: 100%; border-radius: var(--radius-sm); }
    .skeleton span:nth-child(2) { width: 70%; }
    .skeleton span:nth-child(3) { width: 85%; }
  `],
})
export class CatalogueState {
  readonly state = input<ResultsState>({ kind: 'ready' });
  readonly itemsLabel = input('results');
  readonly empty = input(false);
  readonly emptyTitle = input('No matching results');
  readonly emptyDescription = input('Try changing your search or clearing filters.');
}
