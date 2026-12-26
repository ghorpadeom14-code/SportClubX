import { DatePipe, TitleCasePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { map } from 'rxjs';
import { BookingsApi, type ReservationWrite } from '../../data-access/api/bookings-api';
import { FacilitiesApi, type AvailabilityQuery } from '../../data-access/api/facilities-api';
import { SportsApi } from '../../data-access/api/sports-api';
import type { Reservation, TimeRange } from '../../data-access/models/participation';
import { Dialog } from '../../shared/ui/dialog';
import { collectPages } from '../public/directory-data';
import { LiveCataloguePanel } from '../public/live-catalogue-panel';
import { CoachPhoto } from '../public/coach-photo';
import { originalCataloguePhoto } from '../public/original-catalogue-photo';
import { memberAction, memberList } from './live-member-data';

@Component({
  selector: 'scx-live-member-bookings',
  imports: [DatePipe, TitleCasePipe, Dialog, LiveCataloguePanel, CoachPhoto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-member-bookings.html',
  styleUrl: './live-member.scss',
})
export class LiveMemberBookings {
  private readonly api = inject(BookingsApi);
  private readonly facilitiesApi = inject(FacilitiesApi);
  private readonly sportsApi = inject(SportsApi);
  protected readonly history = memberList(query => this.api.listOwnReservations(query));
  protected readonly facilities = rxResource({
    stream: () => collectPages(cursor => this.facilitiesApi.list({ limit: 100, cursor })).pipe(
      map(items => items.filter(item => item.memberBookable))),
  });
  protected readonly sports = rxResource({ stream: () => collectPages(cursor => this.sportsApi.list({ limit: 100, cursor })) });
  protected readonly chosenFacility = signal('');
  protected readonly selectedFacility = computed(() =>
    this.facilities.hasValue() ? this.facilities.value().find(row => row.id === this.chosenFacility()) : undefined);
  protected readonly facilityPhoto = computed(() => originalCataloguePhoto('facilities', this.selectedFacility()?.slug));
  protected readonly eligibleSports = computed(() => this.sports.hasValue()
    ? this.sports.value().filter(sport => this.selectedFacility()?.sportIds.includes(sport.id)) : []);
  protected readonly query = signal<{ facilityId: string; bounds: AvailabilityQuery } | undefined>(undefined);
  protected readonly availability = rxResource({
    params: this.query, stream: ({ params }) => this.facilitiesApi.availability(params.facilityId, params.bounds),
  });
  protected readonly move = signal<Reservation | null>(null);
  protected readonly cancel = signal<Reservation | null>(null);
  protected readonly action = memberAction();
  private retry: { fingerprint: string; key: string } | undefined;

  protected facilityName(id: string): string {
    return (this.facilities.hasValue() ? this.facilities.value().find(row => row.id === id)?.name : undefined) ?? 'Facility #' + id;
  }

  protected search(facilityId: string, sportId: string, day: string, minutes: number, partySize: number): void {
    this.action.error.set('');
    const from = new Date(day + 'T00:00:00+05:30');
    const to = new Date(from.getTime() + 24 * 60 * 60 * 1000);
    const facility = this.facilities.value()?.find(row => row.id === facilityId);
    if (!facility?.sportIds.includes(sportId) || !Number.isFinite(from.getTime()) ||
        !Number.isInteger(minutes) || minutes < 1 || minutes > 1440 ||
        !Number.isInteger(partySize) || partySize < 1 || partySize > facility.capacity) {
      this.action.error.set('Choose a facility, supported sport, date, duration and party size within facility capacity.');
      return;
    }
    this.query.set({ facilityId, bounds: { sportId, from: from.toISOString(), to: to.toISOString(), durationMinutes: minutes, partySize } });
  }

  protected reserve(slot: TimeRange): void {
    const selection = this.query();
    if (!selection || this.action.busy()) return;
    const id = this.move()?.id;
    const draft: ReservationWrite = {
      facilityId: selection.facilityId, sportId: selection.bounds.sportId, partySize: selection.bounds.partySize, ...slot,
    };
    const fingerprint = JSON.stringify([id, draft]);
    if (this.retry?.fingerprint !== fingerprint) this.retry = { fingerprint, key: crypto.randomUUID() };
    this.action.run(this.api.reserve(draft, this.retry.key, id), id ? 'Reservation rescheduled.' : 'Reservation confirmed.', () => {
      this.retry = undefined;
      this.move.set(null);
      this.refresh();
    });
  }

  protected beginMove(booking: Reservation): void {
    this.move.set(booking);
    this.query.set(undefined);
    this.action.error.set('');
  }

  protected confirmCancel(dialog: Dialog): void {
    const booking = this.cancel();
    if (booking) this.action.run(this.api.cancelOwnReservation(booking.id), 'Reservation canceled.', () => {
      dialog.close();
      this.cancel.set(null);
      this.refresh();
    });
  }

  protected canChange(booking: Reservation) {
    return booking.status === 'CONFIRMED' && Date.parse(booking.startsAt) - Date.now() > 12 * 60 * 60 * 1000;
  }

  protected availabilityError(cause: unknown): string {
    if (cause instanceof Error) return cause.message;
    return 'Availability could not be loaded.';
  }

  private refresh(): void {
    this.history.refresh();
    this.availability.reload();
  }
}
