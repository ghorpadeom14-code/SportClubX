import { TestBed } from '@angular/core/testing';
import { GoogleIdentityService } from './google-sign-in';

function buttonHost() {
  const host = document.createElement('div');
  Object.defineProperty(host, 'clientWidth', { configurable: true, value: 288 });
  return host;
}

describe('Google Identity Services button', () => {
  it('keeps the Google popup configuration for ordinary sign-in and sign-up', async () => {
    const config = document.createElement('meta');
    config.name = 'sportclubx-google-client-id';
    config.content = 'browser-sdk-test.apps.googleusercontent.com';
    document.head.append(config);
    const initialize = vi.fn();
    const renderButton = vi.fn();
    vi.stubGlobal('google', { accounts: { id: { initialize, renderButton } } });
    try {
      const service = TestBed.inject(GoogleIdentityService);
      const callbacks = [vi.fn(), vi.fn(), vi.fn()] as const;
      const remove = service.mount(buttonHost(), 'signin_with', ...callbacks);
      await vi.waitFor(() => expect(renderButton).toHaveBeenCalledTimes(1));
      expect(renderButton.mock.calls[0][1].text).toBe('signin_with');
      remove();
      const removeSignup = service.mount(buttonHost(), 'signup_with', ...callbacks);
      await vi.waitFor(() => expect(renderButton).toHaveBeenCalledTimes(2));
      expect(renderButton.mock.calls[1][1].text).toBe('signup_with');
      expect(initialize).toHaveBeenCalledTimes(1);
      expect(initialize.mock.calls[0][0]).toEqual({
        client_id: 'browser-sdk-test.apps.googleusercontent.com', ux_mode: 'popup', callback: expect.any(Function),
      });
      removeSignup();
    } finally {
      config.remove();
      vi.unstubAllGlobals();
    }
  });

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
      const initial = buttonHost();
      const next = buttonHost();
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

  it('replaces the provider button only when its available width changes and disconnects on removal', async () => {
    const host = buttonHost();
    const config = document.createElement('meta');
    config.name = 'sportclubx-google-client-id';
    config.content = 'local-test.apps.googleusercontent.com';
    document.head.append(config);
    const disconnect = vi.fn();
    let resize!: () => void;
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { resize = callback; }
      observe = vi.fn();
      disconnect = disconnect;
    });
    let deliver!: (response: { state: string; credential: string }) => void;
    const initialize = vi.fn((options: { callback: typeof deliver }) => { deliver = options.callback; });
    const renderButton = vi.fn((target: HTMLElement, options: { width: string; state: string }) => {
      const frame = document.createElement('iframe');
      frame.width = String(Number(options.width) + 20);
      target.append(frame);
    });
    vi.stubGlobal('google', { accounts: { id: { initialize, renderButton } } });
    const credential = vi.fn();
    const remove = TestBed.inject(GoogleIdentityService).mount(host, 'signup_with', credential, vi.fn(), vi.fn());
    try {
      await vi.waitFor(() => expect(renderButton).toHaveBeenCalledTimes(1));
      expect(renderButton.mock.calls[0][1].width).toBe('268');
      expect(host.querySelector('iframe')?.width).toBe('288');
      resize();
      expect(renderButton).toHaveBeenCalledTimes(1);
      Object.defineProperty(host, 'clientWidth', { configurable: true, value: 420 });
      resize();
      expect(renderButton.mock.calls[1][1]).toMatchObject({ width: '400', state: renderButton.mock.calls[0][1].state });
      Object.defineProperty(host, 'clientWidth', { configurable: true, value: 450 });
      resize();
      expect(renderButton).toHaveBeenCalledTimes(2);
      const state = renderButton.mock.calls[1][1].state;
      deliver({ state, credential: 'fixture-after-resize' });
      expect(credential).toHaveBeenCalledExactlyOnceWith('fixture-after-resize');
      expect(host.children).toHaveLength(1);
      expect(initialize).toHaveBeenCalledTimes(1);
    } finally {
      remove();
      config.remove();
      vi.unstubAllGlobals();
    }
    expect(disconnect).toHaveBeenCalledOnce();
    resize();
    expect(host.children).toHaveLength(0);
  });
});
