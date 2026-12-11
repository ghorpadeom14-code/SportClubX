import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

@Directive({ selector: '[scxScrollReveal]' })
export class ScrollReveal {
  readonly revealDelay = input(0);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const reducedQuery = typeof window.matchMedia === 'function'
        ? window.matchMedia('(prefers-reduced-motion: reduce)')
        : null;

      const revealNow = () => {
        this.host.classList.add('scx-revealed');
      };

      if (!reducedQuery || reducedQuery.matches || typeof IntersectionObserver === 'undefined') {
        revealNow();
        return;
      }

      const delay = Math.min(Math.max(this.revealDelay(), 0), 240);
      if (delay > 0) this.host.style.setProperty('--reveal-delay', `${delay}ms`);
      this.host.classList.add('scx-reveal');

      const observer = new IntersectionObserver(
        entries => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              revealNow();
              observer.disconnect();
              break;
            }
          }
        },
        { threshold: 0.08, rootMargin: '0px 0px -24px 0px' },
      );

      observer.observe(this.host);

      const onMotionChange = () => {
        if (reducedQuery.matches) {
          revealNow();
          observer.disconnect();
        }
      };
      reducedQuery.addEventListener('change', onMotionChange);

      this.destroy.onDestroy(() => {
        observer.disconnect();
        reducedQuery.removeEventListener('change', onMotionChange);
      });
    });
  }
}
