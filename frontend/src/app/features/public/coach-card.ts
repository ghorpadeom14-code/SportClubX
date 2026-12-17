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
      <article class="panel catalogue-card directory-card" scxSpotlightCard>
        <scx-coach-photo [src]="item.image?.src" [alt]="item.image?.alt ?? ''" [name]="item.name" />
        <div>
          @if (sportNames()) { <p class="sports">{{ sportNames() }}</p> }
          <h3>{{ item.name }}</h3>
          @if (item.specialization || item.description) { <p class="muted">{{ item.specialization ?? item.description }}</p> }
          @if (item.experience) { <p class="muted">{{ item.experience }}</p> }
          @if (item.qualifications.length) {
            <ul class="credentials">@for (label of item.qualifications.slice(0, 2); track $index) { <li>{{ label }}</li> }</ul>
          }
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
    .directory-card { height: 100%; display: flex; flex-direction: column; overflow: hidden; transition: border-color .2s, transform .2s; }
    .directory-card:is(:hover, :focus-within) { border-color: var(--accent-ink); transform: translateY(-3px); }
    .directory-card > div { min-inline-size: 0; flex: 1; display: flex; flex-direction: column; gap: .55rem; padding: clamp(1rem, 2vw, 1.5rem); overflow-wrap: anywhere; }
    .directory-card h3 { font: 800 clamp(1.35rem, 3vw, 1.9rem) / 1.12 var(--font-display); }
    .directory-card p { font-size: .9rem; }
    .directory-card .sports { color: var(--accent-ink); font-weight: 750; font-size: .78rem; }
    .directory-card .muted { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 3; overflow: hidden; }
    .credentials { display: flex; flex-wrap: wrap; gap: .3rem; padding: 0; margin: 0; list-style: none; }
    .credentials li { padding: .3rem .55rem; border-radius: var(--radius-sm); background: var(--surface-muted); font-size: .73rem; }
    .directory-card a { align-self: flex-start; margin-top: auto; }
    @media (prefers-reduced-motion: reduce) { .directory-card { transition: none; } .directory-card:is(:hover, :focus-within) { transform: none; } }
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
