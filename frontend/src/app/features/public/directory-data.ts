import { Injectable, computed, inject } from '@angular/core';
import { EMPTY, defer, expand, map, of, reduce, throwError, type Observable } from 'rxjs';
import { ApiError } from '../../data-access/api/api-error';
import { CoachesApi } from '../../data-access/api/coaches-api';
import { CatalogueAdminApi } from '../../data-access/api/catalogue-admin-api';
import { cataloguePhotoUrl } from '../../data-access/api/catalogue-photo';
import { FacilitiesApi } from '../../data-access/api/facilities-api';
import { SportsApi } from '../../data-access/api/sports-api';
import type { Page } from '../../data-access/contracts/pagination';
import { injectCatalogueMode } from '../../data-access/catalogue-mode';
import { sportMedia, type SportId } from '../../data-access/media/club-media';
import type { Coach, Facility, FacilityKind, Sport } from '../../data-access/models/catalogue';
import { originalCataloguePhoto } from './original-catalogue-photo';
import type { SportCardModel } from './public-preview';
import { toObservable } from '@angular/core/rxjs-interop';
import { DemoClubCatalogue } from '../../data-access/demo/demo-club-catalogue';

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
  readonly experience?: string;
  readonly qualifications: readonly string[];
  readonly sportIds: readonly string[];
}

export interface ProgramEntry {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly requiresMembership?: boolean;
  readonly enrollmentLimit?: number | null;
  readonly photoUrl?: string | null;
}

export type DirectoryEntry = SportEntry | FacilityEntry | CoachEntry;

export const publishedSportCard = (sport: Sport): SportCardModel => ({
  id: sport.id, name: sport.name, type: sport.category, tagline: sport.description,
  photoUrl: originalCataloguePhoto('sports', sport.slug) ?? cataloguePhotoUrl(sport.photoUrl, 'sports'),
  media: Object.hasOwn(sportMedia, sport.slug) ? sportMedia[sport.slug as SportId] : undefined,
});

export function publishedSport(sport: Sport): SportEntry {
  return { kind: 'sports', id: sport.id, slug: sport.slug, name: sport.name, description: sport.description, card: publishedSportCard(sport) };
}

export function publishedFacility(facility: Facility): FacilityEntry {
  const photo = originalCataloguePhoto('facilities', facility.slug) ?? cataloguePhotoUrl(facility.photoUrl, 'facilities');
  return {
    kind: 'facilities', id: facility.id, slug: facility.slug, name: facility.name,
    facilityKind: facility.kind, capacity: facility.capacity, memberBookable: facility.memberBookable, sportIds: facility.sportIds,
    image: photo ? { src: photo, alt: facility.name } : undefined,
  };
}

export function publishedCoach(coach: Coach): CoachEntry {
  const src = originalCataloguePhoto('coaches', coach.slug) ?? coach.photoUrl;
  return {
    kind: 'coaches', id: coach.id, slug: coach.slug, name: coach.displayName, description: coach.biography ?? undefined,
    qualifications: coach.qualificationLabels, sportIds: coach.sportIds, specialization: coach.specialization ?? undefined,
    experience: coach.experience ?? undefined,
    image: src ? { src, alt: `Portrait of ${coach.displayName}` } : undefined,
  };
}

const demoCoachImages: Readonly<Record<string, DirectoryImage>> = {
  'coach-tennis': { src: 'images/coaches/demo-meera-rao.jpg', alt: 'Illustration of demo coach Meera Rao holding a racket on a tennis court' },
  'coach-basketball': { src: 'images/coaches/demo-dev-patel.jpg', alt: 'Illustration of demo coach Dev Patel holding a basketball on an indoor court' },
  'coach-football': { src: 'images/sports/football.jpg', alt: 'Illustrative football pitch' },
};

export function collectPages<Row>(read: (cursor?: string) => Observable<Page<Row>>) {
  return defer(() => {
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
  });
}

@Injectable()
export class PublicDirectoryData {
  readonly mode = injectCatalogueMode();
  private readonly demo = this.mode === 'preview' ? inject(DemoClubCatalogue) : null;
  private readonly demoDirectory = computed(() => ({
    sports: this.demo?.sports().map(sport => {
      const entry = publishedSport(sport);
      return { ...entry, card: { ...entry.card, tagline: sport.tagline, surface: sport.surface } };
    }) ?? [],
    facilities: this.demo?.facilities().map(facility => ({
      ...publishedFacility(facility), description: facility.description,
      image: facility.id === 'pitch' ? { src: sportMedia.football.poster, alt: sportMedia.football.posterAlt }
        : { src: 'images/facilities/club-courts.jpg', alt: 'Illustrative club courts' },
    })) ?? [],
    coaches: this.demo?.coaches().map(coach => ({
      ...publishedCoach(coach),
      image: demoCoachImages[coach.id],
    })) ?? [],
  }));
  private readonly demoChanges = toObservable(this.demoDirectory);
  private readonly sportApi = this.mode === 'live' ? inject(SportsApi) : null;
  private readonly facilityApi = this.mode === 'live' ? inject(FacilitiesApi) : null;
  private readonly coachApi = this.mode === 'live' ? inject(CoachesApi) : null;
  private readonly catalogueAdmin = this.mode === 'live' ? inject(CatalogueAdminApi) : null;
  readonly coachRevision = () => this.coachApi?.revision() ?? 0;
  readonly catalogueRevision = () => this.catalogueAdmin?.revision() ?? 0;

  previewRows(kind: DirectoryKind): readonly DirectoryEntry[] {
    return this.demoDirectory()[kind];
  }

  detail(kind: DirectoryKind, slug: string) {
    if (this.mode === 'preview') {
      const record = this.previewRows(kind).find(entry => entry.slug === slug);
      return record ? of(record) : throwError(() => new ApiError('not-found'));
    }
    switch (kind) {
      case 'sports': return this.sportApi!.get(slug).pipe(map(publishedSport));
      case 'facilities': return this.facilityApi!.get(slug).pipe(map(publishedFacility));
      case 'coaches': return this.coachApi!.get(slug).pipe(map(publishedCoach));
    }
  }

  sportsIndex() {
    if (this.mode === 'preview') return this.demoChanges.pipe(map(directory => directory.sports));
    const api = this.sportApi!;
    return collectPages(cursor => api.list({ limit: 100, cursor }, this.catalogueRevision())).pipe(map(items => items.map(publishedSport)));
  }

  programs(sportId: string) {
    if (this.mode === 'preview') {
      const sport = this.demoDirectory().sports.find(entry => entry.id === sportId);
      return of<readonly ProgramEntry[]>(sport ? [{
        id: sport.id, title: sport.name + ' practice format', description: sport.description ?? sport.card.tagline,
      }] : []);
    }
    return collectPages(cursor => this.sportApi!.listPrograms({ sportId, cursor })).pipe(
      map(items => items.map(program => ({ ...program, photoUrl: originalCataloguePhoto('programs', program.slug) ??
        cataloguePhotoUrl(program.photoUrl, 'programs') }))),
    );
  }

  facilities(sportId: string) {
    if (this.mode === 'preview') return this.demoChanges.pipe(map(directory => directory.facilities.filter(facility => facility.sportIds.includes(sportId))));
    return this.facilityApi!.list({ sportId, limit: 4 }).pipe(map(page => page.items.map(publishedFacility)));
  }

  coaches(sportId: string) {
    if (this.mode === 'preview') return this.demoChanges.pipe(map(directory => directory.coaches.filter(coach => coach.sportIds.includes(sportId))));
    return this.coachApi!.list({ sportId, limit: 4 }).pipe(map(page => page.items.map(publishedCoach)));
  }
}
