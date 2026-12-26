import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { map } from 'rxjs';
import { BookingsApi, type ReservationWrite } from '../../data-access/api/bookings-api';
import { FacilitiesApi } from '../../data-access/api/facilities-api';
import { SportsApi } from '../../data-access/api/sports-api';
import type { Reservation, TimeRange } from '../../data-access/models/participation';
import { Dialog } from '../../shared/ui/dialog';
import { collectPages } from '../public/directory-data';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { CoachPhoto } from '../public/coach-photo';
import { originalCataloguePhoto } from '../public/original-catalogue-photo';
import { memberAction, memberList, retryMemberRead } from './live-member-data';

@Component({
  selector: 'scx-live-member-bookings',
  imports: [DatePipe, TitleCasePipe, Dialog, LiveCataloguePanel, CoachPhoto, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-member-bookings.html',
  styleUrl: './live-member.scss',
})
export class LiveMemberBookings {
  private readonly api = inject(BookingsApi);
  private readonly facilitiesApi = inject(FacilitiesApi);
  private readonly sportsApi = inject(SportsApi);
  protected readonly history = memberList(query => retryMemberRead(this.api.listOwnReservations(query)));
  protected readonly facilities = rxResource({
    stream: () => collectPages(cursor => retryMemberRead(this.facilitiesApi.list({ limit: 100, cursor }))).pipe(
      map(items => items.filter(item => item.memberBookable))),
  });
  protected readonly sports = rxResource({
    stream: () => collectPages(cursor => retryMemberRead(this.sportsApi.list({ limit: 100, cursor }))),
  });
  protected readonly chosenFacility = signal('');
  protected readonly chosenSport = signal('');
  protected readonly duration = signal(60);
  protected readonly partySize = signal(1);
  protected readonly selectedFacility = computed(() =>
    this.facilities.hasValue() ? this.facilities.value().find(row => row.id === this.chosenFacility()) : undefined);
  protected readonly facilityPhoto = computed(() => originalCataloguePhoto('facilities', this.selectedFacility()?.slug));
  protected readonly eligibleSports = computed(() => this.sports.hasValue()
    ? this.sports.value().filter(sport => this.selectedFacility()?.sportIds.includes(sport.id)) : []);
  protected readonly month = signal<string | undefined>(undefined);
  protected readonly date = signal<string | undefined>(undefined);
  protected readonly selectedSlot = signal<TimeRange | null>(null);
  protected readonly move = signal<Reservation | null>(null);
  protected readonly cancel = signal<Reservation | null>(null);
  protected readonly action = memberAction();
  private attempt?: { fingerprint: string; key: string };

  private readonly criteria = computed(() => {
    const facility = this.selectedFacility();
    const sportId = this.chosenSport();
    const partySize = this.partySize();
    if (!facility || !this.eligibleSports().some(sport => sport.id === sportId) ||
        !Number.isInteger(partySize) || partySize < 1 || partySize > facility.capacity) return undefined;
    return { facilityId: facility.id, query: {
      sportId, partySize, durationMinutes: this.duration(), rescheduleId: this.move()?.id,
    } };
  });

  protected readonly calendar = rxResource({
    params: () => {
      const criteria = this.criteria();
      return criteria ? { ...criteria, month: this.month() } : undefined;
    },
    stream: ({ params }) => retryMemberRead(this.facilitiesApi.bookingCalendar(params.facilityId, params.query, params.month)),
  });

  protected readonly availability = rxResource({
    params: () => {
      const criteria = this.criteria();
      const date = this.date();
      return criteria && date ? { ...criteria, date } : undefined;
    },
    stream: ({ params }) => retryMemberRead(this.facilitiesApi.availableSlots(params.facilityId, params.query, params.date)),
  });

  protected readonly days = computed(() => {
    if (!this.calendar.hasValue()) return [];
    const data = this.calendar.value();
    const [year, month] = data.month.split('-').map(Number);
    const count = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const days = new Map(data.days.map(day => [day.date, day]));
    return Array.from({ length: count }, (_, index) => {
      const date = data.month + '-' + String(index + 1).padStart(2, '0');
      return days.get(date) ?? { date, status: 'NO_SLOTS' as const, availableSlots: 0 };
    });
  });
  protected readonly statusLabels = {
    AVAILABLE: 'Available', FULLY_BOOKED: 'Fully booked', UNAVAILABLE: 'Unavailable', NO_SLOTS: 'No eligible slots',
  };

  protected facilityName(id: string): string {
    return (this.facilities.hasValue() ? this.facilities.value().find(row => row.id === id)?.name : undefined) ?? 'Facility #' + id;
  }

  protected selectFacility(id: string): void {
    this.chosenFacility.set(id);
    const sports = this.eligibleSports();
    this.chosenSport.set(sports.length === 1 ? sports[0].id : '');
    this.resetCalendar();
  }

  protected changeMonth(month: string | null): void {
    if (!month) return;
    this.date.set(undefined);
    this.selectedSlot.set(null);
    this.month.set(month);
  }

  protected chooseDate(date: string, available: number): void {
    if (!available) return;
    this.selectedSlot.set(null);
    this.date.set(date);
  }

  protected changeSport(sport: string): void {
    this.chosenSport.set(sport);
    this.resetCalendar();
  }

  protected changeParty(party: number): void {
    this.partySize.set(party);
    this.resetCalendar();
  }

  protected changeDuration(duration: number): void {
    this.duration.set(duration);
    this.resetCalendar();
  }

  protected reserve(): void {
    const selection = this.criteria();
    const slot = this.selectedSlot();
    if (!selection || !slot || this.action.busy() ||
        !this.availability.hasValue() || !this.availability.value().slots.some(row => row.startsAt === slot.startsAt && row.endsAt === slot.endsAt)) return;
    const id = this.move()?.id;
    const draft: ReservationWrite = {
      facilityId: selection.facilityId, sportId: selection.query.sportId, partySize: selection.query.partySize, ...slot,
    };
    const fingerprint = JSON.stringify([id, draft]);
    if (this.attempt?.fingerprint !== fingerprint) this.attempt = { fingerprint, key: crypto.randomUUID() };
    this.action.run(this.api.reserve(draft, this.attempt.key, id), id ? 'Reservation rescheduled.' : 'Reservation confirmed.', () => {
      this.attempt = undefined;
      if (id) {
        this.move.set(null);
        this.date.set(undefined);
      }
      this.refresh();
    }, failure => {
      if (failure.kind === 'conflict') this.refreshAvailability();
    });
  }

  protected beginMove(booking: Reservation | null): void {
    this.move.set(booking);
    this.resetCalendar();
  }

  protected confirmCancel(dialog: Dialog): void {
    const booking = this.cancel();
    if (booking) this.action.run(this.api.cancelOwnReservation(booking.id), 'Reservation canceled.', () => {
      dialog.close();
      this.cancel.set(null);
      this.refresh();
    });
  }

  protected canChange(booking: Reservation): boolean {
    return booking.status === 'CONFIRMED' && Date.parse(booking.startsAt) - Date.now() > 12 * 60 * 60 * 1000;
  }

  protected availabilityError(cause: unknown): string {
    return cause instanceof Error ? cause.message : 'Availability could not be loaded.';
  }

  private resetCalendar(): void {
    this.action.error.set('');
    this.month.set(undefined);
    this.date.set(undefined);
    this.selectedSlot.set(null);
  }

  private refreshAvailability(): void {
    this.selectedSlot.set(null);
    this.calendar.reload();
    this.availability.reload();
  }

  private refresh(): void {
    this.history.refresh();
    this.refreshAvailability();
  }
}
