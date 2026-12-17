import { sportMedia, type SportMedia } from '../media/club-media';

export interface SportCardModel {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly tagline: string;
  readonly surface?: string;
  readonly detail?: string;
  readonly media?: SportMedia;
  readonly photoUrl?: string;
}

export interface SportPreview extends SportCardModel {
  readonly media: SportMedia;
  readonly type: 'Court sports' | 'Field sports';
  readonly surface: string;
  readonly detail: string;
}

export const sports: readonly SportPreview[] = ([
  {
    media: sportMedia.tennis,
    type: 'Court sports',
    surface: 'Outdoor & indoor courts',
    tagline: 'Fast feet, clean contact and a game for life.',
    detail: 'Explore practice sessions, friendly rallies and opportunities to sharpen your game.',
  },
  {
    media: sportMedia.basketball,
    type: 'Court sports',
    surface: 'Indoor hardwood court',
    tagline: 'Find your rhythm, from the first drill to the final shot.',
    detail: 'Explore shooting practice, skills development and small-sided play.',
  },
  {
    media: sportMedia.football,
    type: 'Field sports',
    surface: 'Grass & 5-a-side pitch',
    tagline: 'Get on the pitch, build your touch and play together.',
    detail: 'Explore technical practice and small-sided games for players at different levels.',
  },
] satisfies readonly Omit<SportPreview, 'id' | 'name'>[]).map(sport => ({
  ...sport, id: sport.media.id, name: sport.media.name,
}));

const coachProfiles = {
  tennis: { coach: 'Meera Rao', specialization: 'Tennis technique and doubles', biography: 'Sample coaching profile focused on footwork, rally consistency and doubles positioning.' },
  basketball: { coach: 'Dev Patel', specialization: 'Basketball fundamentals', biography: 'Sample coaching profile focused on shooting mechanics and small-sided play.' },
  football: { coach: 'Neel Joshi', specialization: 'Football skills', biography: 'Sample coaching profile focused on first touch and small-sided training.' },
};
export const demoCatalogue = sports.map(sport => ({
  ...sport,
  ...coachProfiles[sport.media.id],
}));
export const demoFacilities = [
  { id: 'tennis-court', name: 'Tennis court', description: 'Marked outdoor court for singles or doubles.', route: '/facilities/tennis-court' },
  { id: 'basketball-court', name: 'Basketball half-court', description: 'Indoor half-court for drills and small-sided practice.', route: '/facilities/basketball-court' },
  { id: 'pitch', name: 'Training pitch', description: 'Outdoor area for football drills and five-a-side practice.', route: '/facilities/training-pitch' },
] as const;
