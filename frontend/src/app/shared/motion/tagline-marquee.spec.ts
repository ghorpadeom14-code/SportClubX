import { TestBed } from '@angular/core/testing';
import { TaglineMarquee } from './tagline-marquee';

describe('TaglineMarquee', () => {
  it('exposes one readable copy and toggles pause without replacing the track', () => {
    const fixture = TestBed.createComponent(TaglineMarquee);
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const track = element.querySelector('.track');
    const button = element.querySelector<HTMLButtonElement>('button')!;
    expect(element.querySelector('.marquee-window')?.getAttribute('aria-hidden')).toBe('true');
    expect(element.querySelectorAll('.sr-only')).toHaveLength(1);
    expect(track?.querySelectorAll('.group')).toHaveLength(2);

    button.click();
    fixture.detectChanges();
    expect(button.getAttribute('aria-label')).toBe('Resume moving tagline');
    expect(track?.classList.contains('paused')).toBe(true);

    button.click();
    fixture.detectChanges();
    expect(track?.classList.contains('paused')).toBe(false);
  });
});
