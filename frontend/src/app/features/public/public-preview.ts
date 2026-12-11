import type { EditorialPreview } from './editorial-card';

export interface SportPreview {
  readonly name: string;
  readonly type: 'Court sports' | 'Field sports';
  readonly tagline: string;
  readonly detail: string;
  readonly image: string;
  readonly alt: string;
}

export const sports: readonly SportPreview[] = [
  {
    name: 'Tennis',
    type: 'Court sports',
    tagline: 'Fast feet, clean contact and a game for life.',
    detail: 'Explore practice sessions, friendly rallies and opportunities to sharpen your game.',
    image: 'images/sports/tennis.jpg',
    alt: 'A tennis player completing a forehand on a green court',
  },
  {
    name: 'Basketball',
    type: 'Court sports',
    tagline: 'Find your rhythm, from the first drill to the final shot.',
    detail: 'Explore shooting practice, skills development and small-sided play.',
    image: 'images/sports/basketball.jpg',
    alt: 'A basketball player dribbling on an indoor court',
  },
  {
    name: 'Football',
    type: 'Field sports',
    tagline: 'Get on the pitch, build your touch and play together.',
    detail: 'Explore technical practice and small-sided games for players at different levels.',
    image: 'images/sports/football.jpg',
    alt: 'Football players contesting the ball under pitch lights',
  },
];

export interface MembershipPreview {
  readonly name: string;
  readonly description: string;
  readonly benefits: readonly string[];
  readonly featured?: boolean;
}

export const plans: readonly MembershipPreview[] = [
  { name: 'Silver', description: 'Find your routine.', benefits: ['Club and sport discovery', 'Standard booking window', 'Member activity overview'] },
  { name: 'Gold', description: 'Make more time to play.', benefits: ['Everything in Silver', 'Extended booking window', 'More reservation flexibility'], featured: true },
  { name: 'Platinum', description: 'Get the most from the club.', benefits: ['Everything in Gold', 'Longest booking window', 'Highest reservation limits'] },
];

export const events = [
  { type: 'Tennis', title: 'Social doubles', description: 'A friendly format for getting to know other players.' },
  { type: 'Basketball', title: 'Skills clinic', description: 'A practice-led session focused on movement and shooting.' },
  { type: 'Football', title: 'Five-a-side evening', description: 'Small teams, short matches and plenty of time on the ball.' },
] as const;

export const editorialPreviews: readonly EditorialPreview[] = [
  {
    id: 'facilities',
    label: 'Facilities',
    title: 'Room to play.',
    description: 'Picture dedicated courts, outdoor playing areas, and space for focused training. Explore how the club could support your regular practice.',
    image: 'images/facilities/club-courts.jpg',
    alt: 'Indoor multi-sport courts in a light-filled club building',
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
    action: 'Explore example sessions',
    link: '#events',
    reverse: true,
  },
];
