import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { signal, type Signal } from '@angular/core';
import { routes } from '../../app.routes';
import { AdminDemoStore } from '../../data-access/demo/demo-club-store';
import { CATALOGUE_MODE, type CatalogueMode } from '../../data-access/catalogue-mode';
import { CatalogueAdminApi } from '../../data-access/api/catalogue-admin-api';
import { publishedCoach as projectCoach, publishedSportCard } from './directory-data';
import { originalCataloguePhoto } from './original-catalogue-photo';

it('maps only the exact published slugs to their original PNGs', () => {
  const expected = {
    sports: ['cricket', 'football', 'badminton', 'basketball', 'tennis'],
    coaches: ['arjun-deshmukh', 'rohan-mehta', 'ananya-patil', 'kabir-malhotra', 'meera-iyer'],
  } as const;
  for (const kind of ['sports', 'coaches'] as const) {
    for (const slug of expected[kind]) {
      const path = '/images/originals/' + kind + '/' + slug + '.png';
      expect(originalCataloguePhoto(kind, slug)).toBe(path);
      if (kind === 'sports') {
        expect(publishedSportCard({ ...publishedSport, slug }).photoUrl).toBe(path);
      } else {
        expect(projectCoach({ ...publishedCoach, slug, photoUrl: '/api/v1/public/coaches/23/photo/' }).image?.src).toBe(path);
      }
    }
    expect(originalCataloguePhoto(kind, '__proto__')).toBeUndefined();
  }
  expect(originalCataloguePhoto('sports', 'Tennis')).toBeUndefined();
  expect(originalCataloguePhoto('coaches', 'coach-tennis')).toBeUndefined();
  expect(publishedSportCard({ ...publishedSport, slug: 'new-sport' }).photoUrl).toBe(publishedSport.photoUrl);
  const photoUrl = '/api/v1/public/coaches/23/photo/?v=' + 'b'.repeat(32);
  expect(projectCoach({ ...publishedCoach, photoUrl }).image?.src).toBe(photoUrl);
});

it('uses only the six exact new slugs for the bundled WebP images', () => {
  const slugs = {
    facilities: ['badminton-court-01', 'cricket-practice-nets'],
    programs: ['badminton-skills-academy', 'cricket-performance-training'],
    events: ['sportclubx-badminton-open', 'sportclubx-cricket-challenge'],
  };
  for (const kind of ['facilities', 'programs', 'events'] as const) {
    for (const slug of slugs[kind]) {
      expect(originalCataloguePhoto(kind, slug)).toBe('/images/originals/' + kind + '/' + slug + '.webp');
      expect(originalCataloguePhoto(kind, slug.toUpperCase())).toBeUndefined();
    }
    expect(originalCataloguePhoto(kind, 'new-record')).toBeUndefined();
  }
});

const api = '/api/v1/public/';
const publishedSport = {
  id: '82', slug: 'tennis', name: 'Published tennis', category: 'Court', description: 'Published sport description.',
  enrollmentRequired: false,
  photoUrl: '/api/v1/public/sports/82/photo/?v=' + 'a'.repeat(32),
};
const publishedFacility = {
  id: '18', slug: 'main-court', name: 'Main Court', kind: 'COURT', capacity: 12, memberBookable: false, sportIds: ['82'],
  photoUrl: '/api/v1/public/facilities/18/photo/?v=' + 'c'.repeat(32),
};
const publishedCoach = {
  id: '23', slug: 'coach-profile', displayName: 'Published Coach', biography: 'Published profile biography.',
  sportIds: ['82'], qualificationLabels: ['Published qualification'],
};
const emptyPage = { items: [], nextCursor: null };

describe('public directory routes', () => {
  function setup(mode: CatalogueMode, revision?: Signal<number>) {
    TestBed.configureTestingModule({
      providers: [
        provideRouter(routes, withComponentInputBinding()),
        provideHttpClient(), provideHttpClientTesting(),
        { provide: CATALOGUE_MODE, useValue: mode },
        ...(revision ? [{ provide: CatalogueAdminApi, useValue: { revision } }] : []),
      ],
    });
    return TestBed.inject(HttpTestingController);
  }

  async function open(path: string) {
    const harness = await RouterTestingHarness.create(path);
    TestBed.tick();
    return harness;
  }

  function text(harness: RouterTestingHarness) {
    return harness.routeNativeElement?.textContent ?? '';
  }

  function expectOriginal(harness: RouterTestingHarness, selector: string, original: string) {
    const image = harness.routeNativeElement!.querySelector<HTMLImageElement>(selector)!;
    expect(image.getAttribute('src')).toBe(original);
    image.dispatchEvent(new Event('error'));
    harness.detectChanges();
    const unavailable = harness.routeNativeElement!.querySelector<HTMLImageElement>(selector);
    if (unavailable) {
      expect(unavailable.style.visibility).toBe('hidden');
      expect(unavailable.getAttribute('src')).toBe(original);
    }
  }

  function update(harness: RouterTestingHarness, target: string, value: string, type = 'input') {
    const control = harness.routeNativeElement!.querySelector<HTMLInputElement | HTMLSelectElement>(target)!;
    control.value = value;
    control.dispatchEvent(new Event(type));
    harness.detectChanges();
  }

  function sportsNames(page: HTMLElement): readonly string[] {
    return [...page.querySelectorAll('scx-sport-card h3')].map(heading => heading.textContent?.trim() ?? '');
  }

  afterEach(() => vi.useRealTimers());

  it('filters, sorts and resets the sports preview and provides stable detail links', async () => {
    const http = setup('preview');
    const harness = await open('/sports');
    const names = () => Array.from(harness.routeNativeElement!.querySelectorAll('scx-sport-card h3'), heading => heading.textContent?.trim());
    expect(names()).toEqual(['Basketball', 'Football', 'Tennis']);
    const court = [...harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>('.sport-filters button')]
      .find(button => button.textContent?.trim() === 'Court sports')!;
    court.click();
    harness.detectChanges();
    expect(court.getAttribute('aria-pressed')).toBe('true');
    expect(names()).toEqual(['Basketball', 'Tennis']);
    update(harness, 'main select', '-name', 'change');
    expect(names()).toEqual(['Tennis', 'Basketball']);
    expect(harness.routeNativeElement!.querySelector('scx-sport-card a')?.getAttribute('href')).toBe('/sports/tennis');
    update(harness, 'input[type=search]', 'swimming');
    expect(text(harness)).toContain('No sports found');
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('button[empty-action]')!.click();
    harness.detectChanges();
    expect(names()).toEqual(['Basketball', 'Football', 'Tennis']);
    http.expectNone(() => true);
  });

  it('expands one featured sport, preserves selection while filtering, and links to its detail', async () => {
    const http = setup('preview');
    const harness = await open('/sports');
    const gallery = harness.routeNativeElement!.querySelector('scx-accordion-gallery')!;
    const triggers = [...gallery.querySelectorAll<HTMLButtonElement>('h3 button')];
    expect(triggers[0].getAttribute('aria-expanded')).toBe('true');
    triggers[0].focus();
    triggers[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    expect(document.activeElement).toBe(triggers[1]);
    harness.detectChanges();
    expect(triggers[1].getAttribute('aria-expanded')).toBe('true');
    expect(triggers[0].getAttribute('aria-expanded')).toBe('false');
    expect(gallery.querySelectorAll('.details:not([inert])')).toHaveLength(1);
    expect(gallery.querySelector('.details:not([inert]) a')?.getAttribute('href')).toBe('/sports/basketball');
    triggers[2].click();
    harness.detectChanges();
    expect(gallery.querySelector('.details:not([inert]) a')?.getAttribute('href')).toBe('/sports/football');
    update(harness, 'main input[type=search]', 'tennis');
    expect(triggers[2].getAttribute('aria-expanded')).toBe('true');
    http.expectNone(() => true);
  });

  it.each([
    ['/sports/tennis', 'Tennis', 'Tennis practice format', '/facilities/tennis-court'],
    ['/facilities/tennis-court', 'Tennis court', 'Booking times and availability are unavailable', '/sports/tennis'],
    ['/coaches/coach-tennis', 'Meera Rao', 'No verified qualifications are published', '/sports/tennis#programs'],
  ])('renders a preview detail at %s with related navigation', async (url, heading, expected, link) => {
    const http = setup('preview');
    const harness = await open(url);
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe(heading);
    expect(text(harness)).toContain(expected);
    expect(harness.routeNativeElement?.querySelector(`main a[href="${link}"]`)).toBeTruthy();
    http.expectNone(() => true);
  });

  it('renders distinct demo coach images and falls back to initials on an image error', async () => {
    const http = setup('preview');
    const club = TestBed.inject(AdminDemoStore);
    const football = club.records('coaches').find(coach => coach.id === 'coach-football')!;
    expect(club.toggleStatus(football)).toBeNull();
    onTestFinished(() => club.reset());
    const harness = await open('/coaches');
    const images = [...harness.routeNativeElement!.querySelectorAll('scx-coach-photo img')];
    expect(images).toHaveLength(3);
    expect(new Set(images.map(img => img.getAttribute('src'))).size).toBe(3);
    const photo = images[0].parentElement!;
    images[0].dispatchEvent(new Event('error'));
    harness.detectChanges();
    expect(photo.querySelector('img')).toBeNull();
    expect(photo.textContent?.trim()).toMatch(/^[A-Z]{2}$/);
    http.expectNone(() => true);
  });

  it('filters facility and coach previews using the selected sport and handles unknown slugs', async () => {
    const http = setup('preview');
    const harness = await open('/facilities?sport=football');
    await harness.fixture.whenStable();
    harness.detectChanges();
    expect(text(harness)).toContain('Training pitch');
    expect(text(harness)).not.toContain('Marked courts');
    await harness.navigateByUrl('/coaches?sport=football');
    await harness.fixture.whenStable();
    expect(text(harness)).toContain('No coaches found');
    await harness.navigateByUrl('/sports/unknown-sport');
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent).toContain('Sport not found');
    http.expectNone(() => true);
  });

  it('propagates Admin coach changes into an open public route, using only public fields', async () => {
    const http = setup('preview');
    const club = TestBed.inject(AdminDemoStore);
    club.reset();
    try {
      const harness = await open('/coaches');
      expect(text(harness)).toContain('Meera Rao');
      expect(text(harness)).toContain('Dev Patel');
      expect(text(harness)).not.toContain('Neel Joshi');
      const coach = {
        kind: 'coaches', id: 'COA-001', name: 'Demo Coach', email: 'private@example.invalid',
        sportIds: ['tennis'], specialization: 'Rally practice', published: false,
      } as const;
      const current = () => club.records('coaches').find(item => item.id === coach.id)!;
      expect(club.save(coach)).toBeNull();
      harness.detectChanges();
      expect(text(harness)).not.toContain(coach.name);
      expect(club.save({ ...coach, published: true }, current())).toBeNull();
      harness.detectChanges();
      expect(text(harness)).toContain(coach.name);
      expect(text(harness)).not.toContain(coach.email);
      await harness.navigateByUrl('/coaches/coa-001');
      expect(text(harness)).toContain('Rally practice');
      expect(club.save({ ...coach, name: 'Updated coach', published: true }, current())).toBeNull();
      harness.detectChanges();
      expect(text(harness)).toContain('Updated coach');
      expect(club.toggleStatus(current())).toBeNull();
      harness.detectChanges();
      expect(text(harness)).toContain('This entry is unavailable');
      expect(club.toggleStatus(current())).toBeNull();
      harness.detectChanges();
      expect(text(harness)).toContain('Updated coach');
      expect(club.save(coach, current())).toBeNull();
      harness.detectChanges();
      expect(text(harness)).toContain('This entry is unavailable');
      expect(club.deleteCoach(coach.id)).toBeNull();
      expect(club.nextId('coaches')).toBe('COA-002');
      expect(club.save(coach)).toMatch(/identifier/i);
      http.expectNone(() => true);
    } finally {
      club.reset();
      sessionStorage.removeItem('sportclubx-admin-workspace');
    }
  });

  it('retries a failed live coaches request without displaying demo records', async () => {
    const http = setup('live');
    const harness = await open('/coaches');
    http.expectOne(api + 'sports/?limit=100').flush({ items: [], nextCursor: null });
    http.expectOne(api + 'coaches/').flush({}, { status: 501, statusText: 'Unavailable' });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role=alert]')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelectorAll('scx-coach-card')).toHaveLength(0);
    expect(text(harness)).not.toMatch(/Demo catalogue|Dev Patel|Meera Rao/);
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.catalogue-actions > button')!.click();
    http.expectOne(api + 'coaches/').flush({ items: [publishedCoach], nextCursor: null });
    harness.detectChanges();
    expect(text(harness)).toContain(publishedCoach.displayName);
    http.verify();
  });

  it('shows live list failures and retries without a preview fallback', async () => {
    const http = setup('live');
    const harness = await open('/sports');
    http.expectOne(api + 'sports/?limit=100').flush({ items: [publishedSport], nextCursor: null });
    http.expectOne(api + 'sports/').flush({ code: 'temporarily_unavailable', message: 'Catalogue temporarily unavailable.', requestId: 'r1' },
      { status: 501, statusText: 'Service Unavailable' });
    harness.detectChanges();
    expect(harness.routeNativeElement!.querySelector('[role=alert]')?.textContent).toContain('Catalogue temporarily unavailable');
    expect(harness.routeNativeElement!.querySelectorAll('scx-sport-card, scx-accordion-gallery')).toHaveLength(0);
    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.catalogue-actions > button')!.click();
    http.expectOne(api + 'sports/').flush({ items: [publishedSport], nextCursor: 'cursor+page' });
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelector('scx-sport-card h3')?.textContent).toContain('Published tennis');
    expect(harness.routeNativeElement?.querySelector('scx-sport-card scx-coach-photo img')?.getAttribute('loading')).toBe('eager');
    expectOriginal(harness, 'scx-sport-card scx-coach-photo img', '/images/originals/sports/tennis.png');
    expectOriginal(harness, 'scx-accordion-gallery img', '/images/originals/sports/tennis.png');
    expect(harness.routeNativeElement?.querySelector('scx-accordion-gallery h3')?.textContent).toContain('Published tennis');
    expect(harness.routeNativeElement?.querySelector('.sport-filters')?.textContent).toContain('Court');

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.catalogue-actions nav button:last-child')!.click();
    const next = http.expectOne(request => request.url === api + 'sports/' && request.params.get('cursor') === 'cursor+page');
    update(harness, 'main input[type=search]', 'tennis');
    expect(next.cancelled).toBe(true);
    await vi.waitFor(() => {
      http.expectOne(request => request.url === api + 'sports/' && request.params.get('q') === 'tennis' && !request.params.has('cursor'))
        .flush({ items: [], nextCursor: null });
    });
    harness.detectChanges();
    expect(text(harness)).toContain('No sports found');
    http.verify();
  });

  it('can feature the first successful live response when search cancels the initial request', async () => {
    const http = setup('live');
    const harness = await open('/sports');
    const initial = http.expectOne(api + 'sports/');
    http.expectOne(api + 'sports/?limit=100').flush({ items: [publishedSport], nextCursor: null });
    update(harness, 'main input[type=search]', 'tennis');
    expect(initial.cancelled).toBe(true);
    await vi.waitFor(() => http.expectOne(request => request.url === api + 'sports/' && request.params.get('q') === 'tennis')
      .flush({ items: [publishedSport], nextCursor: null }));
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('scx-accordion-gallery h3')?.textContent).toContain('Published tennis');
    http.verify();
  });

  it('makes every cursor-paged published sport reachable in the expanding explorer and catalogue', async () => {
    const http = setup('live');
    const harness = await open('/sports');
    const cataloguePage = http.expectOne(api + 'sports/');
    const featuredPage = http.expectOne(api + 'sports/?limit=100');
    const firstFive = Array.from({ length: 5 }, (_, index) => ({
      ...publishedSport, id: String(index + 1), slug: 'sport-' + (index + 1), name: 'Published sport ' + (index + 1),
    }));
    const finalThree = Array.from({ length: 3 }, (_, index) => ({
      ...publishedSport, id: String(index + 6), slug: 'sport-' + (index + 6), name: 'Published sport ' + (index + 6),
    }));
    cataloguePage.flush({ items: firstFive, nextCursor: 'catalogue-next' });
    featuredPage.flush({ items: firstFive, nextCursor: 'all-next' });
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(api + 'sports/?limit=100&cursor=all-next')
        .flush({ items: finalThree, nextCursor: null });
    });
    harness.detectChanges();

    const galleryLabels = () => [...harness.routeNativeElement!.querySelectorAll<HTMLButtonElement>(
      'scx-accordion-gallery h3 button',
    )].map(button => button.textContent!.trim());
    const reachable = new Set(galleryLabels());
    expect(harness.routeNativeElement?.querySelector('.featured-controls [role=status]')?.textContent)
      .toContain('1–3 of 8');

    const nextFeatured = harness.routeNativeElement!.querySelector<HTMLButtonElement>(
      '.featured-controls button[aria-label="Show more sports"]',
    )!;
    while (!nextFeatured.disabled) {
      nextFeatured.click();
      harness.detectChanges();
      galleryLabels().forEach(label => reachable.add(label));
    }
    const allPublishedNames = [...firstFive, ...finalThree].map(sport => sport.name);
    expect([...reachable]).toEqual(expect.arrayContaining(allPublishedNames));
    expect(reachable.size).toBe(allPublishedNames.length);
    expect(galleryLabels()).toEqual(['Published sport 6', 'Published sport 7', 'Published sport 8']);
    expect(harness.routeNativeElement?.querySelector<HTMLButtonElement>(
      '.featured-controls button[aria-label="Show more sports"]',
    )?.disabled).toBe(true);

    harness.routeNativeElement!.querySelector<HTMLButtonElement>('.catalogue-actions nav button:last-child')!.click();
    http.expectOne(request => request.url === api + 'sports/' && request.params.get('cursor') === 'catalogue-next')
      .flush({ items: finalThree, nextCursor: null });
    harness.detectChanges();
    expect(sportsNames(harness.routeNativeElement!)).toEqual(finalThree.map(sport => sport.name));
    http.verify();
  });

  it('refreshes featured sports after catalogue publication and unpublication revisions', async () => {
    const revision = signal(0);
    const http = setup('live', revision.asReadonly());
    const harness = await open('/sports');
    const firstCatalogue = http.expectOne(api + 'sports/');
    const firstFeatured = http.expectOne(api + 'sports/?limit=100');
    firstCatalogue.flush({ items: [publishedSport], nextCursor: null });
    firstFeatured.flush({ items: [publishedSport], nextCursor: null });
    harness.detectChanges();
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelector('scx-accordion-gallery h3 button')?.textContent).toContain('Published tennis');

    revision.set(1);
    harness.detectChanges();
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(api + 'sports/').flush(emptyPage);
      http.expectOne(api + 'sports/?limit=100').flush(emptyPage);
    });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('scx-accordion-gallery')).toBeNull();

    const newlyPublished = { ...publishedSport, id: '90', slug: 'new-sport', name: 'Newly published sport' };
    revision.set(2);
    harness.detectChanges();
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(api + 'sports/').flush({ items: [newlyPublished], nextCursor: null });
      http.expectOne(api + 'sports/?limit=100').flush({ items: [newlyPublished], nextCursor: null });
    });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('scx-accordion-gallery h3 button')?.textContent)
      .toContain('Newly published sport');
    http.verify();
  });

  it('hydrates published sport details, cursor-paged programs and related catalogue entries', async () => {
    const http = setup('live');
    const harness = await open('/sports/tennis');
    expect(harness.routeNativeElement?.querySelector('.detail-loading')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('main h1')).toBeNull();
    http.expectOne(api + 'sports/tennis/').flush(publishedSport);
    const photoUrl = '/api/v1/public/programs/43/photo/?v=' + 'd'.repeat(32);
    const program = { id: '43', sportId: '82', slug: 'practice', title: 'Published practice', description: 'Club program details.', requiresMembership: true, photoUrl };
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(api + 'programs/?sportId=82').flush({ items: [program], nextCursor: 'next' });
    });
    http.expectOne(api + 'programs/?sportId=82&cursor=next').flush({ items: [{ ...program, id: '44', title: 'Second program' }], nextCursor: null });
    http.expectOne(api + 'facilities/?sportId=82&limit=4').flush({ items: [publishedFacility], nextCursor: null });
    http.expectOne(api + 'coaches/?sportId=82&limit=4').flush({ items: [publishedCoach], nextCursor: null });
    await harness.fixture.whenStable();
    expect(text(harness)).toContain('Published tennis');
    expect(text(harness)).toContain('Second program');
    expectOriginal(harness, 'scx-video-background img', '/images/originals/sports/tennis.png');
    expect(harness.routeNativeElement?.querySelector('scx-video-background img')?.getAttribute('loading')).toBe('eager');
    expect(harness.routeNativeElement?.querySelector('#programs img')?.getAttribute('src')).toBe(photoUrl);
    const card = harness.routeNativeElement?.querySelector('#programs .program-card--media');
    expect(card?.querySelector('.program-copy h3')?.textContent).toContain('Published practice');
    expect(card?.querySelector('.program-meta')?.textContent).toContain('Membership required');
    expect(harness.routeNativeElement?.querySelector('a[href="/facilities/main-court"]')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('a[href="/coaches/coach-profile"]')).toBeTruthy();
    expect(harness.routeNativeElement?.querySelector('a[href="/member?section=training"]')).toBeTruthy();
    http.verify();
  });

  it('renders a sport without cinematic media in the constrained still-image frame', async () => {
    const http = setup('live');
    const harness = await open('/sports/badminton');
    http.expectOne(api + 'sports/badminton/').flush({ ...publishedSport, slug: 'badminton', name: 'Badminton' });
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(api + 'programs/?sportId=82').flush(emptyPage);
    });
    http.expectOne(api + 'facilities/?sportId=82&limit=4').flush(emptyPage);
    http.expectOne(api + 'coaches/?sportId=82&limit=4').flush(emptyPage);
    await harness.fixture.whenStable();
    const image = harness.routeNativeElement?.querySelector('.detail-image--sport img');
    expect(image?.getAttribute('src')).toBe('/images/originals/sports/badminton.png');
    expect(image?.getAttribute('alt')).toBe('Badminton');
    http.verify();
  });

  it('uses the selected sport ID for live coach filters and treats facilities as availability previews', async () => {
    const http = setup('live');
    const harness = await open('/coaches');
    http.expectOne(api + 'coaches/').flush({ items: [publishedCoach], nextCursor: null });
    http.expectOne(api + 'sports/?limit=100').flush({ items: [publishedSport], nextCursor: null });
    await harness.fixture.whenStable();
    update(harness, 'main select', '82', 'change');
    await vi.waitFor(() => {
      http.expectOne(request => request.url === api + 'coaches/' && request.params.get('sportId') === '82')
        .flush({ items: [publishedCoach], nextCursor: null });
    });
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('a[href="/coaches/coach-profile"]')).toBeTruthy();

    await harness.navigateByUrl('/facilities/main-court');
    TestBed.tick();
    http.expectOne(api + 'facilities/main-court/').flush(publishedFacility);
    await harness.fixture.whenStable();
    http.expectNone(api + 'sports/?limit=100');
    expect(text(harness)).toContain('Published capacity 12');
    expect(harness.routeNativeElement?.querySelector('scx-coach-photo img')?.getAttribute('src')).toBe(publishedFacility.photoUrl);
    expect(text(harness)).toContain('Booking times and availability are unavailable');
    expect(harness.routeNativeElement?.querySelector('main a[href="/sports/tennis"]')).toBeTruthy();
    http.verify();
  });

  it('uses the published identity and sport association on a coach detail', async () => {
    const http = setup('live');
    const harness = await open('/coaches/kabir-malhotra');
    const photoUrl = '/api/v1/public/coaches/23/photo/?v=' + 'b'.repeat(32);
    http.expectOne(api + 'coaches/kabir-malhotra/').flush({ ...publishedCoach, slug: 'kabir-malhotra', photoUrl, experience: 'Published coaching experience' });
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(api + 'sports/?limit=100').flush({ items: [publishedSport], nextCursor: null });
    });
    await harness.fixture.whenStable();
    expect(text(harness)).toContain('Published qualification');
    expect(text(harness)).toContain('Published coaching experience');
    expectOriginal(harness, 'scx-coach-photo img', '/images/originals/coaches/kabir-malhotra.png');
    expect(text(harness)).not.toContain('Club coaching profile preview');
    expect(harness.routeNativeElement?.querySelector('a[href="/sports/tennis#programs"]')).toBeTruthy();
    http.verify();
  });

  it('routes a bookable facility to real Member availability', async () => {
    const http = setup('live');
    const harness = await open('/facilities/badminton-court-01');
    http.expectOne(api + 'facilities/badminton-court-01/').flush({
      ...publishedFacility, slug: 'badminton-court-01', memberBookable: true,
    });
    await vi.waitFor(() => {
      TestBed.tick();
      http.expectOne(api + 'sports/?limit=100').flush({ items: [publishedSport], nextCursor: null });
    });
    await harness.fixture.whenStable();
    expect(harness.routeNativeElement?.querySelector('scx-coach-photo img')?.getAttribute('src'))
      .toBe('/images/originals/facilities/badminton-court-01.webp');
    expect(harness.routeNativeElement?.querySelector('a[href="/member?section=reservations"]')?.textContent)
      .toContain('Check Member availability');
    expect(text(harness)).not.toContain('availability are unavailable');
    http.verify();
  });

  it('uses the original sport image on the live homepage', async () => {
    const http = setup('live');
    const harness = await open('/');
    const requests = http.match(request => request.url.startsWith(api));
    expect(requests.some(request => request.request.url === api + 'sports/' && request.request.params.get('limit') === '100')).toBe(true);
    for (const request of requests) {
      request.flush({ items: request.request.url === api + 'sports/' && request.request.params.get('limit') === '100' ? [publishedSport] : [], nextCursor: null });
    }
    await vi.waitFor(() => expect(harness.routeNativeElement?.querySelector('scx-accordion-gallery img')).toBeTruthy());
    await harness.fixture.whenStable();
    harness.detectChanges();
    expectOriginal(harness, '#sports scx-accordion-gallery img', '/images/originals/sports/tennis.png');
    http.verify();
  });

  it('uses originals only for matched records in the live coaches catalogue', async () => {
    const http = setup('live');
    const harness = await open('/coaches');
    const photoUrl = '/api/v1/public/coaches/23/photo/?v=' + 'b'.repeat(32);
    const newCoachPhoto = '/api/v1/public/coaches/24/photo/?v=' + 'c'.repeat(32);
    http.expectOne(api + 'coaches/').flush({
      items: [
        { ...publishedCoach, slug: 'kabir-malhotra', photoUrl },
        { ...publishedCoach, id: '24', displayName: 'New coach', photoUrl: newCoachPhoto },
        { ...publishedCoach, id: '25', displayName: 'Coach without media', photoUrl: undefined },
      ],
      nextCursor: null,
    });
    http.expectOne(api + 'sports/?limit=100').flush({ items: [publishedSport], nextCursor: null });
    await harness.fixture.whenStable();
    const coachImages = harness.routeNativeElement!.querySelectorAll('scx-coach-card scx-coach-photo img');
    expect(coachImages[0].getAttribute('loading')).toBe('eager');
    expect(coachImages[1].getAttribute('loading')).toBe('lazy');
    expect(coachImages[1].getAttribute('src')).toBe(newCoachPhoto);
    expectOriginal(harness, 'scx-coach-card:first-of-type img', '/images/originals/coaches/kabir-malhotra.png');
    expect(harness.routeNativeElement?.querySelectorAll('scx-coach-card .fallback')).toHaveLength(2);
    http.verify();
  });

  it('shows coach profiles with optional real fields omitted and keeps the profile link', async () => {
    const http = setup('live');
    const harness = await open('/coaches');
    const sparseCoach = {
      id: '44', slug: 'coach-without-highlights', displayName: 'Coach With No Highlights',
      biography: null, specialization: null, sportIds: [], qualificationLabels: [],
    };
    http.expectOne(api + 'coaches/').flush({ items: [sparseCoach], nextCursor: null });
    http.expectOne(api + 'sports/?limit=100').flush({ items: [], nextCursor: null });
    await harness.fixture.whenStable();
    const card = harness.routeNativeElement!.querySelector('scx-coach-card')!;
    expect(card.textContent).toContain('Coach With No Highlights');
    expect(card.textContent).not.toContain('Experience');
    expect(card.textContent).not.toContain('Qualification');
    expect(card.querySelector('a[href="/coaches/coach-without-highlights"]')?.textContent).toContain('View Profile');
    http.verify();
  });

  it('binds original and API facility images, sport associations, and eligible booking navigation', async () => {
    const http = setup('live');
    const harness = await open('/facilities');
    const currentFacility = {
      ...publishedFacility,
      slug: 'badminton-court-01',
      name: 'Original Badminton Court',
      memberBookable: false,
      photoUrl: '/api/v1/public/facilities/18/photo/?v=' + 'c'.repeat(32),
    };
    const futureFacility = {
      ...publishedFacility,
      id: '19',
      slug: 'new-facility',
      name: 'New Bookable Facility',
      memberBookable: true,
      photoUrl: '/api/v1/public/facilities/19/photo/?v=' + 'd'.repeat(32),
    };
    http.expectOne(api + 'facilities/').flush({ items: [currentFacility, futureFacility], nextCursor: null });
    http.expectOne(api + 'sports/?limit=100').flush({ items: [publishedSport], nextCursor: null });
    await harness.fixture.whenStable();
    const cards = harness.routeNativeElement!.querySelectorAll('scx-facility-card');
    expect(cards[1].querySelector('article')?.classList.contains('catalogue-spotlight')).toBe(false);
    expect(cards[0].querySelector('img')?.getAttribute('src')).toBe('/images/originals/facilities/badminton-court-01.webp');
    expect(cards[1].querySelector('img')?.getAttribute('src')).toBe(futureFacility.photoUrl);
    expect(cards[0].querySelector('img')?.getAttribute('loading')).toBe('eager');
    expect(cards[1].querySelector('img')?.getAttribute('loading')).toBe('lazy');
    expect(cards[1].textContent).toContain('Published tennis');
    expect(cards[1].querySelector('a[href="/member?section=reservations"]')?.textContent).toContain('Book facility');
    expect(cards[0].querySelector('a[href="/member?section=reservations"]')).toBeNull();
    expect(cards[1].querySelector('a[href="/facilities/new-facility"]')).toBeTruthy();
    const book = cards[1].querySelector<HTMLAnchorElement>('a[href="/member?section=reservations"]')!;
    cards[1].querySelector('article')!.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
    cards[1].querySelector('article')!.dispatchEvent(new MouseEvent('mouseleave', { bubbles: true }));
    book.focus();
    expect(book.isConnected).toBe(true);
    expect(book.getAttribute('href')).toBe('/member?section=reservations');
    http.verify();
  });
});
