import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of, throwError } from 'rxjs';
import { AuthSession } from './core/auth/auth-session';
import { DemoSession } from './core/auth/demo-session';
import { AccountsApi } from './data-access/api/accounts-api';
import { ApiError } from './data-access/api/api-error';
import { ApiClient } from './data-access/api/api-client';
import { DEMO_ACCESS_ENABLED } from './data-access/api/api-config';
import { MembersApi } from './data-access/api/members-api';
import type { AccountSession } from './data-access/models/identity';
import { routes } from './app.routes';

const identity: AccountSession = {
  userId: '1', email: 'sample@example.invalid', memberId: '2', staffId: '3',
  portals: ['member', 'admin'], capabilities: [], expiresAt: '2099-01-01T00:00:00Z',
};
const register = vi.fn(() => of(undefined));
const login = vi.fn();
const dashboard = vi.fn((_path: readonly string[]) =>
  of({ activeMembers: 37, todayBookings: 5, openFacilities: 2, outstandingInvoices: 4 }));
const adminProfile = {
  userId: identity.userId, firstName: 'Club', lastName: 'Operator', displayName: 'Club Operator',
  email: identity.email, phone: '', dateOfBirth: null, gender: '', address: '',
  dateJoined: '2024-01-01T12:00:00Z', lastLogin: null, isActive: true, roles: ['admin'],
  pictureUrl: null, googleLinked: false,
};

describe('SportClubX routes', () => {
  let authenticated: boolean;
  async function authenticate() {
    authenticated = true;
    await TestBed.inject(AuthSession).restore().forEach(() => {});
  }

  beforeEach(() => {
    authenticated = false;
    register.mockClear();
    login.mockReset();
    dashboard.mockClear();
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        { provide: DEMO_ACCESS_ENABLED, useValue: true },
        { provide: ApiClient, useValue: {
          get: (path: readonly string[]) => path[1] === 'profile' ? of(adminProfile) : dashboard(path),
          patch: () => of({ ...adminProfile, firstName: 'Priya' }),
        } },
        { provide: MembersApi, useValue: { getOwnProfile: () => throwError(() => new ApiError('server')) } },
        { provide: AccountsApi, useValue: {
          register, login,
          refresh: () => throwError(() => new ApiError('unauthorized')),
          getSession: () => authenticated ? of(identity) : throwError(() => new ApiError('unauthorized')),
        } },
      ],
    });

    afterEach(() => {
      sessionStorage.removeItem('sportclubx-member-demo');
      sessionStorage.removeItem('sportclubx-admin-demo');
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

  it('fails closed on stored demo roles and preserves real production sign-in routes', async () => {
    TestBed.overrideProvider(DEMO_ACCESS_ENABLED, { useValue: false });
    sessionStorage.setItem('sportclubx-member-demo', 'active');
    sessionStorage.setItem('sportclubx-admin-demo', 'active');
    const demo = TestBed.inject(DemoSession);
    expect(demo.role()).toBeNull();
    demo.start('admin');
    expect(demo.role()).toBeNull();

    const harness = await RouterTestingHarness.create('/admin');
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toMatch(/^\/auth\/sign-in/));
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('.demo-option, .demo-entry')).toHaveLength(0);
    expect(page.querySelector('scx-google-sign-in')).toBeTruthy();
    expect(page.querySelector('form')).toBeTruthy();
    expect(page.querySelector('a[href^="/auth/forgot-password"]')).toBeTruthy();
    expect(page.querySelector('a[href^="/auth/register"]')).toBeTruthy();
    expect(TestBed.inject(AuthSession).user()).toBeNull();
    await harness.navigateByUrl('/member');
    expect(TestBed.inject(Router).url).toMatch(/^\/auth\/sign-in/);
    demo.exitAll();
  });

  it('keeps a portal route identified by its route data', async () => {
    await authenticate();
    const harness = await RouterTestingHarness.create('/admin?portalKind=super-admin');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Admin portal');
    expect(harness.routeNativeElement?.querySelector('.kicker')?.textContent).toBe('Club administration');
  });

  it.each(['admin', 'member'] as const)('lands on the %s dashboard using the backend login role', async role => {
    login.mockReturnValue(of({ ...identity, portals: [role], access: 'test-access' }));
    const harness = await RouterTestingHarness.create('/auth/sign-in');
    const form = harness.routeNativeElement!.querySelector('form')!;
    const credentials = { email: identity.email, password: 'fixture-password' };
    for (const [field, value] of Object.entries(credentials)) {
      const input = form.querySelector<HTMLInputElement>('#auth-' + field)!;
      input.value = value;
      input.dispatchEvent(new Event('input', { bubbles: true }));
    }
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/' + role));
    expect(login).toHaveBeenCalledWith(credentials);
    if (role === 'admin') {
      await vi.waitFor(() => expect(harness.routeNativeElement?.querySelector('scx-live-admin-dashboard')?.textContent).toContain('37'));
      expect(dashboard).toHaveBeenCalledWith(['admin', 'dashboard']);
    } else {
      await harness.navigateByUrl('/admin');
      expect(TestBed.inject(Router).url).toBe('/member');
      expect(dashboard).not.toHaveBeenCalledWith(['admin', 'dashboard']);
      expect(dashboard).toHaveBeenCalledWith(['member', 'dashboard']);
    }
  });

  it('shares the Admin profile and settings with the header and updates initials after saving', async () => {
    await authenticate();
    const harness = await RouterTestingHarness.create('/admin?section=account');
    const page = harness.routeNativeElement!;
    await vi.waitFor(() => expect(page.textContent).toContain('Club Operator'));
    expect(page.textContent).not.toContain('Membership overview');
    const dialog = page.querySelector<HTMLDialogElement>('scx-member-profile-page dialog')!;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
    const edit = [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Edit profile')!;
    edit.click();
    harness.detectChanges();
    const first = dialog.querySelector<HTMLInputElement>('#profile-firstName')!;
    first.value = 'Priya';
    first.dispatchEvent(new Event('input', { bubbles: true }));
    dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    harness.detectChanges();
    expect(page.querySelector('summary')?.textContent).toContain('PO');
    await harness.navigateByUrl('/admin?section=settings');
    expect(page.querySelector('#member-profile-heading')?.textContent).toContain('Account settings');
    expect(page.querySelector('#signout-heading')?.textContent).toContain('Sign-in session');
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
    const harness = await RouterTestingHarness.create('/sports');
    const page = harness.routeNativeElement!;

    expect(page.querySelectorAll('scx-featured-sports-explorer')).toHaveLength(1);
    expect(page.querySelectorAll('scx-sport-card').length).toBe(3);

    const search = page.querySelector<HTMLInputElement>('main input[type="search"]')!;
    search.value = 'football';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();
    expect(page.querySelectorAll('scx-sport-card').length).toBe(1);
    expect(page.querySelector('#directory-results [role="status"]')?.textContent).toContain('1 result');

    search.value = 'swimming';
    search.dispatchEvent(new Event('input', { bubbles: true }));
    harness.detectChanges();
    expect(page.querySelectorAll('scx-sport-card').length).toBe(0);
    expect(page.textContent).toContain('No sports found');

    page.querySelector<HTMLButtonElement>('button[empty-action]')!.click();
    harness.detectChanges();
    expect(page.querySelectorAll('scx-sport-card').length).toBe(3);

    const sort = page.querySelector<HTMLSelectElement>('main select')!;
    sort.value = '-name';
    sort.dispatchEvent(new Event('change', { bubbles: true }));
    harness.detectChanges();
    const names = [...page.querySelectorAll('scx-sport-card h3')].map(el => el.textContent?.trim());
    expect(names).toEqual(['Tennis', 'Football', 'Basketball']);

    const type = [...page.querySelectorAll<HTMLButtonElement>('[aria-label="Sport categories"] button')]
      .find(button => button.textContent?.trim() === 'Field sports')!;
    type.click();
    harness.detectChanges();
    expect(page.querySelector('[aria-label="Sport categories"] [aria-pressed="true"]')?.textContent?.trim()).toBe('Field sports');
    expect(page.querySelectorAll('scx-sport-card').length).toBe(1);

    await harness.navigateByUrl('/about');
    await harness.navigateByUrl('/sports');
    expect(harness.routeNativeElement?.querySelector('[aria-label="Sport categories"] [aria-pressed="true"]')?.textContent?.trim()).toBe('All categories');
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
