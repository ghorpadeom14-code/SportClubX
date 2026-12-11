import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

@Directive({ selector: '[scxParallax]' })
export class Parallax {
  readonly parallaxRange = input(18);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      if (typeof window.matchMedia !== 'function') return;
      const capability = window.matchMedia(
        '(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference) and (min-width: 801px)',
      );
      let frame = 0;

      const reset = () => {
        cancelAnimationFrame(frame);
        this.host.style.removeProperty('--parallax-y');
      };

      const update = () => {
        frame = 0;
        const rect = this.host.getBoundingClientRect();
        const viewportHeight = window.innerHeight || 1;
        if (rect.bottom < 0 || rect.top > viewportHeight) return;
        const center = rect.top + rect.height / 2;
        const progress = Math.max(-1, Math.min(1, (viewportHeight / 2 - center) / (viewportHeight / 2)));
        const offset = Math.round(progress * this.parallaxRange() * 10) / 10;
        this.host.style.setProperty('--parallax-y', `${offset}px`);
      };

      const onScroll = () => {
        if (frame === 0) frame = requestAnimationFrame(update);
      };

      const configure = () => {
        if (capability.matches) {
          window.addEventListener('scroll', onScroll, { passive: true });
          update();
        } else {
          window.removeEventListener('scroll', onScroll);
          reset();
        }
      };

      capability.addEventListener('change', configure);
      configure();

      this.destroy.onDestroy(() => {
        reset();
        capability.removeEventListener('change', configure);
        window.removeEventListener('scroll', onScroll);
      });
    });
  }
}
