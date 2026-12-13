import { afterNextRender, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, inject, input } from '@angular/core';

@Component({
  selector: 'scx-fade-content, [scxFadeContent]',
  template: '<ng-content />',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { 'data-fade-content': '' },
  styles: [':host(scx-fade-content) { display: block; }'],
})
export class FadeContentComponent {
  /** Duration and delay are in milliseconds. Distance is in pixels. */
  readonly duration = input(640);
  readonly delay = input(0);
  readonly distance = input(20);
  readonly easing = input('power2.out');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const view = this.host.ownerDocument.defaultView;
      const motion = view?.matchMedia?.('(prefers-reduced-motion: reduce)');
      if (!view || !motion || motion.matches || !motion.addEventListener ||
          typeof IntersectionObserver !== 'function') return;

      let animation: gsap.Context | undefined;
      const restore = () => {
        animation?.revert();
        animation = undefined;
        this.host.removeAttribute('data-fade-playing');
      };
      // Start loading motion code while the content is still outside the viewport.
      const engine = import('gsap').catch(() => null);
      let revealed = false;
      let observer: IntersectionObserver | undefined;
      const reveal = (entries: IntersectionObserverEntry[]) => {
        const entry = entries.find(item => item.isIntersecting);
        if (!entry || revealed) return;
        revealed = true;
        observer?.disconnect();
        void engine.then(engine => {
          if (!engine) return;
          const { gsap } = engine;
          const duration = this.duration();
          if (this.destroy.destroyed || motion.matches || !Number.isFinite(duration) || duration <= 0 ||
              this.host.matches(':focus-within') ||
              (view.performance.now() - entry.time > 120 && this.host.getBoundingClientRect().top < view.innerHeight)) return;

          const distance = Number.isFinite(this.distance()) ? Math.max(0, this.distance()) : 0;
          const delay = Number.isFinite(this.delay()) ? Math.max(0, this.delay()) : 0;
          animation = gsap.context(() => {});
          animation.add(() => {
            const from = { opacity: .62, ...(distance ? { y: distance } : {}) };
            const to = {
              opacity: 1, ...(distance ? { y: 0 } : {}),
              duration: duration / 1000, delay: delay / 1000, ease: this.easing(),
              immediateRender: false,
              onStart: () => this.host.setAttribute('data-fade-playing', ''),
              onComplete: restore,
            };
            gsap.fromTo(this.host, from, to);
          });
        }).catch(restore);
      };

      try {
        observer = new IntersectionObserver(reveal, { rootMargin: '0px 0px 8px 0px' });
        observer.observe(this.host);
      } catch {
        observer?.disconnect();
        return;
      }

      const preferenceChanged = () => {
        if (motion.matches) restore();
      };
      motion.addEventListener('change', preferenceChanged);
      this.host.addEventListener('focusin', restore);
      this.destroy.onDestroy(() => {
        observer?.disconnect();
        restore();
        motion.removeEventListener('change', preferenceChanged);
        this.host.removeEventListener('focusin', restore);
      });
    });
  }
}
