import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { CoachEntry, SportEntry } from './directory-data';
import { SpotlightCardComponent } from '../../shared/components/spotlight-card';
import { Dialog } from '../../shared/ui/dialog';
import { Icon } from '../../shared/ui/icon';
import { EditorialCard, EditorialPreview } from './editorial-card';
import { CoachPhoto } from './coach-photo';

export interface CoachPreview extends EditorialPreview {
  readonly profileName?: string;
  readonly profileSlug?: string;
  readonly specialization?: string;
  readonly experience?: string;
  readonly qualifications?: readonly string[];
}

@Component({
  selector: 'scx-coach-card',
  imports: [RouterLink, Dialog, Icon, EditorialCard, SpotlightCardComponent, CoachPhoto],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entry(); as item) {
      <article class="panel catalogue-card directory-card coach-profile-card" scxSpotlightCard>
        <scx-coach-photo frame="portrait" [src]="item.image?.src" [alt]="item.image?.alt ?? ''" [name]="item.name" [eager]="priority()" />
        <div class="coach-content">
          <div class="coach-identity">
            @if (sportNames()) { <p class="sports-badge">{{ sportNames() }}</p> }
            @if (item.specialization) { <p class="specialization-badge">{{ item.specialization }}</p> }
            <h3>{{ item.name }}</h3>
          </div>
          @if (item.description) { <p class="biography">{{ item.description }}</p> }
          <div class="coach-highlights">
            @if (item.experience) { <p class="experience"><span>Experience</span>{{ item.experience }}</p> }
            @if (item.qualifications.length) {
              <ul class="credentials" aria-label="Published qualifications">
                @for (label of item.qualifications.slice(0, 2); track $index) { <li>{{ label }}</li> }
              </ul>
            }
          </div>
          <a class="button button--primary button--small profile-link" [routerLink]="['/coaches', item.slug]">
            View Profile <scx-icon name="arrow" />
          </a>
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
    .directory-card { min-inline-size: 0; height: 100%; display: flex; flex-direction: column; overflow: hidden; transition: border-color .2s, transform .2s; }
    .directory-card:is(:hover, :focus-within) { border-color: var(--accent-ink); transform: translateY(-3px); }
    .coach-profile-card { display: grid; grid-template-columns: minmax(7.5rem, .78fr) minmax(0, 1.42fr); align-items: stretch; }
    .coach-profile-card scx-coach-photo { inline-size: 100%; block-size: 100%; min-block-size: 13rem; }
    .coach-content { min-inline-size: 0; display: flex; flex-direction: column; align-items: flex-start; gap: .65rem; padding: clamp(.85rem, 1.7vw, 1.25rem); overflow-wrap: anywhere; }
    .coach-identity { display: grid; gap: .4rem; inline-size: 100%; }
    .coach-identity h3 { font: 800 clamp(1.25rem, 2vw, 1.7rem) / 1.06 var(--font-display); }
    .sports-badge, .specialization-badge { width: fit-content; max-inline-size: 100%; color: var(--accent-ink); font-weight: 750; font-size: .73rem; }
    .specialization-badge { border: 1px solid var(--border); border-radius: 999px; padding: .18rem .5rem; }
    .biography { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; font-size: .82rem; line-height: 1.48; }
    .coach-highlights { display: grid; gap: .5rem; inline-size: 100%; }
    .experience { display: grid; gap: .08rem; font-size: .76rem; color: var(--ink-muted); }
    .experience span { color: var(--accent-ink); font-size: .67rem; font-weight: 800; text-transform: uppercase; letter-spacing: .06em; }
    .credentials { display: flex; flex-wrap: wrap; gap: .3rem; padding: 0; margin: 0; list-style: none; }
    .credentials li { padding: .3rem .55rem; border-radius: var(--radius-sm); background: var(--surface-muted); font-size: .73rem; }
    .profile-link { margin-block-start: auto; }
    @media (prefers-reduced-motion: reduce) { .directory-card { transition: none; } .directory-card:is(:hover, :focus-within) { transform: none; } }
    @media (max-width: 640px) {
      .coach-profile-card { grid-template-columns: minmax(5.25rem, 29%) minmax(0, 1fr); align-items: start; }
      .coach-profile-card scx-coach-photo { inline-size: calc(100% - .55rem); block-size: auto; min-block-size: 0; margin: .65rem 0 .65rem .55rem; border-radius: var(--radius-sm); }
      .coach-content { padding: .7rem; gap: .45rem; }
      .coach-identity { gap: .25rem; }
    }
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
  readonly sports = input<readonly Pick<SportEntry, 'id' | 'name'>[]>([]);
  readonly priority = input(false);
  protected readonly sportNames = computed(() => this.sports().filter(sport => this.entry()?.sportIds.includes(sport.id)).map(sport => sport.name).join(' · '));
}
