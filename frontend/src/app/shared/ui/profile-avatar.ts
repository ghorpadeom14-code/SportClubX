import { ChangeDetectionStrategy, Component, computed, input, signal } from '@angular/core';

@Component({
  selector: 'scx-profile-avatar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (safeImage(); as image) {
      <img [src]="image" alt="" referrerpolicy="no-referrer" (error)="failedImage.set(image)">
    } @else {
      <span aria-hidden="true">{{ initials() }}</span>
    }
  `,
  styles: [`
    :host { inline-size: var(--avatar-size, 2rem); block-size: var(--avatar-size, 2rem); flex: none; display: inline-grid;
      place-items: center; overflow: hidden; border-radius: 50%; background: var(--surface-muted); color: var(--ink);
      font-weight: 800; font-size: var(--avatar-font-size, .75rem); }
    img { width: 100%; height: 100%; object-fit: cover; }
  `],
})
export class ProfileAvatar {
  readonly initials = input.required<string>();
  readonly pictureUrl = input<string | null>(null);
  protected readonly failedImage = signal<string | null>(null);
  protected readonly safeImage = computed(() => {
    const source = this.pictureUrl();
    return source && source !== this.failedImage() && source.startsWith('https://lh3.googleusercontent.com/') ? source : null;
  });
}
