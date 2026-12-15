import { TestBed } from '@angular/core/testing';
import { GoogleIdentityService } from './google-sign-in';

describe('Google Identity Services button', () => {
  it('initializes once and ignores credentials from a removed button', async () => {
    const config = document.createElement('meta');
    config.name = 'sportclubx-google-client-id';
    config.content = 'browser-sdk-test.apps.googleusercontent.com';
    document.head.append(config);
    let deliver!: (response: { state: string; credential: string }) => void;
    const initialize = vi.fn((options: { callback: typeof deliver }) => { deliver = options.callback; });
    const states: string[] = [];
    const renderButton = vi.fn((_host: HTMLElement, options: { state: string }) => { states.push(options.state); });
    vi.stubGlobal('google', { accounts: { id: { initialize, renderButton } } });
    const first = vi.fn();
    const second = vi.fn();
    try {
      const service = TestBed.inject(GoogleIdentityService);
      const initial = document.createElement('div');
      const next = document.createElement('div');
      const ready = vi.fn();
      const failed = vi.fn();
      const removeFirst = service.mount(initial, 'signin_with', first, ready, failed);
      await vi.waitFor(() => expect(renderButton).toHaveBeenCalledTimes(1));
      removeFirst();
      const removeSecond = service.mount(next, 'signup_with', second, ready, failed);
      await vi.waitFor(() => expect(renderButton).toHaveBeenCalledTimes(2));
      expect(initialize).toHaveBeenCalledTimes(1);
      expect(failed).not.toHaveBeenCalled();
      deliver({ state: states[0], credential: 'stale' });
      expect(first).not.toHaveBeenCalled();
      expect(second).not.toHaveBeenCalled();
      deliver({ state: states[1], credential: 'new' });
      expect(second).toHaveBeenCalledWith('new');
      removeSecond();
    } finally {
      config.remove();
      vi.unstubAllGlobals();
    }
  });
});
