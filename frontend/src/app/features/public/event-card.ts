import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../shared/ui/icon';
import { EventPreview } from './public-preview';

@Component({
  selector: 'scx-event-card',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="panel event">
      <div class="event-top">
        <p class="kicker">{{ event().type }}</p>
        <span class="event-status">{{ event().registration }}</span>
      </div>
      <h3>{{ event().title }}</h3>
      <p class="muted event-desc">{{ event().description }}</p>
      <dl class="event-meta">
        <div><dt><scx-icon name="calendar" /> Date</dt><dd>{{ event().date }}</dd></div>
        <div><dt><scx-icon name="mapPin" /> Venue</dt><dd>{{ event().venue }}</dd></div>
      </dl>
      <button type="button" class="button button--outline button--small event-cta" (click)="register.emit(event())">
        Register interest <scx-icon name="arrow" />
      </button>
    </article>
  `,
  styles: [`
    :host { display: block; min-width: 0; }
    .event { padding: clamp(1rem, 2vw, 1.5rem); display: flex; flex-direction: column; height: 100%; transition: transform var(--motion-duration-standard) var(--motion-ease), box-shadow var(--motion-duration-standard) var(--motion-ease), border-color var(--motion-duration-standard) var(--motion-ease); }
    @media (hover: hover) and (pointer: fine) { .event:hover { transform: translateY(-2px); box-shadow: var(--elevation-shadow); border-color: var(--accent-ink); } }
    @media (prefers-reduced-motion: reduce) { .event:hover { transform: none; } }
    .event-top { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .4rem; margin-bottom: .45rem; }
    .event-status { padding: .18rem .55rem; border-radius: 999px; font-size: .68rem; font-weight: 750; background: var(--surface-muted); color: var(--ink-muted); }
    .event h3 { font: 700 1.95rem / 1.1 var(--font-display); text-transform: uppercase; margin: .15rem 0 .4rem; }
    .event-desc { font-size: .85rem; }
    .event-meta { display: grid; gap: .45rem; margin-block: 1rem 1.15rem; padding-top: .85rem; border-top: 1px solid var(--border); }
    .event-meta div { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; font-size: .8rem; }
    .event-meta dt { display: inline-flex; align-items: center; gap: .35rem; color: var(--ink-muted); font-weight: 700; }
    .event-meta dt scx-icon { color: var(--accent-ink); }
    .event-meta dd { margin: 0; font-weight: 650; text-align: end; }
    .event-cta { margin-top: auto; align-self: flex-start; }
  `],
})
export class EventCard {
  readonly event = input.required<EventPreview>();
  readonly register = output<EventPreview>();
}
