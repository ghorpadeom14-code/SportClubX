import { TestBed } from '@angular/core/testing';
import { Theme } from './theme';

describe('Theme', () => {
  const values = new Map<string, string>();

  beforeEach(() => {
    values.clear();
    Object.defineProperty(document.defaultView!, 'localStorage', {
      configurable: true,
      value: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => values.set(key, value),
        removeItem: (key: string) => values.delete(key),
      },
    });
  });

  afterEach(() => {
    document.defaultView!.localStorage.removeItem('sportclubx-theme');
    document.documentElement.removeAttribute('data-theme');
  });

  it('initializes from the selected preference and applies explicit and system modes', () => {
    document.defaultView!.localStorage.setItem('sportclubx-theme', 'dark');
    const theme = TestBed.inject(Theme);
    TestBed.tick();
    expect(theme.mode()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');

    theme.set('light');
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');

    theme.set('system');
    TestBed.tick();
    expect(document.defaultView!.localStorage.getItem('sportclubx-theme')).toBe('system');
    expect(document.documentElement.dataset['theme']).toBe('system');
  });
});
