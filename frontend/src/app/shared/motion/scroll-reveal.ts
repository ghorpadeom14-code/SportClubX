import { afterNextRender, DestroyRef, Directive, ElementRef, inject, input } from '@angular/core';

const revealCallbacks = new Map<Element, () => void>();
let observer: IntersectionObserver | undefined;

function stopRevealing(element: Element): void {
  if (!revealCallbacks.delete(element)) return;
  observer?.unobserve(element);
  if (!revealCallbacks.size) {
    observer?.disconnect();
    observer = undefined;
  }
}

export function watchReveal(element: HTMLElement, reveal: () => void): (() => void) | undefined {
  if (typeof IntersectionObserver !== 'function') return;
  try {
    observer ??= new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < .1) continue;
        const callback = revealCallbacks.get(entry.target);
        stopRevealing(entry.target);
        callback?.();
      }
    }, { threshold: .1 });
    observer.observe(element);
    revealCallbacks.set(element, reveal);
    return () => stopRevealing(element);
  } catch {
    if (!revealCallbacks.size) {
      observer?.disconnect();
      observer = undefined;
    }
    return undefined;
  }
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
      const stop = watchReveal(this.host, () => {
        if (window.matchMedia('(prefers-reduced-motion: no-preference)').matches) this.host.classList.add('scx-reveal');
        revealNow();
      });
      if (stop) this.destroy.onDestroy(stop);
      else revealNow();
    });
  }
}
