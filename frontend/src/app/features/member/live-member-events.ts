import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, effect, inject, input, signal, untracked } from '@angular/core';
import { EventsApi, type EventAttendance } from '../../data-access/api/events-api';
import { BookingsApi, type MemberTrainingProgram, type TrainingEnrollment } from '../../data-access/api/bookings-api';
import type { ApiError } from '../../data-access/api/api-error';
import type { EventRegistration, PublicEvent } from '../../data-access/models/events';
import { Dialog } from '../../shared/ui/dialog';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { CoachPhoto } from '../public/coach-photo';
import { originalCataloguePhoto } from '../public/original-catalogue-photo';
import { memberAction, memberList } from './live-member-data';

@Component({
  selector: 'scx-live-member-events',
  imports: [DatePipe, TitleCasePipe, Dialog, LiveCataloguePanel, CoachPhoto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-member-events.html',
  styleUrl: './live-member.scss',
})
export class LiveMemberEvents {
  readonly training = input(false);
  readonly attendanceOnly = input(false);
  protected readonly originalPhoto = originalCataloguePhoto;
  private readonly events = inject(EventsApi);
  private readonly bookings = inject(BookingsApi);
  protected readonly registrations = memberList<EventRegistration>(query => this.events.listOwnRegistrations(query), {}, false);
  protected readonly catalogue = memberList<PublicEvent>(
    query => this.events.list({ ...query, from: this.from, sort: 'startsAt' }), {}, false,
  );
  protected readonly attendance = memberList<EventAttendance>(query => this.events.listOwnEventAttendance(query), {}, false);
  protected readonly enrollments = memberList(query => this.bookings.listOwnEnrollments(query), {}, false);
  protected readonly programs = memberList(query => this.bookings.listTrainingPrograms(query), {}, false);
  protected readonly trainingWithdrawal = signal<TrainingEnrollment | null>(null);
  protected readonly blockerLabels = {
    already_enrolled: 'Already enrolled', member_ineligible: 'Active member account required',
    membership_required: 'Active paid membership required', program_full: 'Program full',
  };
  protected readonly action = memberAction();
  protected readonly withdrawal = signal<EventRegistration | null>(null);
  protected readonly registered = signal<ReadonlySet<string>>(new Set());
  private readonly from = new Date().toISOString();

  constructor() {
    effect(() => {
      const training = this.training();
      const attendanceOnly = this.attendanceOnly();
      untracked(() => {
        if (attendanceOnly) this.attendance.load();
        else if (training) { this.attendance.load(); this.enrollments.load(); this.programs.load(); }
        else { this.registrations.load(); this.catalogue.load(); }
      });
    });
  }

  protected canRegister(event: PublicEvent): boolean {
    return event.registrationAvailable === true && !this.registered().has(event.id) &&
      !this.registrations.rows().some(row => row.eventId === event.id);
  }

  protected enroll(program: MemberTrainingProgram) {
    this.action.run(this.bookings.enrollInTraining(program.id, program.enrollmentRevision),
      'Training enrollment confirmed.', () => this.refreshTraining(), error => this.refreshStaleTraining(error));
  }

  protected withdrawTraining(dialog: Dialog) {
    const row = this.trainingWithdrawal();
    if (row) this.action.run(this.bookings.withdrawTraining(row.id, row.revision), 'Training enrollment withdrawn.', () => {
      dialog.close();
      this.trainingWithdrawal.set(null);
      this.refreshTraining();
    }, error => this.refreshStaleTraining(error, dialog));
  }

  private refreshStaleTraining(error: ApiError, dialog?: Dialog) {
    if (error.details.code !== 'stale_enrollment') return;
    dialog?.close();
    this.trainingWithdrawal.set(null);
    this.refreshTraining();
  }

  private refreshTraining() {
    this.enrollments.refresh();
    this.programs.refresh();
  }

  protected register(event: PublicEvent) {
    this.action.run(this.events.register(event.id), 'Event registration confirmed.', () => {
      this.registered.update(ids => new Set([...ids, event.id]));
      this.refresh();
    });
  }

  protected withdraw(dialog: Dialog) {
    const row = this.withdrawal();
    if (row) this.action.run(this.events.withdraw(row.id), 'Registration withdrawn.', () => {
      dialog.close();
      this.withdrawal.set(null);
      this.refresh();
    });
  }

  protected canWithdraw(row: EventRegistration): boolean {
    return row.status === 'CONFIRMED' && !!row.eventStartsAt && Date.parse(row.eventStartsAt) > Date.now();
  }

  private refresh() {
    this.registrations.refresh();
    this.catalogue.refresh();
  }
}
