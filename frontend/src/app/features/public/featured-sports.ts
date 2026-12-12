import { ChangeDetectionStrategy, Component, ElementRef, input, linkedSignal, viewChildren } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ScrollReveal } from '../../shared/motion/scroll-reveal';
import { Icon } from '../../shared/ui/icon';
import { ImageFallback } from '../../shared/ui/image-fallback';
import type { SportEntry } from './directory-data';

@Component({
  selector: 'scx-featured-sports',
  imports: [RouterLink, Icon, ImageFallback, ScrollReveal],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section aria-labelledby="featured-sports-heading">
      <h2 id="featured-sports-heading" scxScrollReveal>Featured Sports Explorer</h2>
      <div class="gallery">
        @for (sport of sports(); track sport.id; let index = $index) {
          @let selected = selectedId() === sport.id;
          <article class="sport-panel" [class.active]="selected">
            @if (sport.card.media; as image) {
              <img [src]="image.poster" [scxImageFallback]="image.poster" alt="" draggable="false" width="760" height="500" [loading]="index === 0 ? 'eager' : 'lazy'" decoding="async">
            }
            <div class="caption">
              <h3>
                <button #trigger type="button" [id]="'featured-trigger-' + index"
                  [attr.aria-expanded]="selected" [attr.aria-disabled]="selected ? 'true' : null"
                  [attr.aria-controls]="'featured-panel-' + index" (click)="selectedId.set(sport.id)"
                  (keydown)="moveFocus($event, index)">
                  {{ sport.name }} <scx-icon name="chevron" />
                </button>
              </h3>
              <div class="details" role="region" [id]="'featured-panel-' + index"
                [attr.aria-labelledby]="'featured-trigger-' + index" [attr.inert]="selected ? null : ''">
                <div>
                  @if (sport.card.type) { <p class="sport-type">{{ sport.card.type }}</p> }
                  @if (sport.card.tagline || sport.description) {
                    <p class="description">{{ sport.card.tagline || sport.description }}</p>
                  }
                  <a class="button button--primary button--small" [routerLink]="['/sports', sport.slug]"
                    [attr.aria-label]="'Explore ' + sport.name">Explore Sport <scx-icon name="diagonal" /></a>
                </div>
              </div>
            </div>
          </article>
        }
      </div>
    </section>
  `,
  styleUrl: './featured-sports.scss',
})
export class FeaturedSports {
  readonly sports = input.required<readonly SportEntry[]>();
  protected readonly selectedId = linkedSignal({
    source: this.sports,
    computation: (sports, previous) =>
      sports.find(sport => sport.id === previous?.value)?.id ?? sports[0]?.id,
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
    this.selectedId.set(this.sports()[next]?.id);
    triggers[next]?.nativeElement.focus();
  }
}
