import { SportMedia, sportMedia } from '../../data-access/media/club-media';
import type { CoachPreview } from './coach-card';
import type { FacilityPreview } from './facility-card';

export interface SportCardModel {
  readonly id: string;
  readonly name: string;
  readonly type: string;
  readonly tagline: string;
  readonly surface?: string;
  readonly detail?: string;
  readonly media?: SportMedia;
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

export type MembershipTier = 'silver' | 'gold' | 'platinum';

export interface MembershipCardModel {
  readonly name: string;
  readonly tierTag?: string;
  readonly pricing: { readonly amount: string; readonly currency: string } | null;
  readonly billingPeriod: string | null;
  readonly bookingWindow: string;
  readonly reservationPolicy: string;
  readonly description?: string;
  readonly benefits: readonly string[];
  readonly featured?: boolean;
  readonly tier: MembershipTier;
}

export const plans: readonly MembershipCardModel[] = [
  {
    name: 'Silver',
    tierTag: 'Essential',
    pricing: null,
    billingPeriod: null,
    bookingWindow: 'Standard',
    reservationPolicy: 'Standard',
    description: 'Find your routine.',
    benefits: ['Club and sport discovery', 'Standard booking window', 'Member activity overview'],
    tier: 'silver',
  },
  {
    name: 'Gold',
    tierTag: 'Recommended',
    pricing: null,
    billingPeriod: null,
    bookingWindow: 'Extended',
    reservationPolicy: 'Greater flexibility',
    description: 'Make more time to play.',
    benefits: ['Everything in Silver', 'Extended booking window', 'More reservation flexibility'],
    featured: true,
    tier: 'gold',
  },
  {
    name: 'Platinum',
    tierTag: 'All-access',
    pricing: null,
    billingPeriod: null,
    bookingWindow: 'Longest',
    reservationPolicy: 'Highest proposed limits',
    description: 'Get the most from the club.',
    benefits: ['Everything in Gold', 'Longest booking window', 'Highest reservation limits'],
    tier: 'platinum',
  },
];

export interface EventCardModel {
  readonly id: string;
  readonly title: string;
  readonly registration: string;
  readonly kind?: string;
  readonly media?: SportMedia;
  readonly description?: string;
  readonly date?: string;
  readonly startsAt?: string;
  readonly endsAt?: string;
  readonly registrationClosesAt?: string;
  readonly capacity?: number;
  readonly requiresMembership?: boolean;
  readonly venue?: string;
}

export interface EventPreview extends EventCardModel {
  readonly media: SportMedia;
  readonly description: string;
  readonly date: string;
  readonly venue: string;
}

export const events: readonly EventPreview[] = [
  {
    id: 'social-doubles',
    media: sportMedia.tennis,
    title: 'Social doubles',
    description: 'A friendly format for getting to know other players.',
    date: 'Schedule pending',
    venue: 'Outdoor & indoor courts',
    registration: 'Registration pending',
  },
  {
    id: 'skills-clinic',
    media: sportMedia.basketball,
    title: 'Skills clinic',
    description: 'A practice-led session focused on movement and shooting.',
    date: 'Schedule pending',
    venue: 'Main indoor court',
    registration: 'Registration pending',
  },
  {
    id: 'five-a-side',
    media: sportMedia.football,
    title: 'Five-a-side evening',
    description: 'Small teams, short matches and plenty of time on the ball.',
    date: 'Schedule pending',
    venue: 'Floodlit club pitch',
    registration: 'Registration pending',
  },
];

export const facilityPreview: FacilityPreview = {
  id: 'facilities',
  label: 'Facilities',
  title: 'Room to play.',
  description: 'Picture dedicated courts, outdoor playing areas, and space for focused training. Explore how the club could support your regular practice.',
  image: 'images/facilities/club-courts.jpg',
  alt: 'Indoor multi-sport courts in a light-filled club building',
  name: 'Club courts and training spaces',
  type: 'Multi-sport facility preview',
  availability: 'Booking schedule pending',
  amenities: ['Indoor & outdoor courts', 'Floodlit pitches', 'Training studio space'],
};

export const coachPreview: CoachPreview = {
  id: 'coaches',
  label: 'Coaching',
  title: 'Better, together.',
  description: 'From first sessions to focused drills, explore how structured time on court can help you practise with purpose.',
  image: 'images/coaches/training.jpg',
  alt: 'A coach working with players on an outdoor training court',
  profileName: 'Club coaching profile preview',
  specialization: 'Court sports · Footwork, technique and match play',
  reverse: true,
};
