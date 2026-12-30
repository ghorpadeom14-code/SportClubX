import { TestBed } from '@angular/core/testing';
import { ThemeControl } from './theme-control';

describe('ThemeControl', () => {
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

  it('opens with keyboard, moves focus, updates the checked mode and restores focus', () => {
    document.defaultView!.localStorage.setItem('sportclubx-theme', 'dark');
    const fixture = TestBed.createComponent(ThemeControl);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const trigger = host.querySelector<HTMLButtonElement>('button')!;
    const menu = host.querySelector<HTMLElement>('[popover]')!;
    const [light, dark, system] = menu.querySelectorAll<HTMLButtonElement>('button');

    // jsdom has no top-layer UI. Chrome covers native button activation and dismissal.
    let open = false;
    const matches = menu.matches.bind(menu);
    vi.spyOn(menu, 'matches').mockImplementation(selector => selector === ':popover-open' ? open : matches(selector));
    function toggle(next: boolean): void {
      open = next;
      menu.dispatchEvent(new Event('toggle'));
      fixture.detectChanges();
    }
    Object.defineProperties(menu, {
      showPopover: { value: () => toggle(true) },
      hidePopover: { value: () => toggle(false) },
    });

    expect(trigger.getAttribute('aria-controls')).toBe(menu.id);
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(dark.getAttribute('aria-checked')).toBe('true');
    trigger.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(document.activeElement).toBe(system);

    system.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(light);
    light.click();
    fixture.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(trigger);
    expect(light.getAttribute('aria-checked')).toBe('true');
    expect(dark.getAttribute('aria-checked')).toBe('false');
    expect(document.defaultView!.localStorage.getItem('sportclubx-theme')).toBe('light');
  });
});
