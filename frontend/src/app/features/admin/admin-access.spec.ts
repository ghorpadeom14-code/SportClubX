import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthSession } from '../../core/auth/auth-session';
import { AdminAccess } from './admin-access';
import type { AdminAccessRow } from '../../data-access/api/admin-access-api';

const root = '/api/v1/admin/access/';
const owner = { id: '1', name: 'Owner', email: 'owner@example.invalid', level: 'primary',
  isActive: true, canChange: false, canPromote: false } as const;
const manager = { ...owner, id: '2', name: 'Manager', level: 'manager' } as const;
const ordinary = { ...owner, id: '3', name: 'Operator', level: 'admin', canChange: true } as const;
const member = { id: '8', userId: '9', displayName: 'Eligible Member', email: 'member@example.invalid',
  isActive: true, googleLinked: true, roles: ['member'], status: 'ACTIVE' } as const;

describe('Admin Management', () => {
  async function mount(capabilities: string[], rows: AdminAccessRow[] = [], userId = '1') {
    TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), {
      provide: AuthSession, useValue: { user: () => ({ userId, capabilities }) },
    }] });
    const fixture = TestBed.createComponent(AdminAccess);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const dialog = page.querySelector('dialog')!;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
    const http = TestBed.inject(HttpTestingController);
    if (capabilities.includes('admin.manage_access')) {
      http.expectOne(root).flush(rows);
      await fixture.whenStable();
      fixture.detectChanges();
    }
    const button = (label: string) => [...page.querySelectorAll('button')]
      .find(item => (item.getAttribute('aria-label') || item.textContent?.trim()) === label);
    const click = (label: string) => { button(label)!.click(); fixture.detectChanges(); };
    return { fixture, page, dialog, button, click, http };
  }

  function verify(ui: Awaited<ReturnType<typeof mount>>, target: string, level: string) {
    ui.click('Continue to verification');
    ui.http.expectOne('/api/v1/auth/csrf/').flush(null);
    const challenge = ui.http.expectOne({ method: 'POST', url: root + target + '/challenge/' });
    expect(challenge.request.body).toEqual({ level });
    challenge.flush({ challengeId: 'challenge' });
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('scx-google-sign-in')).toBeNull();
    const password = ui.page.querySelector<HTMLInputElement>('input[type=password]')!;
    password.value = 'fixture-password';
    password.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(password.value).toBe('');
    const change = ui.http.expectOne({ method: 'PUT', url: root + target + '/' });
    expect(change.request.body).toEqual({ level, challengeId: 'challenge', password: 'fixture-password' });
    return change;
  }

  it('denies ordinary Admins without fetching the directory', async () => {
    const ui = await mount([]);
    expect(ui.page.querySelector('[role=alert]')?.textContent).toContain('do not have permission');
    expect(ui.button('Search members')).toBeUndefined();
    ui.http.verify();
  });

  it.each([
    ['Manager', 'Demote to Club Admin', '2', 'admin'],
    ['Manager', 'Revoke admin access', '2', 'none'],
    ['Operator', 'Change role to Admin Manager', '3', 'manager'],
    ['Operator', 'Revoke admin access', '3', 'none'],
  ])('allows the Primary to manage %s using %s', async (name, action, id, level) => {
    const ui = await mount(['admin.manage_access', 'admin.delegate_access'],
      [{ ...owner, canChange: true }, { ...manager, canChange: true }, { ...ordinary, canPromote: true }]);
    expect(ui.button('Manage access Owner')).toBeUndefined();
    expect(ui.page.querySelectorAll('scx-stat')).toHaveLength(4);
    ui.click('Manage access ' + name);
    ui.click(action);
    verify(ui, id, level).flush({ level });
    ui.fixture.detectChanges();
    (await vi.waitFor(() => ui.http.expectOne(root))).flush([owner, ordinary]);
    expect(ui.dialog.open).toBe(false);
    ui.http.verify();
  });

  it('lets a manager revoke only ordinary access and surfaces a verification error', async () => {
    const ui = await mount(['admin.manage_access'], [owner, { ...manager, canChange: true }, ordinary], '2');
    expect(ui.button('Manage access Manager')).toBeUndefined();
    expect(ui.button('Manage access Owner')).toBeUndefined();
    ui.click('Manage access Operator');
    expect(ui.button('Change role to Admin Manager')).toBeUndefined();
    expect(ui.button('Demote to Club Admin')).toBeUndefined();
    ui.click('Revoke admin access');
    verify(ui, '3', 'none').flush({
      code: 'permission_denied', message: 'Verification expired. Start again.', requestId: 'fixture',
    }, { status: 403, statusText: 'Forbidden' });
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('[role=alert]')?.textContent).toContain('Verification expired');
    expect(ui.page.querySelector('input[type=password]')).toBeNull();
    ui.http.verify();
  });

  it.each([false, true])('finds eligible members and grants access with delegation enabled=%s', async delegate => {
    const ui = await mount(delegate ? ['admin.manage_access', 'admin.delegate_access'] : ['admin.manage_access']);
    ui.click('Search members');
    ui.http.expectOne(request => request.url === '/api/v1/admin/members/' &&
      request.params.get('adminAccessEligible') === 'true').flush({ items: [member], nextCursor: null });
    ui.fixture.detectChanges();
    ui.click('Grant access to Eligible Member');
    const option = ui.page.querySelector<HTMLInputElement>('dialog input[type=checkbox]');
    expect(option !== null).toBe(delegate);
    if (option) { expect(option.checked).toBe(false); option.click(); ui.fixture.detectChanges(); }
    const level = delegate ? 'manager' : 'admin';
    verify(ui, '9', level).flush({ level });
    ui.fixture.detectChanges();
    (await vi.waitFor(() => ui.http.expectOne(root))).flush([]);
    ui.http.expectOne(request => request.url === '/api/v1/admin/members/').flush({ items: [], nextCursor: null });
    ui.http.verify();
  });

  it('shows a safe explanation when an Admin has no usable password', async () => {
    const ui = await mount(['admin.manage_access'], [ordinary], '2');
    ui.click('Manage access Operator');
    ui.click('Revoke admin access');
    ui.click('Continue to verification');
    ui.http.expectOne('/api/v1/auth/csrf/').flush(null);
    const message = 'This account has no usable password. Admin access changes require a password.';
    ui.http.expectOne(root + '3/challenge/').flush({ code: 'permission_denied', message, requestId: 'fixture' },
      { status: 403, statusText: 'Forbidden' });
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('[role=alert]')?.textContent).toContain(message);
    expect(ui.page.querySelector('input[type=password]')).toBeNull();
    ui.http.verify();
  });

  it('offers sign-in instead of submitting again when the browser session expires during verification', async () => {
    const ui = await mount(['admin.manage_access'], [ordinary], '2');
    ui.click('Manage access Operator');
    ui.click('Revoke admin access');
    verify(ui, '3', 'none').flush(null, { status: 401, statusText: 'Unauthorized' });
    ui.fixture.detectChanges();
    expect(ui.dialog.querySelector('[role=alert]')?.textContent).toContain('Admin Management session has expired');
    expect(ui.dialog.querySelector('a')?.getAttribute('href')).toContain('/auth/sign-in?returnTo=');
    expect(ui.button('Continue to verification')).toBeUndefined();
    expect(ui.button('Search members')).toBeUndefined();
    ui.http.verify();
  });

  it('shows the password requirement for the target when Manager delegation is rejected', async () => {
    const ui = await mount(['admin.manage_access', 'admin.delegate_access']);
    ui.click('Search members');
    ui.http.expectOne(request => request.url === '/api/v1/admin/members/')
      .flush({ items: [member], nextCursor: null });
    ui.fixture.detectChanges();
    ui.click('Grant access to Eligible Member');
    ui.dialog.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    ui.fixture.detectChanges();
    ui.click('Continue to verification');
    ui.http.expectOne('/api/v1/auth/csrf/').flush(null);
    const message = 'The target account needs a usable password before it can become an Admin Manager.';
    ui.http.expectOne(root + '9/challenge/').flush({ code: 'manager_password_required', message, requestId: 'fixture' },
      { status: 409, statusText: 'Conflict' });
    ui.fixture.detectChanges();
    expect(ui.dialog.querySelector('[role=alert]')?.textContent).toContain(message);
    expect(ui.dialog.querySelector('input[type=password]')).toBeNull();
    ui.http.verify();
  });

  it('explains a password blocker and shows promotion after the directory refreshes', async () => {
    const ui = await mount(['admin.manage_access', 'admin.delegate_access'],
      [{ ...ordinary, promotionBlocker: 'password_required' }]);
    ui.click('Manage access Operator');
    expect(ui.dialog.textContent).toContain('must set up their own password');
    expect(ui.button('Change role to Admin Manager')).toBeUndefined();
    expect(ui.button('Revoke admin access')).toBeDefined();
    ui.dialog.close();
    ui.click('Refresh directory');
    (await vi.waitFor(() => ui.http.expectOne(root))).flush([{ ...ordinary, canPromote: true }]);
    await ui.fixture.whenStable();
    ui.fixture.detectChanges();
    ui.click('Manage access Operator');
    expect(ui.button('Change role to Admin Manager')).toBeDefined();
    ui.http.verify();
  });

  it('explains unavailable enrollment without pointing to Account Settings', async () => {
    const ui = await mount(['admin.manage_access', 'admin.delegate_access'],
      [{ ...ordinary, promotionBlocker: 'password_setup_unavailable' }]);
    ui.click('Manage access Operator');
    expect(ui.dialog.textContent).toContain('Password enrollment is currently unavailable.');
    expect(ui.dialog.textContent).not.toContain('Account Settings');
    expect(ui.button('Change role to Admin Manager')).toBeUndefined();
    expect(ui.button('Revoke admin access')).toBeDefined();
    ui.http.verify();
  });
});
