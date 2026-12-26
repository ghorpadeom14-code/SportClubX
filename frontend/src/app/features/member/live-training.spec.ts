import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LiveMemberEvents } from './live-member-events';

it('sends revisions and refreshes training availability and history after stale requests', () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(LiveMemberEvents);
  fixture.componentRef.setInput('training', true);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const page = fixture.nativeElement as HTMLElement;
  const programs = '/api/v1/member/training-programs/';
  const enrollments = '/api/v1/member/program-enrollments/';
  const program = { id: '7', slug: 'badminton-skills-academy', title: 'Badminton drills', sportName: 'Badminton', capacity: 1,
    remainingSeats: 1, enrollmentBlocker: null, enrollmentRevision: 0 };
  const flush = (url: string, items: unknown[]) => http.expectOne(req => req.url === url).flush({ items, nextCursor: null });
  flush('/api/v1/member/event-attendance/', []);
  flush(enrollments, []);
  flush(programs, [program]);
  fixture.detectChanges();
  expect(page.querySelector('scx-coach-photo img')?.getAttribute('src')).toBe('/images/originals/programs/badminton-skills-academy.webp');
  function enroll() {
    [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Enroll')!.click();
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    return http.expectOne({ method: 'POST', url: enrollments });
  }
  const first = enroll();
  expect(first.request.body).toEqual({ programId: '7', expectedRevision: 0 });
  first.flush({ code: 'program_full', message: 'This program is full.', requestId: 'fixture' },
    { status: 409, statusText: 'Conflict' });
  fixture.detectChanges();
  expect(page.querySelector('[role=alert]')?.textContent).toContain('This program is full.');
  const stale = { code: 'stale_enrollment', message: 'Your enrollment changed.', requestId: 'fixture' };
  enroll().flush(stale, { status: 409, statusText: 'Conflict' });
  flush(enrollments, [{ id: '8', programTitle: program.title, sportName: 'Tennis', status: 'WITHDRAWN', revision: 2 }]);
  flush(programs, [{ ...program, enrollmentRevision: 2 }]);
  fixture.detectChanges();
  expect(page.querySelector('[role=alert]')?.textContent).toContain('Your enrollment changed.');

  const current = enroll();
  expect(current.request.body).toEqual({ programId: '7', expectedRevision: 2 });
  current.flush({});
  const active = { id: '8', programTitle: program.title, sportName: 'Tennis', status: 'ACTIVE', canWithdraw: true, revision: 3 };
  flush(enrollments, [active]);
  flush(programs, [{ ...program, remainingSeats: 0, enrollmentBlocker: 'already_enrolled', enrollmentRevision: 3 }]);
  fixture.detectChanges();
  expect(page.textContent).toContain('Already enrolled');
  expect(page.textContent).toContain('Withdraw enrollment');

  const dialog = page.querySelector<HTMLDialogElement>('dialog[aria-label="Withdraw from training?"]')!;
  dialog.showModal = () => { dialog.open = true; };
  dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
  [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Withdraw enrollment')!.click();
  dialog.querySelector<HTMLButtonElement>('button.button--primary')!.click();
  http.expectOne('/api/v1/auth/csrf/').flush(null);
  const withdrawal = http.expectOne({ method: 'POST', url: enrollments + '8/withdrawal/' });
  expect(withdrawal.request.body).toEqual({ expectedRevision: 3 });
  withdrawal.flush(stale, { status: 409, statusText: 'Conflict' });
  flush(enrollments, [{ ...active, revision: 5 }]);
  flush(programs, [{ ...program, remainingSeats: 0, enrollmentBlocker: 'already_enrolled', enrollmentRevision: 5 }]);
  fixture.detectChanges();
  expect(dialog.open).toBe(false);
  expect(page.querySelector('.member-live [role=alert]')?.textContent).toContain('Your enrollment changed.');
  http.verify();
});
