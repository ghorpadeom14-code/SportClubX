import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';
import { Icon } from '../../shared/ui/icon';

@Component({
  selector: 'scx-coach-photo',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @let url = src();
    @if (url && failed() !== url) {
      <img [src]="url" [alt]="alt()" width="480" height="360" [loading]="eager() ? 'eager' : 'lazy'"
        decoding="async" (error)="failed.set(url)">
    } @else {
      <div class="fallback" aria-hidden="true">
        @if (initials()) { <span>{{ initials() }}</span> } @else { <scx-icon name="team" /> }
      </div>
    }
  `,
  styles: `
    :host { display: block; overflow: hidden; aspect-ratio: 4 / 3; background: var(--surface-muted); }
    :host(:has(img[src^="images/coaches/demo-"])) { aspect-ratio: 1; }
    :host(:has(img[src^="/images/originals/"][src$=".webp"])) { aspect-ratio: 1.5; }
    img, .fallback { display: block; inline-size: 100%; block-size: 100%; }
    img { object-fit: cover; object-position: center 36%; }
    img[src^="images/coaches/demo-"] { object-position: center top; }
    .fallback {
      display: grid; place-items: center; color: var(--accent-ink);
      background: radial-gradient(ellipse at 72% 18%, color-mix(in srgb, var(--accent-ink) 21%, transparent), transparent 70%), var(--surface-muted);
      font: 800 clamp(2rem, 5vw, 4rem) / 1 var(--font-display);
    }
    .fallback scx-icon { inline-size: 2.5rem; block-size: 2.5rem; }
  `,
})
export class CoachPhoto {
  readonly src = input<string>();
  readonly alt = input('');
  readonly name = input('');
  readonly eager = input(false);
  protected readonly failed = signal('');
  protected readonly initials = computed(() => this.name().trim().split(/\s+/).slice(0, 2)
    .map(part => Array.from(part)[0] ?? '').join('').toUpperCase());
}
