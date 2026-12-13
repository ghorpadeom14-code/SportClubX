import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PreviewState } from '../../shared/ui/preview-state';
import { ImageFallback } from '../../shared/ui/image-fallback';
import { DemoConfirm } from './demo-confirm';
import { dateAfter, demoCatalogue, demoFacilities, localDay, type DemoTraining } from './member-demo-data';
import { MemberDemoStore } from './member-demo-store';

@Component({
  selector: 'scx-demo-activities',
  imports: [DatePipe, NgTemplateOutlet, RouterLink, DemoConfirm, PreviewState, ImageFallback],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './demo-activities.html',
  styleUrl: './member-demo.scss',
})
export class DemoActivities {
  readonly section = input.required<string>();
  protected readonly store = inject(MemberDemoStore);
  protected readonly sports = demoCatalogue;
  protected readonly facilities = demoFacilities;
  protected readonly facilityId = signal<string>(demoFacilities[0].id);
  protected readonly firstDay = localDay(new Date());
  protected readonly lastDay = localDay(dateAfter(13));
  protected readonly date = signal(localDay(dateAfter(1)));
  protected readonly selectedSlot = signal('');
  protected readonly query = signal('');
  protected readonly sportFilter = signal('');
  protected readonly enrollmentFilter = signal('');
  protected readonly calendar = signal(false);
  protected readonly latestFirst = signal(false);
  protected readonly facility = computed(() => this.facilities.find(facility => facility.id === this.facilityId()));
  protected readonly slots = computed(() => this.store.availableSlots(this.facilityId(), this.date()));
  protected readonly history = computed(() => this.store.data().bookings
    .filter(booking => !this.store.upcomingBookings().some(item => item.id === booking.id))
    .sort((a, b) => b.startsAt.localeCompare(a.startsAt)));
  protected readonly availableSports = computed(() => this.sports.filter(sport =>
    this.matches(sport.name, sport.type, sport.coach) &&
    (!this.enrollmentFilter() || this.joinedSport(sport.id) === (this.enrollmentFilter() === 'enrolled'))));
  protected readonly schedule = computed(() => this.store.upcomingTraining()
    .filter(session => (!this.sportFilter() || session.sport === this.sportFilter()) &&
      this.matches(session.name, session.coach, session.facility))
    .sort((a, b) => (this.latestFirst() ? -1 : 1) * a.startsAt.localeCompare(b.startsAt)));
  protected readonly days = computed(() => {
    const days = new Map<string, DemoTraining[]>();
    for (const session of this.schedule()) {
      const day = localDay(new Date(session.startsAt));
      const list = days.get(day) ?? [];
      list.push(session);
      days.set(day, list);
    }
    return [...days.values()];
  });

  protected joinedSport(id: string): boolean { return this.store.data().enrolled.includes(id); }
  protected joinedSession(id: string): boolean { return this.store.data().joined.includes(id); }
  protected facilityName(id: string): string { return this.facilities.find(item => item.id === id)?.name ?? 'Club facility'; }
  protected chooseFacility(id: string): void { this.facilityId.set(id); this.selectedSlot.set(''); }
  protected chooseDate(day: string): void { this.date.set(day); this.selectedSlot.set(''); }

  protected changeSport(confirm: DemoConfirm, id: string, name: string): void {
    confirm.open((this.joinedSport(id) ? 'Leave ' : 'Enroll in ') + name, () => this.store.toggleSport(id));
  }

  protected changeTraining(confirm: DemoConfirm, id: string, name: string): void {
    confirm.open((this.joinedSession(id) ? 'Cancel ' : 'Join ') + name, () => this.store.toggleTraining(id));
  }

  protected cancelBooking(confirm: DemoConfirm, id: string): void {
    confirm.open('Cancel this demo booking', () => this.store.cancelBooking(id));
  }

  protected createBooking(confirm: DemoConfirm): void {
    const facility = this.facilityId();
    const day = this.date();
    const slot = this.selectedSlot();
    confirm.open('Confirm sample booking at ' + this.facilityName(facility), () => {
      const error = this.store.book(facility, day, slot);
      if (!error) this.selectedSlot.set('');
      return error;
    });
  }

  private matches(...values: string[]): boolean {
    return values.join(' ').toLocaleLowerCase().includes(this.query().trim().toLocaleLowerCase());
  }
}
