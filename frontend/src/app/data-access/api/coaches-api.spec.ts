import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { CoachesApi } from './coaches-api';

describe('Coach REST adapter', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => TestBed.inject(HttpTestingController).verify());

  const draft = {
    slug: 'new-coach', displayName: 'New Coach', biography: null, sportIds: ['7'], qualificationLabels: [], published: true,
  };

  it('reads server-filtered pages and maps IDs and public fields explicitly', async () => {
    const api = TestBed.inject(CoachesApi);
    const http = TestBed.inject(HttpTestingController);
    const result = firstValueFrom(api.list({ sportId: '7', sort: '-name', cursor: 'page2' }));
    const request = http.expectOne(req => req.url === '/api/v1/public/coaches/' &&
      req.params.get('sportId') === '7' && req.params.get('sort') === '-name' && req.params.get('cursor') === 'page2');
    request.flush({ items: [{ ...draft, id: 15, sportIds: [7], email: 'private@example.invalid' }], nextCursor: null });
    const { items } = await result;
    expect(items[0]).toEqual({ id: '15', slug: 'new-coach', displayName: 'New Coach',
      sportIds: ['7'], biography: null, specialization: null, qualificationLabels: [] });
  });

  it('uses CSRF for writes, invalidates after success, and propagates backend conflicts', async () => {
    const api = TestBed.inject(CoachesApi);
    const http = TestBed.inject(HttpTestingController);
    const saved = firstValueFrom(api.save(draft, '15'));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const request = http.expectOne({ method: 'PATCH', url: '/api/v1/admin/coaches/15/' });
    expect(request.request.body).toEqual(draft);
    request.flush({ ...draft, id: '15' });
    await expect(saved).resolves.toMatchObject({ id: '15', published: true });
    expect(api.revision()).toBe(1);

    const deleting = firstValueFrom(api.delete('15'));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    http.expectOne({ method: 'DELETE', url: '/api/v1/admin/coaches/15/' })
      .flush({}, { status: 409, statusText: 'Conflict' });
    await expect(deleting).rejects.toMatchObject({ kind: 'conflict' });
    expect(api.revision()).toBe(1);
  });

  it('sends the photo and coach fields together and supports explicit removal', async () => {
    const api = TestBed.inject(CoachesApi);
    const http = TestBed.inject(HttpTestingController);
    const photo = new File(['fixture'], 'portrait.png', { type: 'image/png' });
    const save = firstValueFrom(api.save({ ...draft, experience: 'Fixture sessions', photo }, '15'));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const request = http.expectOne({ method: 'PATCH', url: '/api/v1/admin/coaches/15/' });
    const body = request.request.body as FormData;
    expect(body.get('photo')).toBe(photo);
    expect(body.get('sportIds')).toBe('["7"]');
    const photoUrl = '/api/v1/public/coaches/15/photo/?v=' + 'a'.repeat(32);
    request.flush({ ...draft, id: '15', photoUrl, experience: 'Fixture sessions' });
    await expect(save).resolves.toMatchObject({ photoUrl, experience: 'Fixture sessions' });
    const remove = firstValueFrom(api.save({ ...draft, photo: null }, '15'));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const removing = http.expectOne({ method: 'PATCH', url: '/api/v1/admin/coaches/15/' });
    expect(removing.request.body.photo).toBeNull();
    removing.flush({ ...draft, id: '15', photoUrl: null });
    await remove;
  });
});
