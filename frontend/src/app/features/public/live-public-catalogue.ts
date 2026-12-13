import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, input, output, signal, type TemplateRef } from '@angular/core';
import {
  CoachesCatalogue, EventsCatalogue, FacilitiesCatalogue, MembershipPlansCatalogue, SportsCatalogue,
} from '../../data-access/state/published-catalogues';
import { FadeContentComponent } from '../../shared/components/fade-content';
import { Icon } from '../../shared/ui/icon';
import { EventCard } from './event-card';
import { LiveCatalogueData } from './live-catalogue-data';
import { LiveCataloguePanel } from './live-catalogue-panel';
import { MembershipCard } from './membership-card';
import { MembershipComparison } from './membership-comparison';
import type { MembershipTier, SportCardModel } from './public-preview';
import { SportCard } from './sport-card';

@Component({
  selector: 'scx-live-public-catalogue',
  providers: [LiveCatalogueData, SportsCatalogue, FacilitiesCatalogue, CoachesCatalogue, EventsCatalogue, MembershipPlansCatalogue],
  imports: [NgTemplateOutlet, Icon, EventCard, LiveCataloguePanel, MembershipCard, MembershipComparison, SportCard, FadeContentComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './live-public-catalogue.html',
  styles: [`
    :host { display: block; overflow-wrap: anywhere; }
    .section { padding-block: clamp(2rem, 6vw, 5rem); }
    .section h2 { margin-bottom: 1rem; }
    .catalogue-controls { margin-bottom: .9rem; }
    .live-card { padding: 1rem; overflow-wrap: anywhere; }
    .live-card h3 { margin-bottom: .45rem; }
    .live-card ul { padding-inline-start: 1.15rem; margin-top: .5rem; }
  `],
})
export class LivePublicCatalogue {
  readonly purpose = input.required<TemplateRef<unknown>>();
  readonly inspect = output<SportCardModel>();
  readonly play = output<SportCardModel>();

  protected readonly data = inject(LiveCatalogueData);
  protected readonly selectedTier = signal<MembershipTier | null>(null);

  protected sortSports(value: string): void {
    const sports = this.data.sports;
    if (value === '' || value === 'name' || value === '-name') {
      sports.setCriteria({ ...sports.criteria(), sort: value || undefined });
    }
  }
}
