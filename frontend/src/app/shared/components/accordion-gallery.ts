import { ChangeDetectionStrategy, Component, computed, ElementRef, input, linkedSignal, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Icon } from '../ui/icon';
import { ImageFallback } from '../ui/image-fallback';
import { FadeContentComponent } from './fade-content';

export interface AccordionItem {
  readonly id: string;
  readonly label: string;
  readonly route: readonly string[];
  readonly image?: string;
  readonly category?: string;
  readonly description?: string;
}

@Component({
  selector: 'scx-accordion-gallery',
  imports: [RouterLink, Icon, ImageFallback, FadeContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section [id]="idPrefix() + '-gallery'" [attr.aria-labelledby]="idPrefix() + '-heading'" scxFadeContent>
      <h2 [id]="idPrefix() + '-heading'">{{ heading() }}</h2>
      <div class="gallery" [style.--gallery-grow]="grow()">
        @for (item of items(); track item.id; let index = $index) {
          @let selected = selectedId() === item.id;
          <article class="sport-panel" [class.active]="selected">
            @if (item.image; as image) {
              <img [src]="image" [scxImageFallback]="image" alt="" draggable="false" width="760" height="500" [loading]="index === 0 ? 'eager' : 'lazy'" decoding="async">
            }
            @if (selected && items().length > 1) {
              <span class="status-badge selected-marker" aria-hidden="true"><scx-icon name="check" /> Selected sport</span>
            }
            <div class="caption">
              <h3>
                <button #trigger type="button" [id]="idPrefix() + '-trigger-' + index"
                  [attr.aria-expanded]="selected" [attr.aria-disabled]="selected ? 'true' : null"
                  [attr.aria-controls]="idPrefix() + '-panel-' + index" (click)="selectedId.set(item.id)"
                  (keydown)="moveFocus($event, index)">
                  {{ item.label }} <scx-icon name="chevron" />
                </button>
              </h3>
              <div class="details" role="region" [id]="idPrefix() + '-panel-' + index"
                [attr.aria-labelledby]="idPrefix() + '-trigger-' + index" [attr.inert]="selected ? null : ''">
                <div>
                  @if (item.category) { <p class="sport-type">{{ item.category }}</p> }
                  @if (item.description) {
                    <p class="description">{{ item.description }}</p>
                  }
                  <a class="button button--primary button--small" [routerLink]="item.route"
                    [attr.aria-label]="'Explore ' + item.label">{{ actionLabel() }} <scx-icon name="diagonal" /></a>
                </div>
              </div>
            </div>
          </article>
        }
      </div>
    </section>
  `,
  styleUrl: './accordion-gallery.scss',
})
export class AccordionGalleryComponent {
  readonly items = input.required<readonly AccordionItem[]>();
  readonly heading = input.required<string>();
  readonly idPrefix = input.required<string>();
  readonly actionLabel = input('Explore');
  readonly initialIndex = input(0);
  readonly expandRatio = input(.52);
  protected readonly grow = computed(() => {
    const ratio = Number.isFinite(this.expandRatio()) ? Math.min(.8, Math.max(.4, this.expandRatio())) : .52;
    return this.items().length > 1 ? ratio * (this.items().length - 1) / (1 - ratio) : 1;
  });
  protected readonly selectedId = linkedSignal({
    source: this.items,
    computation: (items, previous) =>
      items.find(item => item.id === previous?.value)?.id ?? items[this.initialIndex()]?.id ?? items[0]?.id,
  });
  private readonly triggers = viewChildren<ElementRef<HTMLButtonElement>>('trigger');

  protected moveFocus(event: KeyboardEvent, index: number): void {
    const triggers = this.triggers();
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowDown': next = (index + 1) % triggers.length; break;
      case 'ArrowLeft':
      case 'ArrowUp': next = (index + triggers.length - 1) % triggers.length; break;
      case 'Home': next = 0; break;
      case 'End': next = triggers.length - 1; break;
      default: return;
    }
    event.preventDefault();
    this.selectedId.set(this.items()[next]?.id);
    triggers[next]?.nativeElement.focus();
  }
}
