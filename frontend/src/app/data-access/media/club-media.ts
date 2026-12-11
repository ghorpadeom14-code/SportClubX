import type { BackgroundSource } from '../../shared/motion/video-background';

export type SportId = 'tennis' | 'basketball' | 'football';

interface MediaCredit {
  readonly title: string;
  readonly creator: string;
  readonly sourceUrl: string;
  readonly licenseUrl: string;
  readonly retrievedOn: string;
}

interface BackdropMedia {
  readonly poster: string;
  readonly mobilePoster?: string;
  readonly description: string;
  readonly desktop: readonly BackgroundSource[];
  readonly mobile: readonly BackgroundSource[];
  readonly desktopPosition?: string;
  readonly mobilePosition?: string;
  readonly credits: readonly MediaCredit[];
}

export interface SportMedia extends BackdropMedia {
  readonly id: SportId;
  readonly name: string;
  readonly posterAlt: string;
}

function renditions(name: string): readonly BackgroundSource[] {
  return [
    { src: `videos/${name}.webm`, type: 'video/webm' },
    { src: `videos/${name}.mp4`, type: 'video/mp4' },
  ];
}

const tennis = renditions('tennis-practice');
const basketball = renditions('basketball-practice');
const football = renditions('football-practice');
const pexelsLicense = 'https://www.pexels.com/license/';
const retrievedOn = '2026-12-11';

export const sportMedia: Readonly<Record<SportId, SportMedia>> = {
  tennis: {
    id: 'tennis',
    name: 'Tennis',
    poster: 'images/sports/tennis.jpg',
    posterAlt: 'A tennis player completing a forehand on a green court',
    description: 'An aerial view of a tennis player practising a serve.',
    desktop: tennis,
    mobile: tennis,
    desktopPosition: 'center',
    mobilePosition: 'center',
    credits: [{
      title: 'Tennis serve aerial view',
      creator: 'Mixkit',
      sourceUrl: 'https://mixkit.co/free-stock-video/tennis-serve-aerial-view-879/',
      licenseUrl: 'https://mixkit.co/license/#videoFree',
      retrievedOn,
    }],
  },
  basketball: {
    id: 'basketball',
    name: 'Basketball',
    poster: 'images/sports/basketball.jpg',
    posterAlt: 'A basketball player dribbling on an indoor court',
    description: 'A basketball player practising a jump shot on an outdoor court.',
    desktop: basketball,
    mobile: basketball,
    desktopPosition: 'center',
    mobilePosition: 'center',
    credits: [{
      title: 'A Man Shooting A Basketball With A Jump Shot',
      creator: 'Pavel Danilyuk',
      sourceUrl: 'https://www.pexels.com/video/a-man-shooting-a-basketball-with-a-jump-shot-5192152/',
      licenseUrl: pexelsLicense,
      retrievedOn,
    }],
  },
  football: {
    id: 'football',
    name: 'Football',
    poster: 'images/sports/football.jpg',
    posterAlt: 'Football players contesting the ball under pitch lights',
    description: 'A football player practising ball control on a grass field.',
    desktop: football,
    mobile: football,
    desktopPosition: 'center',
    mobilePosition: 'center',
    credits: [{
      title: 'A Person Playing with a Soccer Ball',
      creator: 'Gustavo Fring',
      sourceUrl: 'https://www.pexels.com/video/a-person-playing-with-a-soccer-ball-5449935/',
      licenseUrl: pexelsLicense,
      retrievedOn,
    }],
  },
};

export const homeHero: BackdropMedia = {
  poster: 'images/backgrounds/track-hero-desktop.webp',
  mobilePoster: 'images/backgrounds/track-hero-mobile.webp',
  description: 'A short montage of football ball control, basketball shooting and tennis serving.',
  desktop: renditions('club-montage'),
  mobile: renditions('club-montage-mobile'),
  desktopPosition: '67% 36%',
  mobilePosition: 'center',
  credits: [...sportMedia.football.credits, ...sportMedia.basketball.credits, ...sportMedia.tennis.credits],
};

export const authHero: BackdropMedia = {
  ...homeHero,
  mobile: [],
  desktopPosition: '74% center',
};
