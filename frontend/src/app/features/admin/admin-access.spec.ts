import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { AuthSession } from '../../core/auth/auth-session';
import { AdminAccess } from './admin-access';

const member = { userId: '9', displayName: 'Verified Member', email: 'member@example.invalid', isActive: true,
  googleLinked: true, roles: ['member'], status: 'ACTIVE' } as const;
const root = '/api/v1/admin/access/';

describe('Admin access management', () => {
  function mount(capabilities: string[]) {
    TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting(), {
      provide: AuthSession, useValue: { user: () => ({ userId: '1', capabilities }) },
    }] });
    const fixture = TestBed.createComponent(AdminAccess);
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    for (const dialog of page.querySelectorAll('dialog')) {
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
    }
    const click = (label: string) => [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === label)!.click();
    return { fixture, page, click, http: TestBed.inject(HttpTestingController) };
  }

  it('hides Admin access and promotion from ordinary admins', () => {
    const ui = mount([]);
    expect(ui.fixture.componentInstance.canGrant(member)).toBe(false);
    expect(ui.page.textContent).not.toContain('Continue to verification');
    expect([...ui.page.querySelectorAll('button')].some(button => button.textContent?.trim() === 'Admin access')).toBe(false);
    ui.http.verify();
  });

  it.each([false, true])('requires step-up and defaults to ordinary Admin when delegate capability is %s', delegate => {
    const ui = mount(delegate ? ['admin.manage_access', 'admin.delegate_access'] : ['admin.manage_access']);
    expect(ui.fixture.componentInstance.canGrant({ ...member, googleLinked: false })).toBe(false);
    ui.fixture.componentInstance.grant(member);
    ui.fixture.detectChanges();
    const checkbox = ui.page.querySelector<HTMLInputElement>('input[type=checkbox]');
    expect(checkbox !== null).toBe(delegate);
    if (checkbox) expect(checkbox.checked).toBe(false);
    ui.click('Continue to verification');
    ui.http.expectOne('/api/v1/auth/csrf/').flush(null);
    const challenge = ui.http.expectOne({ method: 'POST', url: root + '9/challenge/' });
    expect(challenge.request.body).toEqual({ level: 'admin' });
    challenge.flush({ challengeId: 'challenge' });
    ui.fixture.detectChanges();
    const password = ui.page.querySelector<HTMLInputElement>('input[type=password]')!;
    password.value = 'fixture-password';
    password.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    expect(password.value).toBe('');
    const change = ui.http.expectOne({ method: 'PUT', url: root + '9/' });
    expect(change.request.body).toEqual({ level: 'admin', challengeId: 'challenge', password: 'fixture-password' });
    change.flush({ code: 'permission_denied', message: 'Verification expired. Start again.', requestId: 'fixture' },
      { status: 403, statusText: 'Forbidden' });
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('[role=alert]')?.textContent).toContain('Verification expired');
    expect(ui.page.querySelector('input[type=password]')).toBeNull();
    ui.http.verify();
  });

  it('offers only password verification for delegated access', () => {
    const ui = mount(['admin.manage_access', 'admin.delegate_access']);
    ui.fixture.componentInstance.grant(member);
    ui.fixture.detectChanges();
    ui.page.querySelector<HTMLInputElement>('input[type=checkbox]')!.click();
    ui.click('Continue to verification');
    ui.http.expectOne('/api/v1/auth/csrf/').flush(null);
    const challenge = ui.http.expectOne({ method: 'POST', url: root + '9/challenge/' });
    expect(challenge.request.body).toEqual({ level: 'manager' });
    challenge.flush({ challengeId: 'challenge' });
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('scx-google-sign-in')).toBeNull();
    const password = ui.page.querySelector<HTMLInputElement>('input[type=password]')!;
    password.value = 'fixture-password';
    password.form!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const change = ui.http.expectOne({ method: 'PUT', url: root + '9/' });
    expect(change.request.body).toEqual({ level: 'manager', challengeId: 'challenge', password: 'fixture-password' });
    change.flush({ level: 'manager' });
    ui.http.verify();
  });

  it('explains why a passwordless Admin cannot change access', () => {
    const ui = mount(['admin.manage_access']);
    ui.fixture.componentInstance.grant(member);
    ui.fixture.detectChanges();
    ui.click('Continue to verification');
    ui.http.expectOne('/api/v1/auth/csrf/').flush(null);
    const message = 'This account has no usable password. Admin access changes require a password. ' +
      'Contact an authorized recovery operator.';
    ui.http.expectOne({ method: 'POST', url: root + '9/challenge/' }).flush({
      code: 'permission_denied', message, requestId: 'fixture',
    }, { status: 403, statusText: 'Forbidden' });
    ui.fixture.detectChanges();
    expect(ui.page.querySelector('[role=alert]')?.textContent).toContain(message);
    expect(ui.page.querySelector('input[type=password], scx-google-sign-in')).toBeNull();
    ui.http.expectNone({ method: 'PUT', url: root + '9/' });
    ui.http.verify();
  });
});
