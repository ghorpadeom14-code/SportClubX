export interface FacilityRow {
  readonly id: string;
  readonly name: string;
  readonly setting: 'Indoor' | 'Outdoor';
  readonly amenities: string;
  readonly availability: string;
}

export const facilityExamples: readonly FacilityRow[] = [
  { id: 'court', name: 'Multi-sport court', setting: 'Indoor', amenities: 'Marked courts and practice space', availability: 'Schedule pending' },
  { id: 'pitch', name: 'Floodlit pitch', setting: 'Outdoor', amenities: 'Small-sided play and floodlights', availability: 'Schedule pending' },
  { id: 'studio', name: 'Training studio', setting: 'Indoor', amenities: 'Technique and conditioning space', availability: 'Schedule pending' },
];
