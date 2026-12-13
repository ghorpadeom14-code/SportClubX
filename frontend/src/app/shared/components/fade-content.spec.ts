import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FadeContentComponent } from './fade-content';

const { context, revert, fromTo } = vi.hoisted(() => {
  const revert = vi.fn();
  const fromTo = vi.fn();
  return { revert, fromTo, context: vi.fn(() => ({ revert, add: (run: () => void) => run() })) };
});
vi.mock('gsap', () => ({ gsap: { context, fromTo } }));

@Component({
  imports: [FadeContentComponent],
  template: `<section scxFadeContent [duration]="400" [delay]="60" [distance]="12" easing="power3.out">
    <h2>Training sessions</h2>
  </section>`,
})
class Host {}

describe('FadeContentComponent', () => {
  const observe = vi.fn();
  const unobserve = vi.fn();
  const disconnect = vi.fn();
  let deliver: IntersectionObserverCallback;
  let reducedMotion: MediaQueryList;

  function intersect(target: Element, ratio: number): void {
    deliver([{ target, isIntersecting: ratio > 0, intersectionRatio: ratio, time: performance.now() } as IntersectionObserverEntry],
      {} as IntersectionObserver);
  }

  beforeEach(() => {
    vi.clearAllMocks();
    reducedMotion = { matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() } as unknown as MediaQueryList;
    vi.stubGlobal('matchMedia', () => reducedMotion);
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: IntersectionObserverCallback) { deliver = callback; }
      observe = observe;
      unobserve = unobserve;
      disconnect = disconnect;
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('plays once after entry with the configured timing, then reverts on destruction', async () => {
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const section = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(observe).toHaveBeenCalledWith(section);
    expect(section.style.opacity).toBe('');
    intersect(section, 0);
    expect(fromTo).not.toHaveBeenCalled();
    intersect(section, .2);
    intersect(section, .5);
    await vi.waitFor(() => expect(fromTo).toHaveBeenCalledTimes(1));
    expect(fromTo).toHaveBeenCalledWith(section, { opacity: .62, y: 12 }, expect.objectContaining({
      opacity: 1, y: 0, duration: .4, delay: .06, ease: 'power3.out', immediateRender: false,
    }));
    expect(disconnect).toHaveBeenCalled();
    fixture.destroy();
    expect(revert).toHaveBeenCalledOnce();
    expect(reducedMotion.removeEventListener).toHaveBeenCalledWith('change', expect.any(Function));
  });

  it('keeps content visible when IntersectionObserver cannot be initialized', () => {
    vi.stubGlobal('IntersectionObserver', class {
      constructor() { throw new Error('Unavailable'); }
    });
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const section = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(section.textContent).toContain('Training sessions');
    expect(section.style.opacity).toBe('');
    expect(fromTo).not.toHaveBeenCalled();
  });

  it('skips animation and leaves projected content visible with reduced motion', () => {
    vi.stubGlobal('matchMedia', () => ({ ...reducedMotion, matches: true }));
    const fixture = TestBed.createComponent(Host);
    fixture.detectChanges();
    const section = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(section.textContent).toContain('Training sessions');
    expect(section.style.opacity).toBe('');
    expect(observe).not.toHaveBeenCalled();
  });
});
