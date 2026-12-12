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
      <div class="three-grid" aria-hidden="true">
        @for (slot of [0, 1, 2]; track slot) {
          <div class="panel skeleton">
            <span class="skeleton-media media-skeleton"></span>
            <div class="skeleton-body"><span></span><span></span><span></span></div>
          </div>
        }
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
    .skeleton { overflow: hidden; }
    .skeleton-media { display: block; aspect-ratio: 2; }
    .skeleton-body { display: grid; gap: .65rem; padding: 1rem; }
    .skeleton-body span { block-size: .68rem; border-radius: 1rem; background: var(--surface-muted); }
    .skeleton-body span:nth-child(1) { inline-size: 48%; block-size: 1.05rem; }
    .skeleton-body span:nth-child(3) { inline-size: 67%; }
    @media (max-width: 720px) { .skeleton:nth-child(3) { display: none; } }
    @media (max-width: 525px) { .skeleton:nth-child(2) { display: none; } }
  `],
})
export class CatalogueState {
  readonly state = input<ResultsState>({ kind: 'ready' });
  readonly itemsLabel = input('results');
  readonly empty = input(false);
  readonly emptyTitle = input('No matching results');
  readonly emptyDescription = input('Try changing your search or clearing filters.');
}
