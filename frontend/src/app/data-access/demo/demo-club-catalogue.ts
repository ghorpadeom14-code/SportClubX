import { Injectable, computed, inject } from '@angular/core';
import type { SportMedia } from '../media/club-media';
import type { Coach, Facility, Sport } from '../models/catalogue';
import { demoCatalogue, demoFacilities } from './demo-catalogue-fixtures';
import { AdminDemoStore } from './demo-club-store';

@Injectable({ providedIn: 'root' })
export class DemoClubCatalogue {
  private readonly club = inject(AdminDemoStore);
  readonly sports = computed(() => this.club.sports().filter(sport => sport.status === 'Active').map(sport => {
    const sample = demoCatalogue.find(entry => entry.id === sport.id);
    return {
      id: sport.id, slug: sport.id.toLowerCase(), name: sport.name, category: sport.category,
      description: sample?.detail ?? '', enrollmentRequired: true, tagline: sample?.tagline ?? '', surface: sample?.surface, media: sample?.media,
    } satisfies Sport & { tagline: string; surface?: string; media?: SportMedia };
  }));
  readonly facilities = computed(() => this.club.records('facilities').flatMap(facility => {
    if (facility.kind !== 'facilities' || facility.status !== 'Active') return [];
    return [{
      id: facility.id, slug: facility.id === 'pitch' ? 'training-pitch' : facility.id.toLowerCase(), name: facility.name,
      sportIds: this.publicSports(facility.sportIds), description: demoFacilities.find(item => item.id === facility.id)?.description,
      kind: facility.id === 'pitch' ? 'GROUND' : facility.id.endsWith('-court') ? 'COURT' : 'OTHER',
      capacity: facility.capacity, memberBookable: true,
    } satisfies Facility & { description?: string }];
  }));
  readonly coaches = computed<readonly Coach[]>(() => this.club.records('coaches').flatMap(coach => {
    if (coach.kind !== 'coaches' || coach.status !== 'Active' || coach.published !== true) return [];
    return [{
      id: coach.id, slug: coach.id.toLowerCase(), displayName: coach.name, sportIds: this.publicSports(coach.sportIds),
      specialization: coach.specialization, biography: coach.biography, qualificationLabels: coach.qualificationLabels ?? [],
    }];
  }));

  private publicSports(ids: readonly string[]) {
    const sports = this.sports();
    return ids.filter(id => sports.some(sport => sport.id === id));
  }
}
