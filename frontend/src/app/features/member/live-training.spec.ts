import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { LiveMemberEvents } from './live-member-events';

it('shows a capacity conflict and refreshes availability and history after enrollment', () => {
  TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] });
  const fixture = TestBed.createComponent(LiveMemberEvents);
  fixture.componentRef.setInput('training', true);
  fixture.detectChanges();
  const http = TestBed.inject(HttpTestingController);
  const page = fixture.nativeElement as HTMLElement;
  const programs = '/api/v1/member/training-programs/';
  const enrollments = '/api/v1/member/program-enrollments/';
  const program = { id: '7', title: 'Tennis drills', sportName: 'Tennis', capacity: 1,
    remainingSeats: 1, enrollmentBlocker: null };
  const flush = (url: string, items: unknown[]) => http.expectOne(req => req.url === url).flush({ items, nextCursor: null });
  flush('/api/v1/member/event-attendance/', []);
  flush(enrollments, []);
  flush(programs, [program]);
  fixture.detectChanges();
  function enroll() {
    [...page.querySelectorAll('button')].find(button => button.textContent?.trim() === 'Enroll')!.click();
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    return http.expectOne({ method: 'POST', url: enrollments });
  }
  enroll().flush({ code: 'program_full', message: 'This program is full.', requestId: 'fixture' },
    { status: 409, statusText: 'Conflict' });
  fixture.detectChanges();
  expect(page.querySelector('[role=alert]')?.textContent).toContain('This program is full.');
  enroll().flush({});
  flush(enrollments, [{ id: '8', programTitle: program.title, sportName: 'Tennis', status: 'ACTIVE', canWithdraw: true }]);
  flush(programs, [{ ...program, remainingSeats: 0, enrollmentBlocker: 'already_enrolled' }]);
  fixture.detectChanges();
  expect(page.textContent).toContain('Already enrolled');
  expect(page.textContent).toContain('Withdraw enrollment');
  http.verify();
});
