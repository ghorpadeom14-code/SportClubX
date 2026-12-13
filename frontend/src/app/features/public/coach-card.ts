import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CoachEntry } from './directory-data';
import { SpotlightCardComponent } from '../../shared/components/spotlight-card';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { EditorialCard, EditorialPreview } from './editorial-card';

export interface CoachPreview extends EditorialPreview {
  readonly profileName: string;
  readonly specialization: string;
  readonly experience?: string;
  readonly qualifications?: readonly string[];
}

@Component({
  selector: 'scx-coach-card',
  imports: [RouterLink, Dialog, Icon, EditorialCard, SpotlightCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entry(); as item) {
      <article class="panel catalogue-card directory-card" scxSpotlightCard>
        <scx-icon name="team" class="profile-icon" />
        <div>
          <h3>{{ item.name }}</h3>
          @if (item.specialization || item.description) { <p class="muted">{{ item.specialization ?? item.description }}</p> }
          @if (item.qualifications.length) { <p class="muted">{{ item.qualifications.join(' · ') }}</p> }
          <a class="button button--outline button--small" [routerLink]="['/coaches', item.slug]">View profile <scx-icon name="arrow" /></a>
        </div>
      </article>
    } @else if (coach(); as model) {
    <scx-editorial-card [preview]="model">
      <div class="panel profile">
        <scx-icon name="team" class="profile-icon" />
        <div>
          <h3>{{ model.profileName }}</h3>
          <p class="muted">{{ model.specialization }}</p>
        </div>
      </div>
      <button editorial-action type="button" class="button button--outline" (click)="profile.open()">
        Explore coaching profile <scx-icon name="diagonal" />
      </button>
      <a editorial-action href="#events" class="text-link">Explore example sessions <scx-icon name="arrow" /></a>
    </scx-editorial-card>

    <scx-dialog #profile [title]="model.profileName" description="Example coaching profile. Club staff and credentials are pending confirmation.">
      <dl>
        <dt>Specialization</dt><dd>{{ model.specialization }}</dd>
        <dt>Experience</dt><dd>{{ model.experience ?? 'Pending confirmation' }}</dd>
        <dt>Qualifications</dt><dd>{{ model.qualifications?.join(', ') || 'Pending confirmation' }}</dd>
      </dl>
    </scx-dialog>
    }
  `,
  styles: [`
    :host { display: block; min-inline-size: 0; }
    .directory-card { height: 100%; display: flex; gap: .8rem; align-items: start; padding: clamp(1rem, 2vw, 1.35rem); }
    .directory-card > div { min-inline-size: 0; }
    .directory-card h3 { font-size: 1.07rem; line-height: 1.3; }
    .directory-card p { margin-block: .4rem; font-size: .85rem; }
    .directory-card a { margin-top: .45rem; }
    .profile { display: flex; align-items: center; gap: .8rem; padding: .95rem; margin-top: 1.1rem; }
    .profile-icon { display: grid; place-items: center; flex: none; width: 44px; height: 44px; border-radius: 50%; background: var(--surface-muted); color: var(--accent-ink); }
    h3 { font-size: .98rem; }
    .profile p { font-size: .83rem; margin-top: .2rem; }
    dl { margin: 1rem 0 0; font-size: .85rem; }
    dt { color: var(--accent-ink); font-weight: 800; }
    dd { margin: .15rem 0 .65rem; }
  `],
})
export class CoachCard {
  readonly entry = input<CoachEntry>();
  readonly coach = input<CoachPreview>();
}
