import { Injectable, inject } from '@angular/core';
import { coachPreview, events, facilityPreview, plans } from './public-preview';
import { SportsPreviewState } from './sports-preview-state';

@Injectable()
export class PublicPreviewData {
  readonly sports = inject(SportsPreviewState);
  readonly facilities = facilityPreview;
  readonly coaching = coachPreview;
  readonly plans = plans;
  readonly events = events;
}
