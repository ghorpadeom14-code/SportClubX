import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from '@angular/core';
import { AccordionGalleryComponent, type AccordionItem } from '../../shared/components/accordion-gallery';

const windowSize = 3;

@Component({
  selector: 'scx-featured-sports-explorer',
  imports: [AccordionGalleryComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (visibleItems().length) {
      <scx-accordion-gallery [items]="visibleItems()" [heading]="heading()" [idPrefix]="idPrefix()" [expandRatio]=".56" actionLabel="Explore Sport" />
      @if (items().length > 1) {
        <nav class="featured-controls" [attr.aria-label]="heading() + ' navigation'" [attr.aria-controls]="idPrefix() + '-gallery'">
          <button class="button button--outline button--small" type="button" aria-label="Show previous sports"
            [disabled]="!canShowPrevious()" (click)="move(-1)">Previous</button>
          <p role="status" aria-live="polite">Showing {{ start() }}–{{ end() }} of {{ items().length }} published sports</p>
          <button class="button button--outline button--small" type="button" aria-label="Show more sports"
            [disabled]="!canShowNext()" (click)="move(1)">Next</button>
        </nav>
      }
      @if (error()) { <p class="featured-refresh-error" role="status">{{ error() }} Showing the sports already loaded.</p> }
    } @else if (loading()) {
      <p class="sr-only" role="status">Loading published sports…</p>
      <div class="featured-placeholder" aria-hidden="true">
        <span></span>
        <div><i class="media-skeleton"></i><i class="media-skeleton"></i><i class="media-skeleton"></i></div>
      </div>
    } @else if (error()) {
      <div class="featured-error" role="alert">
        <p>{{ error() }}</p>
        <button class="button button--outline button--small" type="button" (click)="retryRequested.emit()">Retry featured sports</button>
      </div>
    } @else {
      <p class="muted">No sports are currently published.</p>
    }
  `,
  styles: [`
    :host { display: block; min-inline-size: 0; }
    .featured-controls {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      justify-content: center;
      gap: .4rem .85rem;
      margin-block: .1rem 1rem;
    }
    .featured-controls p { color: var(--ink-muted); font-size: .82rem; text-align: center; }
    .featured-refresh-error { margin-block: -.9rem 1.25rem; color: var(--ink-muted); font-size: .8rem; }
    .featured-error { display: flex; flex-wrap: wrap; align-items: center; gap: .75rem; }
    .featured-placeholder { margin-block-end: 1.5rem; }
    .featured-placeholder > span {
      display: block; inline-size: min(100%, 18rem); block-size: clamp(1.65rem, 4vw, 2.9rem);
      margin-block-end: .65rem; border-radius: var(--radius-sm); background: var(--surface-muted);
    }
    .featured-placeholder > div { display: grid; grid-template-columns: 2.17fr 1fr 1fr; gap: clamp(.45rem, 1.2vw, .85rem); }
    .featured-placeholder i { min-block-size: clamp(17rem, 30vw, 24rem); border-radius: var(--radius-lg); }
    @media (max-width: 640px) {
      .featured-placeholder > div { grid-template-columns: 1fr; }
      .featured-placeholder i { min-block-size: 4.25rem; }
      .featured-placeholder i:first-child { min-block-size: 15.25rem; }
      .featured-controls { justify-content: space-between; gap: .35rem; }
      .featured-controls p { order: -1; flex-basis: 100%; }
    }
  `],
})
export class FeaturedSportsExplorer {
  readonly items = input.required<readonly AccordionItem[]>();
  readonly heading = input('Featured Sports Explorer');
  readonly idPrefix = input.required<string>();
  readonly loading = input(false);
  readonly error = input<string | null>(null);
  readonly retryRequested = output<void>();

  private readonly offset = linkedSignal<readonly AccordionItem[], number>({
    source: () => this.items(),
    computation: (items, previous) => Math.min(previous?.value ?? 0, Math.max(0, items.length - windowSize)),
  });
  protected readonly visibleItems = computed(() => this.items().slice(this.offset(), this.offset() + windowSize));
  protected readonly start = computed(() => this.items().length ? this.offset() + 1 : 0);
  protected readonly end = computed(() => Math.min(this.offset() + windowSize, this.items().length));
  protected readonly canShowPrevious = computed(() => this.offset() > 0);
  protected readonly canShowNext = computed(() => this.end() < this.items().length);

  protected move(direction: -1 | 1): void {
    const lastStart = Math.max(0, this.items().length - windowSize);
    this.offset.update(current => Math.max(0, Math.min(lastStart, current + direction)));
  }
}
