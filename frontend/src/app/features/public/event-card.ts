import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { ImageFallback } from '../../shared/ui/image-fallback';
import { Icon } from '../../shared/ui/icon';
import { DatePipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import type { EventCardModel } from './public-preview';

@Component({
  selector: 'scx-event-card',
  imports: [DatePipe, Icon, ImageFallback, RouterLink],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel catalogue-card event">
      @if (event().photoUrl ?? event().media?.poster; as photo) {
        <div class="event-media media-skeleton" [class.catalogue-photo]="event().photoUrl">
          <img [src]="photo" [scxImageFallback]="photo" alt="" width="760" height="500" loading="lazy" decoding="async">
        </div>
      }
      <div class="event-body">
      <div class="event-top">
        <p class="kicker">{{ event().media?.name ?? event().kind }}</p>
        <span class="status-badge status-badge--warning">{{ event().registration }}</span>
      </div>
      <h3>{{ event().title }}</h3>
      @if (event().description) { <p class="muted event-desc">{{ event().description }}</p> }
      <dl class="event-meta">
        <div><dt><scx-icon name="calendar" /> Date</dt><dd>
          @if (event().startsAt; as startsAt) { <time [attr.datetime]="startsAt">{{ startsAt | date: 'medium' }}</time> }
          @else { {{ event().date }} }
        </dd></div>
        @if (event().venue) { <div><dt><scx-icon name="mapPin" /> Venue</dt><dd>{{ event().venue }}</dd></div> }
      </dl>
      @if (showDetails()) {
        <details>
          <summary>Event details</summary>
          @if (event().endsAt; as end) { <p>Ends {{ end | date: 'medium' }}</p> }
          @if (event().registrationClosesAt; as cutoff) { <p>Registration deadline {{ cutoff | date: 'medium' }}</p> }
          @if (event().capacity !== undefined) { <p>Published capacity {{ event().capacity }}</p> }
          @if (event().requiresMembership) { <p>Membership required.</p> }
          @if (event().registrationAvailable) {
            <a [routerLink]="['/member']" [queryParams]="{ section: 'events' }">Register in the Member portal</a>
          } @else { <p>Online registration is unavailable.</p> }
        </details>
      }
      @if (preview()) {
      <button type="button" class="button button--outline button--small event-cta"
        [attr.aria-label]="'Register interest in ' + event().title + ' (preview)'" (click)="register.emit(event())">
        Preview registration <scx-icon name="arrow" />
      </button>
      }
      </div>
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .event { overflow: hidden; display: flex; flex-direction: column; height: 100%; }
    .event-media { aspect-ratio: 2.15; }
    .event-media.catalogue-photo { aspect-ratio: 1.5; }
    .event-media img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .event-body { flex: 1; display: flex; flex-direction: column; padding: clamp(1rem, 2vw, 1.5rem); }
    .event:focus-within { border-color: var(--accent-ink); box-shadow: var(--elevation-shadow); }
    .event-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem; margin-bottom: .45rem; }
    .event h3 { font: 700 1.95rem / 1.1 var(--font-display); text-transform: uppercase; margin: .15rem 0 .4rem; }
    .event-desc { font-size: .85rem; }
    .event-meta { display: grid; gap: .45rem; margin-block: 1rem 1.15rem; padding-top: .85rem; border-top: 1px solid var(--border); }
    .event-meta div { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; font-size: .8rem; }
    .event-meta dt { display: inline-flex; align-items: center; gap: .35rem; color: var(--ink-muted); font-weight: 700; }
    .event-meta dt scx-icon { color: var(--accent-ink); }
    .event-meta dd { margin: 0; font-weight: 650; text-align: end; }
    summary {
      cursor: pointer; min-height: 44px; padding: .55rem .7rem;
      border-radius: var(--radius-sm);
      color: var(--accent-ink); font-size: .83rem; font-weight: 750;
      transition: background-color var(--motion-duration-standard) var(--motion-ease);
    }
    summary:hover, details[open] summary { background: var(--surface-muted); }
    details > p { margin-block-start: .45rem; padding-inline: .7rem; font-size: .82rem; }
    .event-cta { margin-top: auto; align-self: flex-start; }
  `],
})
export class EventCard {
  readonly event = input.required<EventCardModel>();
  readonly showDetails = input(false);
  readonly preview = input(false);
  readonly register = output<EventCardModel>();
}
