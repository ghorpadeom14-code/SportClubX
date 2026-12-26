import { ChangeDetectionStrategy, Component, input, linkedSignal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { facilityKinds, type FacilityEntry } from './directory-data';
import { SpotlightCardComponent } from '../../shared/components/spotlight-card';
import { Icon } from '../../shared/ui/icon';
import { EditorialCard, EditorialPreview } from './editorial-card';

export interface FacilityPreview extends EditorialPreview {
  readonly name: string;
  readonly type: string;
  readonly availability: string;
  readonly amenities: readonly string[];
}

@Component({
  selector: 'scx-facility-card',
  imports: [RouterLink, Icon, EditorialCard, SpotlightCardComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (entry(); as item) {
      <article class="panel catalogue-card directory-card" scxSpotlightCard>
        @if (!failed() && item.image; as image) {
          <div class="card-media media-skeleton">
            <img [src]="image.src" [alt]="image.alt" width="760" height="500" loading="lazy" decoding="async" (error)="failed.set(true)">
          </div>
        } @else {
          <div class="card-media facility-placeholder" aria-hidden="true"><scx-icon name="court" /></div>
        }
        <div class="card-content">
          <p class="kicker">{{ kinds[item.facilityKind] }}</p>
          <h3>{{ item.name }}</h3>
          @if (item.description) { <p class="muted">{{ item.description }}</p> }
          @if (item.capacity !== undefined) { <p class="muted">Capacity {{ item.capacity }}</p> }
          @if (item.amenities?.length) { <p class="muted">{{ item.amenities?.join(' · ') }}</p> }
          <a class="button button--outline button--small" [routerLink]="['/facilities', item.slug]">Explore facility <scx-icon name="arrow" /></a>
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
    .directory-card { height: 100%; overflow: hidden; display: flex; flex-direction: column; }
    .card-media { overflow: hidden; aspect-ratio: 1.8; }
    .card-media:has(img[src^="/images/originals/facilities/"]) { aspect-ratio: 1.5; }
    .facility-placeholder { display: grid; place-items: center; background: var(--surface-muted); color: var(--accent-ink); }
    .facility-placeholder scx-icon { inline-size: 2.5rem; block-size: 2.5rem; }
    .directory-card img { display: block; width: 100%; height: 100%; object-fit: cover; }
    .card-content { flex: 1; display: flex; flex-direction: column; align-items: start; gap: .5rem; padding: clamp(1rem, 2vw, 1.35rem); }
    .card-content .button { margin-top: auto; }
    .card-content h3 { font: 700 1.85rem / 1.05 var(--font-display); }
    .card-content .muted { font-size: .86rem; }
    .facility-specs { margin-top: 1.1rem; padding: .9rem 1rem; display: grid; gap: .65rem; }
    .facility-header { display: flex; align-items: flex-start; flex-wrap: wrap; justify-content: space-between; gap: .5rem .75rem; }
    h3 { font-size: 1rem; }
    .facility-header p { font-size: .78rem; margin-top: .15rem; }
    ul { display: flex; flex-wrap: wrap; gap: .45rem .9rem; list-style: none; padding: 0; font-size: .82rem; }
    li { display: inline-flex; align-items: center; gap: .35rem; }
    li scx-icon { color: var(--accent-ink); }
  `],
})
export class FacilityCard {
  protected readonly failed = linkedSignal({ source: () => this.entry()?.image?.src, computation: () => false });
  readonly entry = input<FacilityEntry>();
  readonly facility = input<FacilityPreview>();
  protected readonly kinds = facilityKinds;
}
