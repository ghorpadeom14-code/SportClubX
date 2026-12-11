import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ScrollReveal } from './scroll-reveal';

@Component({
  imports: [ScrollReveal],
  template: `<section scxScrollReveal>Reveal content</section>`,
})
class RevealHost {}

describe('ScrollReveal', () => {
  it('reveals immediately when matchMedia or IntersectionObserver is unavailable', () => {
    const fixture = TestBed.createComponent(RevealHost);
    fixture.detectChanges();
    const section = fixture.nativeElement.querySelector('section') as HTMLElement;
    expect(section.classList.contains('scx-revealed')).toBe(true);
  });

  it('reveals immediately when prefers-reduced-motion is reduce', () => {
    const originalMatchMedia = window.matchMedia;
    window.matchMedia = ((query: string) => ({
      matches: query.includes('prefers-reduced-motion: reduce'),
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof window.matchMedia;

    try {
      const fixture = TestBed.createComponent(RevealHost);
      fixture.detectChanges();
      const section = fixture.nativeElement.querySelector('section') as HTMLElement;
      expect(section.classList.contains('scx-revealed')).toBe(true);
      expect(section.classList.contains('scx-reveal')).toBe(false);
    } finally {
      window.matchMedia = originalMatchMedia;
    }
  });
});
