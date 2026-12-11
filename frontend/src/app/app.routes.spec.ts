import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from './app.routes';

describe('SportClubX routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
  });

  it.each([
    ['/', 'Beyond the Game.'],
    ['/auth', 'Sign in'],
    ['/auth/register', 'Create your account'],
    ['/auth/forgot-password', 'Reset your password'],
    ['/member', 'Member portal'],
    ['/admin', 'Admin portal'],
    ['/super-admin', 'Super Admin portal'],
    ['/not-found', 'Page not found'],
  ])('renders %s', async (url, heading) => {
    const harness = await RouterTestingHarness.create(url);
    const actual = harness.routeNativeElement?.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim();

    expect(actual).toBe(heading);
  });

  it('redirects unknown URLs to the not-found shell', async () => {
    const harness = await RouterTestingHarness.create('/unregistered/path');

    expect(TestBed.inject(Router).url).toBe('/not-found');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Page not found');
  });

  it('keeps a portal route identified by its route data', async () => {
    const harness = await RouterTestingHarness.create('/admin?portalKind=super-admin');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Admin portal');
    expect(harness.routeNativeElement?.querySelector('.kicker')?.textContent).toContain('Development shell');
  });

  it('validates signup, supports password visibility, and reports the preview outcome', async () => {
    const harness = await RouterTestingHarness.create('/auth/register');
    const page = harness.routeNativeElement!;
    const form = page.querySelector('form')!;

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();
    expect(page.textContent).toContain('Enter your name.');

    function fill(selector: string, value: string): void {
      const control = form.querySelector<HTMLInputElement>(selector)!;
      control.value = value;
      control.dispatchEvent(new Event('input', { bubbles: true }));
    }

    fill('#auth-name', 'Sample Member');
    fill('#auth-email', 'sample@example.invalid');
    fill('#auth-password', 'sample-test-password');
    const password = form.querySelector<HTMLInputElement>('#auth-password')!;
    const visibility = page.querySelector<HTMLButtonElement>('button[aria-label="Show password"]')!;
    visibility.click();
    harness.detectChanges();
    expect(password.type).toBe('text');

    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();

    expect(page.querySelector('[role="status"]')?.textContent).toContain('No account was created.');
    expect(password.value).toBe('');
    expect(TestBed.inject(Router).url).toBe('/auth/register');
  });

  it('changes portal tabs with the arrow keys', async () => {
    const harness = await RouterTestingHarness.create('/member');
    const page = harness.routeNativeElement!;
    const activity = page.querySelector<HTMLButtonElement>('#workspace-tab-activity')!;
    activity.focus();
    activity.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    harness.detectChanges();

    expect(page.querySelector('#workspace-tab-updates')?.getAttribute('aria-selected')).toBe('true');
    expect(page.querySelector<HTMLElement>('#workspace-panel-updates')?.hidden).toBe(false);
    expect(page.querySelector<HTMLElement>('#workspace-panel-activity')?.hidden).toBe(true);
  });

  it('filters, searches, sorts, and resets the sports catalogue', async () => {
    const harness = await RouterTestingHarness.create('/');
    const page = harness.routeNativeElement!;

    expect(page.querySelectorAll('scx-sport-card').length).toBe(3);

    const search = page.querySelector<HTMLInputElement>('#sports input[type="search"]')!;
    search.value = 'football';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();
    expect(page.querySelectorAll('scx-sport-card').length).toBe(1);
    expect(page.querySelector('#sports [role="status"]')?.textContent).toContain('1 sport shown');

    search.value = 'swimming';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();
    expect(page.querySelectorAll('scx-sport-card').length).toBe(0);
    expect(page.textContent).toContain('No matching sports');

    page.querySelector<HTMLButtonElement>('.empty-reset')!.click();
    harness.detectChanges();
    expect(page.querySelectorAll('scx-sport-card').length).toBe(3);

    const sort = page.querySelectorAll<HTMLSelectElement>('#sports select')[1]!;
    sort.value = 'name-asc';
    sort.dispatchEvent(new Event('change', { bubbles: true }));
    harness.detectChanges();
    const names = [...page.querySelectorAll('scx-sport-card h3')].map(el => el.textContent?.trim());
    expect(names).toEqual(['Basketball', 'Football', 'Tennis']);
  });

  it('toggles the portals dropdown and closes it on Escape', async () => {
    const harness = await RouterTestingHarness.create('/');
    const page = harness.routeNativeElement!;
    const trigger = page.querySelector<HTMLButtonElement>('.nav-dropdown-trigger')!;

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click();
    harness.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(page.querySelectorAll('#portals-menu a').length).toBe(3);

    page.querySelector('.nav-dropdown')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    harness.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelector('#portals-menu')).toBeNull();
  });
});
