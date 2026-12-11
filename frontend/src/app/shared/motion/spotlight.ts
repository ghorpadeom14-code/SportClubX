import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: '[scxSpotlight]' })
export class Spotlight {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      if (typeof window.matchMedia !== 'function') return;
      const capability = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
      let frame = 0;

      const deactivate = () => {
        cancelAnimationFrame(frame);
        this.host.classList.remove('spotlight-active');
      };
      const move = (event: PointerEvent) => {
        if (event.pointerType && event.pointerType !== 'mouse') return;

        cancelAnimationFrame(frame);
        frame = requestAnimationFrame(() => {
          const rect = this.host.getBoundingClientRect();
          this.host.style.setProperty('--spot-x', (event.clientX - rect.left) + 'px');
          this.host.style.setProperty('--spot-y', (event.clientY - rect.top) + 'px');
          this.host.classList.add('spotlight-active');
        });
      };
      const configure = () => {
        if (capability.matches) {
          this.host.addEventListener('pointermove', move, { passive: true });
          this.host.addEventListener('pointerleave', deactivate);
          this.host.addEventListener('pointercancel', deactivate);
        } else {
          this.host.removeEventListener('pointermove', move);
          this.host.removeEventListener('pointerleave', deactivate);
          this.host.removeEventListener('pointercancel', deactivate);
          deactivate();
        }
      };

      capability.addEventListener('change', configure);
      configure();
      this.destroy.onDestroy(() => {
        deactivate();
        capability.removeEventListener('change', configure);
        this.host.removeEventListener('pointermove', move);
        this.host.removeEventListener('pointerleave', deactivate);
        this.host.removeEventListener('pointercancel', deactivate);
      });
    });
  }
}
