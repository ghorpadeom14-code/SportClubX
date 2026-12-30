import { ChangeDetectionStrategy, Component, computed, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { facilityKinds, type FacilityEntry } from './directory-data';
import { Icon } from '../../shared/ui/icon';
import { EditorialCard, EditorialPreview } from './editorial-card';
import type { SportEntry } from './directory-data';

export interface FacilityPreview extends EditorialPreview {
  readonly name: string;
  readonly type: string;
  readonly availability: string;
  readonly amenities: readonly string[];
}

@Component({
  selector: 'scx-facility-card',
  imports: [RouterLink, Icon, EditorialCard],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entry(); as item) {
      <article class="panel catalogue-card directory-card">
        @if (!failed() && item.image; as image) {
          <div class="card-media media-skeleton">
            <img [src]="image.src" [alt]="image.alt" width="1200" height="800" [attr.loading]="priority() ? 'eager' : 'lazy'" decoding="async" (error)="failed.set(true)">
          </div>
        } @else {
          <div class="card-media facility-placeholder" aria-hidden="true"><scx-icon name="court" /></div>
        }
        <div class="card-content">
          <p class="kicker">{{ kinds[item.facilityKind] }}</p>
          <h3>{{ item.name }}</h3>
          @if (sportNames()) { <p class="related-sports">{{ sportNames() }}</p> }
          @if (item.description) { <p class="muted">{{ item.description }}</p> }
          @if (item.capacity !== undefined) { <p class="muted">Capacity {{ item.capacity }}</p> }
          @if (item.amenities?.length) { <p class="muted">{{ item.amenities?.join(' · ') }}</p> }
          @if (item.memberBookable) { <span class="status-badge bookable-badge">Member booking</span> }
          <div class="facility-actions">
            <a class="button button--outline button--small" [routerLink]="['/facilities', item.slug]">View details <scx-icon name="arrow" /></a>
            @if (item.memberBookable) {
              <a class="button button--primary button--small" routerLink="/member" [queryParams]="{ section: 'reservations' }">
                Book facility <scx-icon name="diagonal" />
              </a>
            }
          </div>
        </div>
      </article>
    } @else if (facility(); as model) {
    <scx-editorial-card [preview]="model">
      <div class="panel facility-specs">
        <div class="facility-header">
          <div><h3>{{ model.name }}</h3><p class="muted">{{ model.type }}</p></div>
          <span class="status-badge status-badge--warning">{{ model.availability }}</span>
        </div>
        <ul aria-label="Example facility amenities">
          @for (item of model.amenities; track item) {
            <li><scx-icon name="check" /> {{ item }}</li>
          }
        </ul>
      </div>
      <a editorial-action class="button button--outline" routerLink="/member">Preview booking <scx-icon name="diagonal" /></a>
      <a editorial-action class="text-link" href="#membership">See membership options <scx-icon name="arrow" /></a>
    </scx-editorial-card>
    }
  `,
  styles: [`
    :host { display: block; min-inline-size: 0; }
    .directory-card { min-inline-size: 0; height: 100%; overflow: hidden; display: grid; grid-template-columns: minmax(0, .92fr) minmax(0, 1.08fr); align-items: stretch; }
    .card-media { inline-size: 100%; min-inline-size: 0; overflow: hidden; aspect-ratio: 3 / 2; background: var(--surface-muted); }
    .facility-placeholder { display: grid; place-items: center; min-block-size: 12rem; background: var(--surface-muted); color: var(--accent-ink); }
    .facility-placeholder scx-icon { inline-size: 2.5rem; block-size: 2.5rem; }
    .directory-card img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .card-content { min-inline-size: 0; display: flex; flex-direction: column; align-items: start; gap: .5rem; padding: clamp(.9rem, 1.8vw, 1.35rem); }
    .card-content .facility-actions { position: relative; z-index: 1; display: flex; flex-wrap: wrap; gap: .45rem; margin-block-start: auto; padding-block-start: .4rem; }
    .facility-actions .button { flex: 1 1 auto; }
    .card-content h3 { font: 700 1.85rem / 1.05 var(--font-display); }
    .card-content .muted { font-size: .86rem; }
    .related-sports { color: var(--accent-ink); font-size: .78rem; font-weight: 750; }
    .bookable-badge { font-size: .68rem; }
    .facility-specs { margin-top: 1.1rem; padding: .9rem 1rem; display: grid; gap: .65rem; }
    .facility-header { display: flex; align-items: flex-start; flex-wrap: wrap; justify-content: space-between; gap: .5rem .75rem; }
    h3 { font-size: 1rem; }
    .facility-header p { font-size: .78rem; margin-top: .15rem; }
    ul { display: flex; flex-wrap: wrap; gap: .45rem .9rem; list-style: none; padding: 0; font-size: .82rem; }
    li { display: inline-flex; align-items: center; gap: .35rem; }
    li scx-icon { color: var(--accent-ink); }
    @media (max-width: 900px) {
      .directory-card { grid-template-columns: minmax(0, 1fr); }
      .card-content { padding: .85rem; }
    }
    @media (max-width: 640px) {
      .card-media { aspect-ratio: 16 / 9; max-block-size: 11rem; }
      .facility-placeholder { min-block-size: 0; }
      .card-content { gap: .35rem; }
      .card-content h3 { font-size: 1.55rem; }
      .facility-actions { inline-size: 100%; }
    }
  `],
})
export class FacilityCard {
  protected readonly failed = linkedSignal({ source: () => this.entry()?.image?.src, computation: () => false });
  readonly entry = input<FacilityEntry>();
  readonly facility = input<FacilityPreview>();
  readonly sports = input<readonly Pick<SportEntry, 'id' | 'name'>[]>([]);
  readonly priority = input(false);
  protected readonly kinds = facilityKinds;
  protected readonly sportNames = computed(() => {
    const item = this.entry();
    return item ? this.sports().filter(sport => item.sportIds.includes(sport.id)).map(sport => sport.name).join(' · ') : '';
  });
}
