import { TestBed } from '@angular/core/testing';
import { Theme } from './theme';

describe('Theme', () => {
  afterEach(() => {
    localStorage.removeItem('sportclubx-theme');
    document.documentElement.removeAttribute('data-theme');
  });

  it('initializes from the selected preference and applies explicit and system modes', () => {
    localStorage.setItem('sportclubx-theme', 'dark');
    const theme = TestBed.inject(Theme);
    TestBed.tick();
    expect(theme.mode()).toBe('dark');
    expect(document.documentElement.dataset['theme']).toBe('dark');

    theme.set('light');
    TestBed.tick();
    expect(document.documentElement.dataset['theme']).toBe('light');

    theme.set('system');
    TestBed.tick();
    expect(localStorage.getItem('sportclubx-theme')).toBe('system');
    expect(document.documentElement.dataset['theme']).toBe('system');
  });
});
