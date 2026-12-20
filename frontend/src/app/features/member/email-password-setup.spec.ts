import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { ApiError } from '../../data-access/api/api-error';
import { EmailPasswordSetup } from './email-password-setup';

const path = '/api/v1/account/password/setup/';
const response = { challengeId: 'fixture-challenge', expiresIn: 600, resendAfter: 60 };

function mount(complete = vi.fn(() => of({}))) {
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
    { provide: AuthSession, useValue: { setupPassword: complete } }] });
  const fixture = TestBed.createComponent(EmailPasswordSetup);
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  const http = TestBed.inject(HttpTestingController);
  const click = (text: string) => {
    [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === text)!.click();
    fixture.detectChanges();
  };
  const send = (button: string) => {
    click(button);
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    return http.expectOne({ method: 'POST', url: path });
  };
  const start = () => { send('Send verification code').flush(response); fixture.detectChanges(); };
  return { fixture, page, http, send, start };
}

function submit(page: HTMLElement) {
  page.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
}

it('confirms matching passwords and only submits the session challenge and email OTP', () => {
  const complete = vi.fn(() => of({}));
  const { fixture, page, http, start } = mount(complete);
  start();
  const code = page.querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!;
  const [password, confirmation] = page.querySelectorAll<HTMLInputElement>('input[type=password]');
  code.value = '02539671';
  password.value = 'Fixture-only-password-73!';
  confirmation.value = 'Different-fixture-password-73!';
  submit(page);
  fixture.detectChanges();
  expect(page.querySelector('[role=alert]')?.textContent).toContain('Enter the same password twice');
  expect(complete).not.toHaveBeenCalled();
  confirmation.value = password.value;
  submit(page);
  expect(complete).toHaveBeenCalledWith({ challengeId: response.challengeId, code: '02539671',
    password: 'Fixture-only-password-73!', confirmation: 'Fixture-only-password-73!' });
  expect(code.value).toBe('');
  expect(password.value).toBe('');
  expect(confirmation.value).toBe('');
  http.verify();
});

it('shows cooldown, permits a resend when it ends, and displays expiration for the latest code', async () => {
  vi.useFakeTimers();
  try {
    const { fixture, page, http, send, start } = mount();
    start();
    const resend = [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Resend code')!;
    expect(resend.disabled).toBe(true);
    await vi.advanceTimersByTimeAsync(60_000);
    fixture.detectChanges();
    expect(resend.disabled).toBe(false);
    send('Resend code').flush({ ...response, challengeId: 'second-fixture-challenge' });
    fixture.detectChanges();
    await vi.advanceTimersByTimeAsync(540_000);
    fixture.detectChanges();
    expect(page.querySelector('form')).toBeTruthy();
    await vi.advanceTimersByTimeAsync(60_000);
    fixture.detectChanges();
    expect(page.querySelector('form')).toBeNull();
    expect(page.querySelector('[role=alert]')?.textContent).toContain('code expired');
    http.verify();
  } finally {
    vi.useRealTimers();
  }
});

it('shows a fresh sign-in action when the browser has no linked Google verification', () => {
  const { fixture, page, http, send } = mount();
  send('Send verification code').flush({ code: 'password_setup_sign_in_required',
    message: 'Sign in again with your linked Google account.', requestId: 'fixture' },
  { status: 409, statusText: 'Conflict' });
  fixture.detectChanges();
  expect(page.querySelector('[role=alert]')?.textContent).toContain('linked Google account');
  expect(page.querySelector('a')?.getAttribute('href')).toContain('/auth/sign-in');
  http.verify();
});

it('shows verification failure and keeps the form available to try a new code entry', () => {
  const complete = vi.fn(() => throwError(() =>
    new ApiError('conflict', { code: 'password_setup_incorrect' }, 'The verification code is incorrect.')));
  const { fixture, page, http, start } = mount(complete);
  start();
  page.querySelector<HTMLInputElement>('input[autocomplete=one-time-code]')!.value = '02539671';
  for (const input of page.querySelectorAll<HTMLInputElement>('input[type=password]')) {
    input.value = 'Fixture-only-password-73!';
  }
  submit(page);
  fixture.detectChanges();
  expect(page.querySelector('[role=alert]')?.textContent).toContain('incorrect');
  expect(page.querySelector('form')).toBeTruthy();
  http.verify();
});
