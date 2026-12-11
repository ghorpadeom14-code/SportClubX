import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { Icon } from '../ui/icon';

@Component({
  selector: 'scx-tagline-marquee',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="strip">
      <p class="sr-only">{{ phrases.join(' · ') }}</p>
      <div class="marquee-window" aria-hidden="true">
        <div class="track" [class.paused]="paused()">
          @for (copy of copies; track copy) {
            <div class="group">
              @for (phrase of phrases; track phrase) { <span>{{ phrase }} <b>✦</b></span> }
            </div>
          }
        </div>
      </div>
      <p class="static" aria-hidden="true">{{ phrases.join(' · ') }}</p>
      <button type="button" class="icon-button" [attr.aria-label]="paused() ? 'Resume moving tagline' : 'Pause moving tagline'"
        (click)="paused.update(value => !value)">
        <scx-icon [name]="paused() ? 'play' : 'pause'" />
      </button>
    </div>
  `,
  styles: [`
    :host { display: block; }
    .strip { position: relative; background: var(--electric-lime); color: var(--midnight-forest); --focus-ring: var(--midnight-forest); }
    .marquee-window { overflow: hidden; margin-inline-end: 4rem; }
    .track { display: flex; inline-size: max-content; animation: travel 30s linear infinite; }
    .track.paused { animation-play-state: paused; }
    .group { display: flex; flex: none; min-inline-size: 100vw; align-items: center; justify-content: space-around; min-block-size: 57px; }
    span, .static { font: 800 clamp(1.1rem, 2.25vw, 1.85rem) / 1.05 var(--font-display); letter-spacing: .065em; text-transform: uppercase; }
    span { padding-inline: clamp(1rem, 2.6vw, 3rem) 0; white-space: nowrap; }
    b { margin-inline-start: clamp(1rem, 2.6vw, 3rem); font: inherit; font-size: .76em; }
    .icon-button { position: absolute; inset: 50% .65rem auto auto; transform: translateY(-50%); border-color: rgb(9 25 24 / 32%); color: var(--midnight-forest); background: var(--electric-lime); }
    .icon-button:hover { background: var(--action-hover); }
    .static { display: none; }
    @keyframes travel { to { transform: translateX(-50%); } }
    @media (prefers-reduced-motion: reduce) {
      .marquee-window, button { display: none; }
      .static { display: block; padding: .8rem 1rem; text-align: center; line-height: 1.25; }
    }
  `],
})
export class TaglineMarquee {
  protected readonly phrases = ['Beyond the Game', 'Train Harder', 'Play Smarter', 'Unleash Your Potential'];
  protected readonly copies = [0, 1];
  protected readonly paused = signal(false);
}
