import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { firstValueFrom } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthSession } from '../../core/auth/auth-session';
import { DemoSession } from '../../core/auth/demo-session';
import { sessionInterceptor } from '../../core/auth/session-interceptor';
import { DEMO_ACCESS_ENABLED, FRONTEND_ONLY } from '../../data-access/api/api-config';
import { GoogleSignIn } from './google-sign-in';

describe('Standalone authentication preview', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(withInterceptors([sessionInterceptor])),
        provideHttpClientTesting(),
        { provide: FRONTEND_ONLY, useValue: true },
        { provide: DEMO_ACCESS_ENABLED, useValue: true },
      ],
    });
    TestBed.inject(DemoSession).exitAll();
  });

  afterEach(() => {
    TestBed.inject(DemoSession).exitAll();
    TestBed.inject(HttpTestingController).expectNone(() => true);
  });

  it.each([
    ['/auth/sign-in', 'Sign in', false],
    ['/auth/sign-up', 'Create your account', true],
  ] as const)('keeps the original %s form and validates without submitting', async (route, title, signup) => {
    const harness = await RouterTestingHarness.create(route);
    const page = harness.routeNativeElement!;
    const form = page.querySelector('form')!;
    const submit = () => {
      form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      harness.detectChanges();
    };
    const fill = (id: string, value: string) => {
      const field = form.querySelector<HTMLInputElement>('#auth-' + id)!;
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };

    expect(page.querySelector('h1')!.textContent).toBe(title);
    expect(page.querySelector('scx-video-background')).toBeTruthy();
    expect(page.querySelector('scx-video-background img')?.getAttribute('loading')).toBe('eager');
    submit();
    expect(page.textContent).toContain(signup ? 'Enter your name.' : 'Enter your email address.');
    fill('email', 'preview@example.invalid');
    fill('password', 'preview-test-password');
    if (signup) {
      fill('name', 'Preview Member');
      fill('confirmation', 'mismatch');
      submit();
      expect(page.textContent).toContain('Enter the same password');
      fill('confirmation', 'preview-test-password');
    }
    submit();
    expect(page.textContent).toContain('unavailable in this preview');
    expect(form.querySelector<HTMLInputElement>('#auth-password')!.value).toBe('');
    expect(TestBed.inject(AuthSession).user()).toBeNull();
    expect(TestBed.inject(Router).url).toBe(route);
  });

  it('acknowledges the Google callback and leaves demo selection explicit', async () => {
    const harness = await RouterTestingHarness.create('/auth/sign-up');
    const page = harness.routeNativeElement!;
    const google = harness.routeDebugElement!.query(By.directive(GoogleSignIn)).componentInstance as GoogleSignIn;
    google.credential.emit('mock-google-credential');
    harness.detectChanges();
    expect(page.textContent).toContain('The frontend check passed');
    expect(page.textContent).not.toContain('mock-google-credential');
    expect(TestBed.inject(AuthSession).user()).toBeNull();
    expect(TestBed.inject(DemoSession).role()).toBeNull();
    expect(TestBed.inject(Router).url).toBe('/auth/sign-up');
    const choose = Array.from(page.querySelectorAll('button')).find(button => button.textContent?.includes('Choose a demo portal'))!;
    choose.click();
    expect(document.activeElement?.id).toBe('demo-heading');
    expect(page.querySelectorAll('.demo-entry')).toHaveLength(2);
  });

  it('blocks direct club API requests, even when a demo is active', async () => {
    TestBed.inject(DemoSession).start('admin');
    const request = TestBed.inject(HttpClient).post('/api/v1/auth/google/', { credential: 'mock-google-credential' });
    await expect(firstValueFrom(request)).rejects.toMatchObject({ kind: 'forbidden' });
  });
});
