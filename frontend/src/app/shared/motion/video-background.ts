import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed,
  effect, inject, input, signal, viewChild,
} from '@angular/core';
import { Icon } from '../ui/icon';

export interface BackgroundSource {
  readonly src: string;
  readonly type: 'video/mp4' | 'video/webm';
}

@Component({
  selector: 'scx-video-background',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="backdrop" aria-hidden="true">
      <img [src]="poster()" [attr.loading]="priority() ? 'eager' : 'lazy'"
        [attr.fetchpriority]="priority() ? 'high' : null" alt="">
      @if (loadVideo()) {
        <video #video [class.ready]="ready()" [poster]="poster()" [muted]="true" muted loop playsinline preload="metadata"
          (playing)="start()" (pause)="playing.set(false)" (waiting)="ready.set(false)"
          (error)="failed.set(true)">
          @for (source of sources(); track source.src) {
            <source [src]="source.src" [type]="source.type" (error)="sourceFailed(source.src)">
          }
        </video>
      }
    </div>
    <ng-content />
    @if (sources().length && !failed()) {
      <button type="button" class="icon-button video-control" (click)="toggle()"
        [attr.aria-label]="playing() ? 'Pause background video' : 'Play background video'">
        <scx-icon [name]="playing() ? 'pause' : 'play'" />
      </button>
      @if (loadVideo() && !ready() && !pausedByChoice()) {
        <span class="sr-only" role="status">Loading background video</span>
      }
    }
    @if (failed()) { <span class="sr-only" role="status">Background video unavailable. Showing poster.</span> }
  `,
  styles: [`
    :host { display: block; position: relative; isolation: isolate; background: var(--midnight-forest); }
    .backdrop, img, video, .backdrop::after { position: absolute; inset: 0; width: 100%; height: 100%; }
    .backdrop { z-index: -1; overflow: hidden; }
    img, video { object-fit: cover; object-position: var(--media-position, 67% center); }
    video { opacity: 0; transition: opacity var(--motion-duration-standard); }
    video.ready { opacity: 1; }
    .backdrop::after { content: ''; background: var(--media-overlay, linear-gradient(90deg, rgb(9 25 24 / 87%), rgb(9 25 24 / 12%))); }
    .video-control { position: absolute; z-index: 3; inset: auto 1rem 1rem auto; border-color: #abcbc0; background: #102a2a; color: white; }
  `],
})
export class VideoBackground {
  readonly poster = input.required<string>();
  readonly sources = input<readonly BackgroundSource[]>([]);
  readonly priority = input(false);
  readonly defer = input(false);
  protected readonly playing = signal(false);
  protected readonly ready = signal(false);
  protected readonly failed = signal(false);
  protected readonly pausedByChoice = signal(false);

  private readonly media = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);
  private readonly reduced = signal(true);
  private readonly inView = signal(true);
  private readonly entered = signal(false);
  private readonly requested = signal(false);
  private readonly broken = new Set<string>();

  protected readonly loadVideo = computed(() => this.sources().length > 0 && !this.failed()
    && (this.requested() || (!this.reduced() && (!this.defer() || this.entered()))));

  constructor() {
    afterNextRender(() => {
      const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
      const synchronize = () => {
        this.reduced.set(preference.matches);
        if (preference.matches) this.requested.set(false);
      };
      synchronize();
      preference.addEventListener('change', synchronize);
      const observer = typeof IntersectionObserver === 'undefined' ? null
        : new IntersectionObserver(([entry]) => {
          this.inView.set(entry.isIntersecting);
          if (entry.isIntersecting) this.entered.set(true);
        });
      if (observer) observer.observe(this.host);
      else this.entered.set(true);
      this.destroy.onDestroy(() => {
        observer?.disconnect();
        preference.removeEventListener('change', synchronize);
      });
    });

    effect(() => {
      this.sources();
      this.broken.clear();
      this.failed.set(false);
      this.ready.set(false);
      this.playing.set(false);
    });

    effect(() => {
      const video = this.media()?.nativeElement;
      const play = this.inView() && !this.pausedByChoice() && (!this.reduced() || this.requested());
      if (!video) {
        this.playing.set(false);
        this.ready.set(false);
        return;
      }
      if (!play) {
        video.pause();
        return;
      }
      video.muted = true;
      void video.play().catch(() => this.playing.set(false));
    });
  }

  protected start(): void {
    this.ready.set(true);
    this.playing.set(true);
  }

  protected toggle(): void {
    if (this.playing()) {
      this.pausedByChoice.set(true);
      this.media()?.nativeElement.pause();
      return;
    }
    this.requested.set(true);
    this.pausedByChoice.set(false);
    const video = this.media()?.nativeElement;
    if (video) {
      video.muted = true;
      void video.play().catch(() => this.playing.set(false));
    }
  }

  protected sourceFailed(src: string): void {
    this.broken.add(src);
    if (this.broken.size === this.sources().length) this.failed.set(true);
  }
}
