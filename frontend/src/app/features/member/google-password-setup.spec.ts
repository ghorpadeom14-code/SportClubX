import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthSession } from '../../core/auth/auth-session';
import { GoogleSignIn } from '../authentication/google-sign-in';
import { GooglePasswordSetup } from './google-password-setup';

it('uses the session challenge, confirms matching passwords and clears the inputs after Google verification', () => {
  const complete = vi.fn(() => of({}));
  TestBed.configureTestingModule({ providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
    { provide: AuthSession, useValue: { setupGooglePassword: complete } }] });
  const fixture = TestBed.createComponent(GooglePasswordSetup);
  fixture.detectChanges();
  const page = fixture.nativeElement as HTMLElement;
  page.querySelector('button')!.click();
  const http = TestBed.inject(HttpTestingController);
  http.expectOne('/api/v1/auth/csrf/').flush(null);
  http.expectOne({ method: 'POST', url: '/api/v1/account/password/setup/' })
    .flush({ challengeId: 'fixture-challenge', nonce: 'fixture-nonce' });
  fixture.detectChanges();
  const google: GoogleSignIn = fixture.debugElement.query(By.directive(GoogleSignIn)).componentInstance;
  expect(google.nonce()).toBe('fixture-nonce');
  const [password, confirmation] = page.querySelectorAll<HTMLInputElement>('input[type=password]');
  password.value = 'Fixture-only-password-73!';
  confirmation.value = 'Different-fixture-password-73!';
  google.credential.emit('fixture-google-token');
  fixture.detectChanges();
  expect(page.querySelector('[role=alert]')?.textContent).toContain('Enter the same password twice');
  expect(complete).not.toHaveBeenCalled();
  confirmation.value = password.value;
  google.credential.emit('fixture-google-token');
  expect(complete).toHaveBeenCalledWith({ challengeId: 'fixture-challenge', credential: 'fixture-google-token',
    password: 'Fixture-only-password-73!', confirmation: 'Fixture-only-password-73!' });
  expect(password.value).toBe('');
  expect(confirmation.value).toBe('');
  http.verify();
});
