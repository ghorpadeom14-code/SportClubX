import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

const revealCallbacks = new WeakMap<Element, () => void>();
let observer: IntersectionObserver | undefined;

function watchReveal(element: HTMLElement, reveal: () => void): () => void {
  observer ??= new IntersectionObserver(entries => {
    for (const entry of entries) {
      if (!entry.isIntersecting || entry.intersectionRatio < .1) continue;
      observer?.unobserve(entry.target);
      revealCallbacks.get(entry.target)?.();
      revealCallbacks.delete(entry.target);
    }
  }, { threshold: .1 });
  observer.observe(element);
  revealCallbacks.set(element, reveal);
  return () => {
    observer?.unobserve(element);
    revealCallbacks.delete(element);
  };
}

@Directive({ selector: '[scxScrollReveal]' })
export class ScrollReveal {
  readonly revealDelay = input(0);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      const revealNow = () => this.host.classList.add('scx-revealed');
      if (typeof window.matchMedia !== 'function' || typeof IntersectionObserver === 'undefined' ||
          window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        revealNow();
        return;
      }
      const delay = Math.min(Math.max(this.revealDelay(), 0), 180);
      if (delay > 0) this.host.style.setProperty('--reveal-delay', delay + 'ms');
      this.destroy.onDestroy(watchReveal(this.host, () => {
        if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) this.host.classList.add('scx-reveal');
        revealNow();
      }));
    });
  }
}
