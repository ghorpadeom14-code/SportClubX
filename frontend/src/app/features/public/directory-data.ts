import { Injectable, inject } from '@angular/core';
import { EMPTY, expand, map, of, reduce, throwError, type Observable } from 'rxjs';
import { ApiError } from '../../data-access/api/api-error';
import { CoachesApi } from '../../data-access/api/coaches-api';
import { FacilitiesApi } from '../../data-access/api/facilities-api';
import { SportsApi } from '../../data-access/api/sports-api';
import type { Page } from '../../data-access/contracts/pagination';
import { CATALOGUE_MODE } from '../../data-access/catalogue-mode';
import { sportMedia, type SportId } from '../../data-access/media/club-media';
import type { Coach, Facility, FacilityKind, Sport } from '../../data-access/models/catalogue';
import { coachPreview, facilityPreview, sports, type SportCardModel } from './public-preview';

export type DirectoryKind = 'sports' | 'facilities' | 'coaches';

export const directoryLabels = {
  sports: { title: 'Sports', singular: 'Sport', description: 'Explore the sports you can play and find the right program to build your skills.' },
  facilities: { title: 'Facilities', singular: 'Facility', description: 'Find courts and training spaces, the sports they support, and what to check before booking.' },
  coaches: { title: 'Coaches', singular: 'Coach profile', description: 'Explore coaching profiles and find training programs for the sports you play.' },
} as const;

export const facilityKinds: Record<FacilityKind, string> = {
  COURT: 'Court', GROUND: 'Ground', ROOM: 'Room', OTHER: 'Club facility',
};

interface DirectoryBase {
  readonly id: string;
  readonly slug: string;
  readonly name: string;
  readonly description?: string;
}

export interface SportEntry extends DirectoryBase {
  readonly kind: 'sports';
  readonly card: SportCardModel;
}

interface DirectoryImage {
  readonly src: string;
  readonly alt: string;
}

export interface FacilityEntry extends DirectoryBase {
  readonly kind: 'facilities';
  readonly facilityKind: FacilityKind;
  readonly image?: DirectoryImage;
  readonly amenities?: readonly string[];
  readonly capacity?: number;
  readonly memberBookable?: boolean;
  readonly sportIds: readonly string[];
}

export interface CoachEntry extends DirectoryBase {
  readonly kind: 'coaches';
  readonly image?: DirectoryImage;
  readonly specialization?: string;
  readonly qualifications: readonly string[];
  readonly sportIds: readonly string[];
}

export interface ProgramEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly requiresMembership?: boolean;
}

export type DirectoryEntry = SportEntry | FacilityEntry | CoachEntry;

export const publishedSportCard = (sport: Sport): SportCardModel => ({
  id: sport.id, name: sport.name, type: sport.category, tagline: sport.description,
  media: Object.hasOwn(sportMedia, sport.slug) ? sportMedia[sport.slug as SportId] : undefined,
});

export function publishedSport(sport: Sport): SportEntry {
  return { kind: 'sports', id: sport.id, slug: sport.slug, name: sport.name, description: sport.description, card: publishedSportCard(sport) };
}

export function publishedFacility(facility: Facility): FacilityEntry {
  return {
    kind: 'facilities', id: facility.id, slug: facility.slug, name: facility.name,
    facilityKind: facility.kind, capacity: facility.capacity, memberBookable: facility.memberBookable, sportIds: facility.sportIds,
  };
}

export function publishedCoach(coach: Coach): CoachEntry {
  return {
    kind: 'coaches', id: coach.id, slug: coach.slug, name: coach.displayName, description: coach.biography ?? undefined,
    qualifications: coach.qualificationLabels, sportIds: coach.sportIds,
  };
}

const previewSports: readonly SportEntry[] = sports.map(card => ({
  kind: 'sports', slug: card.media.id, id: card.id, name: card.name, card, description: card.detail,
}));

const previewFacilities: readonly FacilityEntry[] = [
  {
    kind: 'facilities', id: 'club-courts', slug: 'club-courts', name: 'Club courts',
    description: 'An example of the court spaces SportClubX could offer for practice and play.',
    facilityKind: 'COURT', sportIds: ['tennis', 'basketball'], amenities: ['Marked courts', 'Indoor practice space'],
    image: { src: facilityPreview.image, alt: facilityPreview.alt },
  },
  {
    kind: 'facilities', id: 'training-pitch', slug: 'training-pitch', name: 'Training pitch',
    description: 'An illustrative space for football drills and small-sided games.',
    facilityKind: 'GROUND', sportIds: ['football'], amenities: ['Outdoor playing area', 'Example floodlighting'],
    image: { src: sportMedia.football.poster, alt: sportMedia.football.posterAlt },
  },
];

const previewCoaches: readonly CoachEntry[] = [
  {
    kind: 'coaches', id: 'club-coaching', slug: 'club-coaching', name: coachPreview.profileName,
    description: 'An example coaching profile that shows how SportClubX could present training specialties. The image illustrates a training session.',
    specialization: coachPreview.specialization, qualifications: [], sportIds: ['tennis', 'basketball'],
    image: { src: coachPreview.image, alt: coachPreview.alt },
  },
];

const fixtures = { sports: previewSports, facilities: previewFacilities, coaches: previewCoaches };

function collectPages<Row>(read: (cursor?: string) => Observable<Page<Row>>) {
  const seen = new Set<string>();
  return read().pipe(
    expand(page => {
      const cursor = page.nextCursor;
      if (cursor === null) return EMPTY;
      if (seen.has(cursor)) return throwError(() => new ApiError('invalid-response'));
      seen.add(cursor);
      return read(cursor);
    }),
    reduce((items, page) => items.concat(page.items), [] as readonly Row[]),
  );
}

@Injectable({ providedIn: 'root' })
export class PublicDirectoryData {
  readonly mode = inject(CATALOGUE_MODE);
  private readonly sportApi = this.mode === 'live' ? inject(SportsApi) : null;
  private readonly facilityApi = this.mode === 'live' ? inject(FacilitiesApi) : null;
  private readonly coachApi = this.mode === 'live' ? inject(CoachesApi) : null;

  previewRows(kind: DirectoryKind): readonly DirectoryEntry[] {
    return this.mode === 'preview' ? fixtures[kind] : [];
  }

  detail(kind: DirectoryKind, slug: string) {
    if (this.mode === 'preview') {
      const record = fixtures[kind].find(entry => entry.slug === slug);
      return record ? of(record) : throwError(() => new ApiError('not-found'));
    }
    switch (kind) {
      case 'sports': return this.sportApi!.get(slug).pipe(map(publishedSport));
      case 'facilities': return this.facilityApi!.get(slug).pipe(map(publishedFacility));
      case 'coaches': return this.coachApi!.get(slug).pipe(map(publishedCoach));
    }
  }

  sportsIndex() {
    if (this.mode === 'preview') return of(previewSports);
    const api = this.sportApi!;
    return collectPages(cursor => api.list({ limit: 100, cursor })).pipe(map(items => items.map(publishedSport)));
  }

  programs(sportId: string) {
    if (this.mode === 'preview') {
      const sport = previewSports.find(entry => entry.id === sportId);
      return of<readonly ProgramEntry[]>(sport ? [{
        id: sport.id, title: sport.name + ' practice format', description: sport.description ?? sport.card.tagline,
      }] : []);
    }
    return collectPages(cursor => this.sportApi!.listPrograms({ sportId, cursor }));
  }

  facilities(sportId: string) {
    if (this.mode === 'preview') return of(previewFacilities.filter(facility => facility.sportIds.includes(sportId)));
    return this.facilityApi!.list({ sportId, limit: 4 }).pipe(map(page => page.items.map(publishedFacility)));
  }

  coaches(sportId: string) {
    if (this.mode === 'preview') return of(previewCoaches.filter(coach => coach.sportIds.includes(sportId)));
    return this.coachApi!.list({ sportId, limit: 4 }).pipe(map(page => page.items.map(publishedCoach)));
  }
}
