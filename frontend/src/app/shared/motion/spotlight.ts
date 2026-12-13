import { afterNextRender, DestroyRef, Directive, ElementRef, inject } from '@angular/core';

@Directive({ selector: '[scxSpotlight]' })
export class Spotlight {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly destroy = inject(DestroyRef);

  constructor() {
    afterNextRender(() => {
      if (typeof window.matchMedia !== 'function') return;
      const capability = window.matchMedia('(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)');
      const host = this.host;
      let frame = 0;
      let previousTime = 0;
      let pointer: PointerEvent | undefined;
      let targetX = 0;
      let targetY = 0;
      let x = 0;
      let y = 0;
      let tracking = false;

      const draw = (now: number) => {
        frame = 0;
        if (pointer) {
          const bounds = host.getBoundingClientRect();
          targetX = pointer.clientX - bounds.left - host.clientLeft;
          targetY = pointer.clientY - bounds.top - host.clientTop;
          pointer = undefined;
        }
        const follow = previousTime ? 1 - Math.exp(-Math.min(now - previousTime, 50) / 54) : 0;
        previousTime = now;
        if (!tracking) {
          x = targetX;
          y = targetY;
          tracking = true;
          host.classList.add('spotlight-active');
        }
        const moving = Math.hypot(targetX - x, targetY - y) > .35;
        x = moving ? x + (targetX - x) * follow : targetX;
        y = moving ? y + (targetY - y) * follow : targetY;
        host.style.setProperty('--spot-x', x.toFixed(2) + 'px');
        host.style.setProperty('--spot-y', y.toFixed(2) + 'px');
        if (moving) frame = requestAnimationFrame(draw);
        else previousTime = 0;
      };

      const move = (event: PointerEvent) => {
        if (event.pointerType && event.pointerType !== 'mouse') return;
        pointer = event;
        if (!frame) {
          previousTime = performance.now();
          frame = requestAnimationFrame(draw);
        }
      };

      const stop = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        previousTime = 0;
        pointer = undefined;
        tracking = false;
        host.classList.remove('spotlight-active');
      };
      const removeListeners = () => {
        host.removeEventListener('pointerenter', move);
        host.removeEventListener('pointermove', move);
        host.removeEventListener('pointerleave', stop);
        host.removeEventListener('pointercancel', stop);
        stop();
      };
      const configure = () => {
        if (capability.matches) {
          host.addEventListener('pointerenter', move, { passive: true });
          host.addEventListener('pointermove', move, { passive: true });
          host.addEventListener('pointerleave', stop);
          host.addEventListener('pointercancel', stop);
        } else {
          removeListeners();
        }
      };

      capability.addEventListener('change', configure);
      configure();
      this.destroy.onDestroy(() => {
        capability.removeEventListener('change', configure);
        removeListeners();
      });
    });
  }
}
