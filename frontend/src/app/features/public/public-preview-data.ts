import { Injectable, computed, inject } from '@angular/core';
import { DemoClubCatalogue } from '../../data-access/demo/demo-club-catalogue';
import type { CoachPreview } from './coach-card';
import { coachPreview, events, facilityPreview, plans } from './public-preview';
import { SportsPreviewState } from './sports-preview-state';

@Injectable()
export class PublicPreviewData {
  readonly sports = inject(SportsPreviewState);
  readonly facilities = facilityPreview;
  private readonly club = inject(DemoClubCatalogue);
  readonly coaching = computed<CoachPreview>(() => {
    const profile = this.club.coaches()[0];
    return { ...coachPreview, profileName: profile?.displayName, profileSlug: profile?.slug,
      specialization: profile?.specialization ?? undefined, qualifications: profile?.qualificationLabels };
  });
  readonly plans = plans;
  readonly events = events;
}
