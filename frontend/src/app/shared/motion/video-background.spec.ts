import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { VideoBackground } from './video-background';

const poster = 'images/backgrounds/track-hero.jpg';
const source = { src: 'test-clip.webm', type: 'video/webm' } as const;

function motionPreference(matches: boolean): void {
  vi.stubGlobal('matchMedia', vi.fn(() => ({
    matches,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
}

describe('VideoBackground', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('uses a poster without a media request or a playback button when sources are absent', async () => {
    motionPreference(false);
    const fixture = TestBed.createComponent(VideoBackground);
    fixture.componentRef.setInput('poster', poster);
    fixture.detectChanges();
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('img')?.getAttribute('src')).toBe(poster);
    expect(element.querySelector('video')).toBeNull();
    expect(element.querySelector('button')).toBeNull();
  });

  it('requests muted autoplay and lets a user pause playback', async () => {
    motionPreference(false);
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const fixture = TestBed.createComponent(VideoBackground);
    fixture.componentRef.setInput('poster', poster);
    fixture.componentRef.setInput('sources', [source]);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const element: HTMLElement = fixture.nativeElement;
    const video = element.querySelector('video')!;
    expect(play).toHaveBeenCalled();
    expect(video.muted).toBe(true);
    expect(video.loop).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    video.dispatchEvent(new Event('playing'));
    fixture.detectChanges();
    element.querySelector<HTMLButtonElement>('[aria-label="Pause background video"]')?.click();
    expect(pause).toHaveBeenCalled();
  });

  it('waits for an opt-in with reduced motion and falls back after a source error', async () => {
    motionPreference(true);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    const fixture = TestBed.createComponent(VideoBackground);
    fixture.componentRef.setInput('poster', poster);
    fixture.componentRef.setInput('sources', [source]);
    fixture.detectChanges();
    await fixture.whenStable();

    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('video')).toBeNull();
    element.querySelector<HTMLButtonElement>('[aria-label="Play background video"]')?.click();
    fixture.detectChanges();
    await fixture.whenStable();
    element.querySelector('source')?.dispatchEvent(new Event('error'));
    fixture.detectChanges();

    expect(element.querySelector('video')).toBeNull();
    expect(element.querySelector('img')?.getAttribute('src')).toBe(poster);
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Showing poster.');
  });
});
