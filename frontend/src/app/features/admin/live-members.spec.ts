import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LiveMembers } from './live-members';

it('loads live member details and persists profile edits through the Admin API', async () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(LiveMembers);
  const http = TestBed.inject(HttpTestingController);
  const path = '/api/v1/admin/members/';
  const member = {
    id: '7', memberNo: 'M000007', displayName: 'Live Member', email: 'fixture@example.invalid',
    firstName: '', lastName: '', phone: '', dateOfBirth: null, gender: '', address: '', isActive: true, status: 'ACTIVE',
  };
  const element = fixture.nativeElement as HTMLElement;
  fixture.detectChanges();
  http.expectOne(req => req.url === path).flush({ items: [member], nextCursor: null });
  fixture.detectChanges();
  const dialog = element.querySelector<HTMLDialogElement>('dialog[aria-label="Member details"]')!;
  dialog.showModal = () => { dialog.open = true; };
  const click = (label: string) => [...element.querySelectorAll('button')]
    .find(button => button.textContent?.trim() === label)!.click();
  click('View details');
  fixture.detectChanges();
  const details = await vi.waitFor(() => http.expectOne(path + '7/'));
  details.flush(member);
  await fixture.whenStable();
  fixture.detectChanges();
  expect(dialog.textContent).toContain(member.email);
  click('Edit member');
  fixture.detectChanges();
  const form = dialog.querySelector('form')!;
  form.querySelector<HTMLInputElement>('[name="firstName"]')!.value = 'Mira';
  form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
  http.expectOne('/api/v1/auth/csrf/').flush(null);
  const update = http.expectOne({ method: 'PATCH', url: path + '7/' });
  expect(update.request.body).toEqual({ firstName: 'Mira' });
  update.flush({ ...member, firstName: 'Mira' });
  http.expectOne(req => req.url === path).flush({ items: [member], nextCursor: null });
  fixture.detectChanges();
  expect(dialog.textContent).toContain('Mira');
  http.verify();
});
