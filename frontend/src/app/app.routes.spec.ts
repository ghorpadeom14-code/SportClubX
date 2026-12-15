import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { AuthSession } from './core/auth/auth-session';
import { AccountsApi } from './data-access/api/accounts-api';
import { ApiError } from './data-access/api/api-error';
import type { AccountSession } from './data-access/models/identity';
import { routes } from './app.routes';

const identity: AccountSession = {
  userId: '1', email: 'sample@example.invalid', memberId: '2', staffId: '3',
  portals: ['member', 'admin'], capabilities: [], expiresAt: '2099-01-01T00:00:00Z',
};
const register = vi.fn(() => of(undefined));

describe('SportClubX routes', () => {
  let authenticated: boolean;
  async function authenticate() {
    authenticated = true;
    await TestBed.inject(AuthSession).restore().forEach(() => {});
  }

  beforeEach(() => {
    authenticated = false;
    register.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: AccountsApi, useValue: {
          register,
          refresh: () => throwError(() => new ApiError('unauthorized')),
          getSession: () => authenticated ? of(identity) : throwError(() => new ApiError('unauthorized')),
        } },
      ],
    });
  });

  it.each([
    ['/', 'Beyond the Game.'],
    ['/auth', 'Sign in'],
    ['/auth/register', 'Create your account'],
    ['/auth/forgot-password', 'Reset your password'],
    ['/member', 'Sign in'],
    ['/admin', 'Sign in'],
    ['/super-admin', 'Page not found'],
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
    await authenticate();
    const harness = await RouterTestingHarness.create('/admin?portalKind=super-admin');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Admin portal');
    expect(harness.routeNativeElement?.querySelector('.kicker')?.textContent).toBe('Dashboard preview');
  });

  it('validates signup confirmation, supports password visibility, and routes to sign-in', async () => {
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

    expect(page.textContent).toContain('Confirm your password.');
    expect(register).not.toHaveBeenCalled();
    fill('#auth-confirmation', 'sample-test-password');
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/auth/sign-in?registered=1'));
    expect(register).toHaveBeenCalledWith({
      displayName: 'Sample Member', email: 'sample@example.invalid', password: 'sample-test-password',
    });
    expect(password.value).toBe('');
  });

  it('changes portal tabs with the arrow keys', async () => {
    await authenticate();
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

    const type = page.querySelector<HTMLSelectElement>('#sports select')!;
    type.value = 'Field sports';
    type.dispatchEvent(new Event('change', { bubbles: true }));
    harness.detectChanges();
    expect(page.querySelector('#sports [aria-pressed="true"]')?.textContent?.trim()).toBe('Field sports');
    expect(page.querySelectorAll('scx-sport-card').length).toBe(1);

    await harness.navigateByUrl('/member');
    await harness.navigateByUrl('/');
    expect(harness.routeNativeElement?.querySelector('#sports [aria-pressed="true"]')?.textContent?.trim()).toBe('All sports');
    expect(harness.routeNativeElement?.querySelectorAll('scx-sport-card').length).toBe(3);
  });

  it('toggles the portals dropdown and closes it on Escape for authorized users', async () => {
    await authenticate();
    const harness = await RouterTestingHarness.create('/');
    const page = harness.routeNativeElement!;
    const trigger = page.querySelector<HTMLButtonElement>('.nav-dropdown-trigger')!;

    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    trigger.click();
    harness.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');
    expect(page.querySelectorAll('#portals-menu a').length).toBe(2);

    page.querySelector('.nav-dropdown')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    harness.detectChanges();
    expect(trigger.getAttribute('aria-expanded')).toBe('false');
    expect(page.querySelector('#portals-menu')).toBeNull();
  });
});
