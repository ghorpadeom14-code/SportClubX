import { SportMedia, sportMedia } from '../../data-access/media/club-media';
import type { EditorialPreview } from './editorial-card';

export interface SportPreview {
  readonly media: SportMedia;
  readonly type: 'Court sports' | 'Field sports';
  readonly surface: string;
  readonly tagline: string;
  readonly detail: string;
}

export const sports: readonly SportPreview[] = [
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
];

export interface MembershipPreview {
  readonly name: string;
  readonly tierTag: string;
  readonly cadence: string;
  readonly description: string;
  readonly benefits: readonly string[];
  readonly featured?: boolean;
  readonly tier?: 'silver' | 'gold' | 'platinum';
}

export const plans: readonly MembershipPreview[] = [
  {
    name: 'Silver',
    tierTag: 'Essential',
    cadence: 'Pricing confirmed by club',
    description: 'Find your routine.',
    benefits: ['Club and sport discovery', 'Standard booking window', 'Member activity overview'],
    tier: 'silver',
  },
  {
    name: 'Gold',
    tierTag: 'Recommended',
    cadence: 'Pricing confirmed by club',
    description: 'Make more time to play.',
    benefits: ['Everything in Silver', 'Extended booking window', 'More reservation flexibility'],
    featured: true,
    tier: 'gold',
  },
  {
    name: 'Platinum',
    tierTag: 'All-access',
    cadence: 'Pricing confirmed by club',
    description: 'Get the most from the club.',
    benefits: ['Everything in Gold', 'Longest booking window', 'Highest reservation limits'],
    tier: 'platinum',
  },
];

export interface EventPreview {
  readonly type: string;
  readonly title: string;
  readonly description: string;
  readonly date: string;
  readonly venue: string;
  readonly registration: string;
}

export const events: readonly EventPreview[] = [
  {
    type: 'Tennis',
    title: 'Social doubles',
    description: 'A friendly format for getting to know other players.',
    date: 'Schedule pending',
    venue: 'Outdoor & indoor courts',
    registration: 'Registration pending',
  },
  {
    type: 'Basketball',
    title: 'Skills clinic',
    description: 'A practice-led session focused on movement and shooting.',
    date: 'Schedule pending',
    venue: 'Main indoor court',
    registration: 'Registration pending',
  },
  {
    type: 'Football',
    title: 'Five-a-side evening',
    description: 'Small teams, short matches and plenty of time on the ball.',
    date: 'Schedule pending',
    venue: 'Floodlit club pitch',
    registration: 'Registration pending',
  },
];

export const editorialPreviews: readonly EditorialPreview[] = [
  {
    id: 'facilities',
    label: 'Facilities',
    title: 'Room to play.',
    description: 'Picture dedicated courts, outdoor playing areas, and space for focused training. Explore how the club could support your regular practice.',
    image: 'images/facilities/club-courts.jpg',
    alt: 'Indoor multi-sport courts in a light-filled club building',
    availability: 'Daily schedule pending',
    amenities: ['Indoor & outdoor courts', 'Floodlit pitches', 'Training studio space'],
    bookingAction: 'Preview booking',
    bookingLink: '/member',
    action: 'See membership options',
    link: '#membership',
  },
  {
    id: 'coaches',
    label: 'Coaching',
    title: 'Better, together.',
    description: 'From first sessions to focused drills, explore how structured time on court can help you practise with purpose.',
    image: 'images/coaches/training.jpg',
    alt: 'A coach working with players on an outdoor training court',
    profile: {
      role: 'Club Coaching Format',
      experience: 'Structured multi-level progression',
      specialization: 'Footwork, technique & match play',
    },
    action: 'Explore example sessions',
    link: '#events',
    reverse: true,
  },
];
