import { ComponentFixture, TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BackgroundSource, VideoBackground } from './video-background';

const poster = 'images/backgrounds/track-hero.jpg';
const desktop = { src: 'desktop.webm', type: 'video/webm' } as const;
const mobile = { src: 'mobile.webm', type: 'video/webm' } as const;
const fallback = { src: 'fallback.mp4', type: 'video/mp4' } as const;

function environment({ small = false, reduced = false, saveData = false } = {}): void {
  const queries = new Map([
    ['(max-width: 800px), (max-height: 500px) and (pointer: coarse)', small],
    ['(prefers-reduced-motion: reduce)', reduced],
    ['(prefers-reduced-data: reduce)', saveData],
  ]);
  vi.stubGlobal('matchMedia', vi.fn((query: string) => ({
    matches: queries.get(query) ?? false,
    addEventListener: vi.fn(),
    removeEventListener: vi.fn(),
  })));
}

async function render(sources: readonly BackgroundSource[] = [], mobileSources: readonly BackgroundSource[] = []) {
  const fixture = TestBed.createComponent(VideoBackground);
  fixture.componentRef.setInput('poster', poster);
  fixture.componentRef.setInput('sources', sources);
  fixture.componentRef.setInput('mobileSources', mobileSources);
  await flush(fixture);
  return { fixture, element: fixture.nativeElement as HTMLElement };
}

async function flush(fixture: ComponentFixture<VideoBackground>): Promise<void> {
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
}

function control(element: HTMLElement): HTMLButtonElement {
  return element.querySelector<HTMLButtonElement>('button')!;
}

describe('VideoBackground', () => {
  beforeEach(() => {
    const active = new WeakSet<HTMLMediaElement>();
    vi.spyOn(HTMLMediaElement.prototype, 'canPlayType').mockReturnValue('probably');
    vi.spyOn(HTMLMediaElement.prototype, 'paused', 'get').mockImplementation(function (this: HTMLMediaElement) {
      return !active.has(this);
    });
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(function (this: HTMLMediaElement) {
      active.add(this);
      this.dispatchEvent(new Event('playing'));
      return Promise.resolve();
    });
    vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(function (this: HTMLMediaElement) {
      active.delete(this);
      this.dispatchEvent(new Event('pause'));
    });
    vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
  });

  afterEach(() => {
    TestBed.resetTestingModule();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
  });

  it('keeps the poster and omits playback controls when there are no sources', async () => {
    environment();
    const { element } = await render();

    expect(element.querySelector('img')?.getAttribute('src')).toBe(poster);
    expect(element.querySelector('video')).toBeNull();
    expect(element.querySelector('button')).toBeNull();
  });

  it('starts a silent inline loop and supports explicit pause and resume', async () => {
    environment();
    const { fixture, element } = await render([desktop]);
    const video = element.querySelector('video')!;

    expect(video.getAttribute('src')).toBe(desktop.src);
    expect(video.muted && video.defaultMuted && video.loop).toBe(true);
    expect(video.hasAttribute('playsinline')).toBe(true);
    expect(control(element).getAttribute('aria-label')).toBe('Pause background video');

    control(element).click();
    await flush(fixture);
    expect(video.paused).toBe(true);
    control(element).click();
    await flush(fixture);
    expect(video.paused).toBe(false);
  });

  it('picks the mobile rendition without ever attaching the desktop URL', async () => {
    environment({ small: true });
    const { element } = await render([desktop], [mobile]);

    expect(element.querySelector('video')?.getAttribute('src')).toBe(mobile.src);
  });

  it('uses a poster-only mobile layout if no mobile file is configured', async () => {
    environment({ small: true });
    const { element } = await render([desktop]);

    expect(element.querySelector('video')).toBeNull();
    expect(element.querySelector('img')).not.toBeNull();
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
  });

  it.each([{ reduced: true }, { saveData: true }])('defers the request until the viewer opts in when %o', async (preferences) => {
    environment(preferences);
    const { fixture, element } = await render([desktop]);

    expect(element.querySelector('video')?.hasAttribute('src')).toBe(false);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    control(element).click();
    await flush(fixture);
    expect(element.querySelector('video')?.getAttribute('src')).toBe(desktop.src);
  });

  it('defers video download on slow 2g connections until the viewer opts in', async () => {
    environment();
    vi.stubGlobal('navigator', {
      ...navigator,
      connection: { effectiveType: '2g', addEventListener: vi.fn(), removeEventListener: vi.fn() },
    });
    const { fixture, element } = await render([desktop]);

    expect(element.querySelector('video')?.hasAttribute('src')).toBe(false);
    expect(HTMLMediaElement.prototype.play).not.toHaveBeenCalled();
    control(element).click();
    await flush(fixture);
    expect(element.querySelector('video')?.getAttribute('src')).toBe(desktop.src);
  });

  it('keeps the poster for blocked autoplay and lets a viewer retry with Play', async () => {
    environment();
    vi.mocked(HTMLMediaElement.prototype.play).mockRejectedValueOnce(new DOMException('Autoplay blocked', 'NotAllowedError'));
    const { fixture, element } = await render([desktop]);

    expect(element.querySelector('[role="status"]')?.textContent).toContain('did not start automatically');
    expect(control(element).getAttribute('aria-label')).toBe('Play background video');
    expect(HTMLMediaElement.prototype.play).toHaveBeenCalledTimes(1);
    control(element).click();
    await flush(fixture);
    expect(element.querySelector('video')?.paused).toBe(false);
  });

  it('tries the next encoding after a source error, then falls back to the poster', async () => {
    environment();
    const { fixture, element } = await render([desktop, fallback]);
    const video = element.querySelector('video')!;

    video.dispatchEvent(new Event('error'));
    await flush(fixture);
    expect(video.getAttribute('src')).toBe(fallback.src);
    video.dispatchEvent(new Event('error'));
    await flush(fixture);
    expect(video.hasAttribute('src')).toBe(false);
    expect(element.querySelector('img')?.getAttribute('src')).toBe(poster);
    expect(element.querySelector('[role="status"]')?.textContent).toContain('Showing poster.');
  });

  it('pauses in a hidden tab, resumes when visible and releases media on destroy', async () => {
    environment();
    let hidden = false;
    vi.spyOn(document, 'hidden', 'get').mockImplementation(() => hidden);
    const { fixture, element } = await render([desktop]);
    const video = element.querySelector('video')!;

    hidden = true;
    document.dispatchEvent(new Event('visibilitychange'));
    await flush(fixture);
    expect(video.paused).toBe(true);

    hidden = false;
    document.dispatchEvent(new Event('visibilitychange'));
    await flush(fixture);
    expect(video.paused).toBe(false);

    fixture.destroy();
    expect(video.paused).toBe(true);
    expect(video.hasAttribute('src')).toBe(false);
  });
});
