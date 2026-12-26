import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, computed,
  effect, inject, input, signal, untracked, viewChild,
} from '@angular/core';
import { Icon } from '../ui/icon';
import { ImageFallback } from '../ui/image-fallback';

export interface BackgroundSource {
  readonly src: string;
  readonly type: 'video/mp4' | 'video/webm';
}

const mobileQuery = '(max-width: 800px), (max-height: 500px) and (pointer: coarse)';
type PlaybackState = 'idle' | 'loading' | 'playing' | 'paused' | 'blocked' | 'unavailable';

interface MediaSession {
  readonly video: HTMLVideoElement;
  readonly sources: readonly BackgroundSource[];
  nextSource: number;
  attempt: number;
  pending: boolean;
}

interface DataConnection extends EventTarget {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}

@Component({
  selector: 'scx-video-background',
  imports: [Icon, ImageFallback],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="backdrop" aria-hidden="true" [style.--asset-crop]="crop()">
      <picture>
        @if (mobilePoster(); as path) {
          <source [media]="mobileMedia" [srcset]="path">
        }
        <img [src]="poster()" [scxImageFallback]="poster()" [attr.loading]="priority() ? 'eager' : 'lazy'"
          [attr.fetchpriority]="priority() ? 'high' : null"
          [attr.decoding]="priority() ? 'sync' : 'async'" alt="">
      </picture>
      @if (selectedSources().length) {
        <video #video [class.ready]="showFrame()" [muted]="true" muted loop playsinline preload="none"
          (playing)="onPlaying(video)" (pause)="onPause(video)" (error)="onError(video)"></video>
      }
    </div>
    <ng-content />
    @if (selectedSources().length) {
      <button type="button" class="icon-button video-control" (click)="toggle()"
        [attr.aria-label]="controlLabel()" [attr.aria-description]="description() || null">
        <scx-icon [name]="canPause() ? 'pause' : 'play'" />
      </button>
      <span class="sr-only" role="status">{{ statusMessage() }}</span>
    }
  `,
  styles: [`
    :host { display: block; position: relative; isolation: isolate; background: var(--midnight-forest); }
    .backdrop, picture, img, video, .backdrop::after { position: absolute; inset: 0; width: 100%; height: 100%; }
    .backdrop { z-index: -1; overflow: hidden; pointer-events: none; }
    img, video { object-fit: cover; object-position: var(--asset-crop, var(--media-position, 67% center)); }
    video { opacity: 0; transition: opacity var(--motion-duration-standard); }
    video.ready { opacity: 1; }
    .backdrop::after { content: ''; background: var(--media-overlay, linear-gradient(90deg, rgb(9 25 24 / 87%), rgb(9 25 24 / 12%))); }
    .video-control { position: absolute; z-index: 3; inset: auto 1rem 1rem auto; border-color: #abcbc0; background: #102a2a; color: white; }
  `],
})
export class VideoBackground {
  readonly poster = input.required<string>();
  readonly mobilePoster = input<string>();
  readonly sources = input<readonly BackgroundSource[]>([]);
  readonly mobileSources = input<readonly BackgroundSource[]>([]);
  readonly desktopPosition = input<string>();
  readonly mobilePosition = input<string>();
  readonly description = input('');
  readonly priority = input(false);
  readonly defer = input(false);
  readonly autoplay = input(true);
  readonly suspended = input(false);
  protected readonly mobileMedia = mobileQuery;

  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);
  private readonly media = viewChild<ElementRef<HTMLVideoElement>>('video');
  private readonly state = signal<PlaybackState>('idle');
  private readonly hasFrame = signal(false);
  private readonly environmentReady = signal(false);
  private readonly compact = signal(false);
  private readonly reduced = signal(false);
  private readonly saveData = signal(false);
  private readonly pageVisible = signal(true);
  private readonly inView = signal(false);
  private readonly observed = signal(false);
  private readonly requested = signal(false);
  private readonly held = signal(false);
  private session?: MediaSession;

  protected readonly selectedSources = computed(() =>
    !this.environmentReady() ? [] : this.compact() ? this.mobileSources() : this.sources(),
  );
  protected readonly crop = computed(() =>
    this.compact() ? this.mobilePosition() : this.desktopPosition(),
  );
  protected readonly showFrame = computed(() => this.hasFrame() && (!this.reduced() || this.requested()));
  protected readonly canPause = computed(() => this.state() === 'playing' || this.state() === 'loading');
  protected readonly controlLabel = computed(() => {
    if (this.canPause()) return 'Pause background video';
    return this.state() === 'unavailable' ? 'Retry background video' : 'Play background video';
  });
  protected readonly statusMessage = computed(() => {
    switch (this.state()) {
      case 'loading': return 'Loading background video.';
      case 'blocked': return 'Background video did not start automatically. Use Play to start it.';
      case 'unavailable': return 'Background video unavailable. Showing poster.';
      default: return '';
    }
  });

  private readonly shouldPlay = computed(() => {
    const visible = this.inView() || (!this.defer() && !this.observed());
    const automatic = this.autoplay() && !this.reduced() && !this.saveData();
    return this.pageVisible() && visible && !this.suspended() && !this.held() && (this.requested() || automatic);
  });

  constructor() {
    afterNextRender(() => this.observeEnvironment());
    this.destroy.onDestroy(() => this.releaseSession());

    effect(() => {
      const video = this.media()?.nativeElement;
      const sources = this.selectedSources();
      const shouldPlay = this.shouldPlay();
      untracked(() => {
        if (video !== this.session?.video || sources !== this.session?.sources) {
          this.releaseSession();
          if (video && sources.length) {
            this.session = { video, sources, nextSource: 0, attempt: 0, pending: false };
          }
        }
        if (!this.session) return;
        if (shouldPlay) this.play(this.session);
        else this.pause(this.session);
      });
    });
  }

  protected toggle(): void {
    const session = this.session;
    if (!session) return;

    if (this.canPause()) {
      this.held.set(true);
      this.pause(session);
      return;
    }

    if (this.state() === 'unavailable') session.nextSource = 0;
    this.state.set('idle');
    this.requested.set(true);
    this.held.set(false);
    if (this.shouldPlay()) this.play(session);
  }

  protected onPlaying(video: HTMLVideoElement): void {
    if (this.session?.video !== video || !this.shouldPlay()) return;

    this.hasFrame.set(true);
    this.state.set('playing');
  }

  protected onPause(video: HTMLVideoElement): void {
    if (this.session?.video === video && this.state() === 'playing') this.state.set('paused');
  }

  protected onError(video: HTMLVideoElement): void {
    const session = this.session;
    if (session?.video !== video || !video.hasAttribute('src')) return;

    this.clearResource(session);
    this.hasFrame.set(false);

    if (session.nextSource >= session.sources.length) {
      this.state.set('unavailable');
    } else {
      this.state.set('idle');
      if (this.shouldPlay()) this.play(session);
    }
  }

  private play(session: MediaSession): void {
    const { video } = session;
    if (session.pending || !video.paused || this.state() === 'blocked' || this.state() === 'unavailable') return;

    if (!video.hasAttribute('src')) {
      const source = session.sources.slice(session.nextSource)
        .find(candidate => video.canPlayType(candidate.type) !== '');
      if (!source) {
        this.state.set('unavailable');
        return;
      }
      session.nextSource = session.sources.indexOf(source, session.nextSource) + 1;
      video.src = source.src;
    }

    video.muted = true;
    video.defaultMuted = true;
    session.pending = true;
    const attempt = ++session.attempt;
    this.state.set('loading');
    void video.play().then(
      () => {
        if (attempt === session.attempt) session.pending = false;
      },
      (error: unknown) => {
        if (attempt !== session.attempt) return;
        session.pending = false;
        if (error instanceof DOMException && error.name === 'NotSupportedError') {
          this.onError(video);
        } else {
          this.state.set('blocked');
        }
      },
    );
  }

  private pause(session: MediaSession): void {
    if (session.pending || !session.video.paused) {
      ++session.attempt;
      session.pending = false;
      session.video.pause();
    }
    if (this.canPause()) this.state.set('paused');
  }

  private clearResource(session: MediaSession): void {
    this.pause(session);
    if (session.video.hasAttribute('src')) {
      session.video.removeAttribute('src');
      session.video.load();
    }
  }

  private releaseSession(): void {
    if (this.session) this.clearResource(this.session);
    this.session = undefined;
    this.hasFrame.set(false);
    this.state.set('idle');
  }

  private observeEnvironment(): void {
    if (typeof window.matchMedia !== 'function') return;
    const size = window.matchMedia(mobileQuery);
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const data = window.matchMedia('(prefers-reduced-data: reduce)');
    const connection = (window.navigator as Navigator & { connection?: DataConnection }).connection;
    const isConstrainedConnection = () =>
      connection?.saveData === true || connection?.effectiveType === 'slow-2g' || connection?.effectiveType === '2g';
    const synchronize = () => {
      this.compact.set(size.matches);
      this.reduced.set(motion.matches);
      this.saveData.set(data.matches || isConstrainedConnection());
    };
    const syncMotion = () => {
      if (motion.matches) this.requested.set(false);
      synchronize();
    };
    const syncVisibility = () => this.pageVisible.set(!document.hidden);
    synchronize();
    syncVisibility();
    for (const query of [size, data]) query.addEventListener('change', synchronize);
    motion.addEventListener('change', syncMotion);
    connection?.addEventListener('change', synchronize);
    document.addEventListener('visibilitychange', syncVisibility);

    const observer = typeof IntersectionObserver === 'undefined' ? null
      : new IntersectionObserver(([entry]) => {
        this.inView.set(entry.isIntersecting);
        this.observed.set(true);
      });
    if (observer) observer.observe(this.host);
    else this.inView.set(true);
    this.environmentReady.set(true);
    this.destroy.onDestroy(() => {
      observer?.disconnect();
      for (const query of [size, data]) query.removeEventListener('change', synchronize);
      motion.removeEventListener('change', syncMotion);
      connection?.removeEventListener('change', synchronize);
      document.removeEventListener('visibilitychange', syncVisibility);
    });
  }
}
