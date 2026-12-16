import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CoachEntry, SportEntry } from './directory-data';
import { SpotlightCardComponent } from '../../shared/components/spotlight-card';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { EditorialCard, EditorialPreview } from './editorial-card';

export interface CoachPreview extends EditorialPreview {
  readonly profileName?: string;
  readonly profileSlug?: string;
  readonly specialization?: string;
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
        @if (item.image; as image) { <img class="sport-photo" [src]="image.src" [alt]="image.alt" width="384" height="162" loading="lazy"> }
        <div>
          <h3>{{ item.name }}</h3>
          @if (sportNames()) { <p>{{ sportNames() }}</p> }
          @if (item.specialization || item.description) { <p class="muted">{{ item.specialization ?? item.description }}</p> }
          @if (item.qualifications.length) { <p class="muted">{{ item.qualifications.join(' · ') }}</p> }
          <a class="button button--outline button--small" [routerLink]="['/coaches', item.slug]">View profile <scx-icon name="arrow" /></a>
        </div>
      </article>
    } @else if (coach(); as model) {
    <scx-editorial-card [preview]="model">
      @if (model.profileName) { <div class="panel profile">
        <scx-icon name="team" class="profile-icon" />
        <div>
          <h3>{{ model.profileName }}</h3>
          <p class="muted">{{ model.specialization }}</p>
        </div>
      </div> }
      <button editorial-action [style.display]="model.profileName ? null : 'none'" type="button" class="button button--outline" (click)="profile.open()">
        Explore coaching profile <scx-icon name="diagonal" />
      </button>
      <a editorial-action routerLink="/coaches" class="text-link">Browse coaches <scx-icon name="arrow" /></a>
    </scx-editorial-card>

    <scx-dialog #profile [title]="model.profileName ?? 'Coaching'" description="Fictional Demo Mode coaching profile.">
      <dl>
        @if (model.specialization) { <dt>Specialization</dt><dd>{{ model.specialization }}</dd> }
        @if (model.experience) { <dt>Experience</dt><dd>{{ model.experience }}</dd> }
        <dt>Qualifications</dt><dd>{{ model.qualifications?.join(', ') || 'Pending confirmation' }}</dd>
      </dl>
      <a class="text-link" [routerLink]="['/coaches', model.profileSlug]" (click)="profile.close()">View profile <scx-icon name="arrow" /></a>
    </scx-dialog>
    }
  `,
  styles: [`
    :host { display: block; min-inline-size: 0; }
    .directory-card { height: 100%; display: grid; gap: .8rem; align-content: start; padding: clamp(1rem, 2vw, 1.35rem); }
    .sport-photo { width: 100%; height: auto; aspect-ratio: 2.4; object-fit: cover; border-radius: var(--radius-sm); }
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
  readonly sports = input<readonly SportEntry[]>([]);
  protected readonly sportNames = computed(() => this.sports().filter(sport => this.entry()?.sportIds.includes(sport.id)).map(sport => sport.name).join(' · '));
}
