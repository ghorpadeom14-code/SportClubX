import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { of } from 'rxjs';
import { routes } from '../../app.routes';
import { AuthSession } from '../../core/auth/auth-session';
import { DemoSession } from '../../core/auth/demo-session';
import { ReportsApi } from '../../data-access/api/reports-api';
import { DEMO_ACCESS_ENABLED } from '../../data-access/api/api-config';
import type { AccountSession, MemberProfile } from '../../data-access/models/identity';

const url = '/api/v1/member/profile/';
const account: AccountSession = {
  userId: '82', memberId: '27', email: 'member@example.invalid', portals: ['member'], capabilities: [], expiresAt: '2099-01-01T00:00:00Z',
};
const profile: MemberProfile = {
  userId: account.userId, id: '27', memberNo: 'M000027', firstName: 'Anika', lastName: 'Rao', displayName: 'Anika R.',
  email: account.email, phone: '+91 98765 43210', dateOfBirth: '2000-05-04', gender: '', address: '',
  dateJoined: '2024-01-01T12:00:00Z', lastLogin: null, isActive: true, status: 'ACTIVE', roles: ['member'],
  pictureUrl: 'https://lh3.googleusercontent.com/a/fixture', googleLinked: true,
  currentMembership: { id: '9', planVersionId: '3', planCode: 'GOLD', planName: 'Gold',
    effectiveStatus: 'ACTIVE', startsAt: '2026-01-01T12:00:00Z', endsAt: '2027-01-01T12:00:00Z', includedBenefits: ['Court access'] },
};

describe('Authenticated member profile', () => {
  let http: HttpTestingController;
  const user = signal<AccountSession | null>(account);
  const signOut = vi.fn(() => { user.set(null); return of(undefined); });

  beforeEach(() => {
    user.set(account);
    signOut.mockClear();
    TestBed.configureTestingModule({ providers: [
      provideRouter(routes, withComponentInputBinding()), provideHttpClient(), provideHttpClientTesting(),
      { provide: AuthSession, useValue: { user, restore: () => of(user()), signOut } },
      { provide: ReportsApi, useValue: { memberDashboard: () => of({}) } },
      { provide: DEMO_ACCESS_ENABLED, useValue: true },
    ] });
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    TestBed.inject(DemoSession).exitAll();
    http.verify();
  });

  async function nextRequest(method: string) {
    return vi.waitFor(() => http.expectOne({ method, url }));
  }

  const button = (scope: ParentNode, label: string) =>
    Array.from(scope.querySelectorAll('button')).find(item => item.textContent?.trim() === label)!;

  it('loads once in the shell, falls back to initials, and opens the shared profile from the account menu', async () => {
    const harness = await RouterTestingHarness.create('/member');
    const page = harness.routeNativeElement!;
    const request = await nextRequest('GET');
    expect(page.querySelector('summary')?.textContent).toContain('M');
    request.flush(profile);
    await harness.fixture.whenStable();
    harness.detectChanges();
    page.querySelector('summary img')!.dispatchEvent(new Event('error'));
    harness.detectChanges();
    expect(page.querySelector('summary')!.textContent).toContain('AR');
    expect(page.textContent).toContain('Anika Rao');
    expect(page.textContent).toContain(account.email);
    page.querySelector('summary')!.click();
    button(page, 'My profile').click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/member?section=account'));
    harness.detectChanges();
    expect(page.textContent).toContain('Court access');
    expect(page.textContent).toContain('Connected');
    http.expectNone(url);
  });

  it('shows loading and retry, validates edits, preserves failed drafts and updates the header after saving', async () => {
    const harness = await RouterTestingHarness.create('/member?section=account');
    const page = harness.routeNativeElement!;
    const request = await nextRequest('GET');
    expect(page.textContent).toContain('Loading your profile');
    request.flush({}, { status: 501, statusText: 'Unavailable' });
    await harness.fixture.whenStable();
    harness.detectChanges();
    button(page, 'Retry profile').click();
    (await nextRequest('GET')).flush({ ...profile, pictureUrl: null });
    await harness.fixture.whenStable();
    harness.detectChanges();
    const dialog = page.querySelector<HTMLDialogElement>('scx-member-profile-page dialog')!;
    dialog.showModal = () => { dialog.open = true; };
    dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
    button(page, 'Edit profile').click();
    const first = dialog.querySelector<HTMLInputElement>('#profile-firstName')!;
    const fill = (field: HTMLInputElement, value: string) => {
      field.value = value;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const submit = () => {
      dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
      harness.detectChanges();
    };
    fill(first, '');
    submit();
    expect(dialog.textContent).toContain('First name is required');
    http.expectNone(url);
    fill(first, 'Mira');
    button(dialog, 'Cancel').click();
    harness.detectChanges();
    expect(dialog.textContent).toContain('Discard your unsaved changes?');
    button(dialog, 'Keep editing').click();
    harness.detectChanges();
    submit();
    const save = await nextRequest('PATCH');
    expect(save.request.body).toEqual({ firstName: 'Mira' });
    expect(button(dialog, 'Saving…').disabled).toBe(true);
    submit();
    http.expectNone(url);
    save.flush({ code: 'validation_error', message: 'Review these fields.', requestId: 'fixture', fields: { firstName: ['Backend field error.'] } },
      { status: 422, statusText: 'Unprocessable Entity' });
    harness.detectChanges();
    expect(dialog.textContent).toContain('Backend field error');
    expect(first.value).toBe('Mira');
    submit();
    (await nextRequest('PATCH')).flush({ ...profile, pictureUrl: null, firstName: 'Mira' });
    harness.detectChanges();
    expect(page.querySelector('summary')?.textContent).toContain('MR');
    expect(page.textContent).toContain('Mira Rao');
  });

  it('keeps the selected DOB through save, a fresh fetch, and reopening the editor', async () => {
    const route = '/member?section=account';
    const dateOfBirth = '2000-05-14';
    const harness = await RouterTestingHarness.create(route);
    (await nextRequest('GET')).flush(profile);
    await harness.fixture.whenStable();
    harness.detectChanges();

    const openEditor = () => {
      const page = harness.routeNativeElement!;
      const dialog = page.querySelector<HTMLDialogElement>('scx-member-profile-page dialog')!;
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
      button(page, 'Edit profile').click();
      harness.detectChanges();
      return dialog;
    };
    const dialog = openEditor();
    const input = dialog.querySelector<HTMLInputElement>('#profile-dateOfBirth')!;
    input.value = dateOfBirth;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    const request = await nextRequest('PATCH');
    expect(request.request.body).toEqual({ dateOfBirth });
    request.flush({ ...profile, dateOfBirth });
    harness.detectChanges();
    const displayedDob = () => harness.routeNativeElement!.querySelector('time')?.textContent;
    expect(displayedDob()).toBe(dateOfBirth);

    await harness.navigateByUrl('/');
    await harness.navigateByUrl(route);
    (await nextRequest('GET')).flush({ ...profile, dateOfBirth });
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(displayedDob()).toBe(dateOfBirth);
    expect(openEditor().querySelector<HTMLInputElement>('#profile-dateOfBirth')!.value).toBe(dateOfBirth);
  });

  it('uses the existing logout and denies Admin access to the member', async () => {
    const harness = await RouterTestingHarness.create('/admin');
    expect(TestBed.inject(Router).url).toBe('/member');
    (await nextRequest('GET')).flush(profile);
    await harness.navigateByUrl('/member?section=settings');
    const page = harness.routeNativeElement!;
    button(page.querySelector('main')!, 'Sign out').click();
    await vi.waitFor(() => expect(TestBed.inject(Router).url).toBe('/'));
    expect(signOut).toHaveBeenCalledOnce();
  });

  it('leaves the demo account on sample data without a real profile request', async () => {
    user.set(null);
    TestBed.inject(DemoSession).start('member');
    const harness = await RouterTestingHarness.create('/member?section=account');
    expect(harness.routeNativeElement?.textContent).toContain('Fictional member profile');
    http.expectNone(url);
  });
});
