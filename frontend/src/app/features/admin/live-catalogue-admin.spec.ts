import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { vi } from 'vitest';
import { LiveCatalogueAdmin } from './live-catalogue-admin';
import { CatalogueAdminApi } from '../../data-access/api/catalogue-admin-api';
import { CataloguePhotoEditor } from './catalogue-photo-editor';

function pick(input: HTMLInputElement, file: File) {
  Object.defineProperty(input, 'files', { configurable: true, value: [file] });
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

describe('Live Admin catalogue', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideHttpClient(), provideHttpClientTesting()] }));
  afterEach(() => {
    vi.unstubAllGlobals();
    TestBed.inject(HttpTestingController).verify();
  });

  it('keeps the accepted filename and preview, rejects invalid replacements, and clears the picker on removal', () => {
    const createObjectURL = vi.fn()
      .mockReturnValueOnce('blob:initial')
      .mockReturnValueOnce('blob:replacement')
      .mockReturnValueOnce('blob:reselected');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', class extends URL {
      static override createObjectURL = createObjectURL;
      static override revokeObjectURL = revokeObjectURL;
    });
    const fixture = TestBed.createComponent(CataloguePhotoEditor);
    fixture.componentRef.setInput('kind', 'coaches');
    fixture.detectChanges();
    const page = fixture.nativeElement as HTMLElement;
    const input = page.querySelector('input')!;
    const preview = () => page.querySelector('img')?.getAttribute('src');
    const reset = vi.spyOn(input, 'value', 'set');
    const initial = new File([new Uint8Array(2_110_000)], 'original.png', { type: 'image/png' });
    const replacement = new File(['fixture'], 'replacement.webp', { type: 'image/webp' });
    pick(input, initial);
    fixture.detectChanges();
    expect(reset).not.toHaveBeenCalled();
    expect(fixture.componentInstance.photo()).toBe(initial);
    expect(preview()).toBe('blob:initial');

    for (const invalid of [
      new File(['fixture'], 'invalid.svg', { type: 'image/svg+xml' }),
      new File([new Uint8Array(4 * 1024 * 1024 + 1)], 'large.jpg', { type: 'image/jpeg' }),
    ]) {
      pick(input, invalid);
      fixture.detectChanges();
      expect(reset).toHaveBeenLastCalledWith('');
      expect(page.querySelector('[role="alert"]')?.textContent).toContain('Still selected: original.png');
      expect(fixture.componentInstance.photo()).toBe(initial);
      expect(preview()).toBe('blob:initial');
    }

    pick(input, replacement);
    fixture.detectChanges();
    expect(preview()).toBe('blob:replacement');
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:initial');
    expect(page.querySelector('[role="alert"]')).toBeNull();
    reset.mockClear();
    page.querySelector('button')!.click();
    fixture.detectChanges();
    expect(reset).toHaveBeenCalledWith('');
    expect(fixture.componentInstance.photo()).toBeNull();
    expect(preview()).toBeUndefined();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:replacement');
    pick(input, replacement);
    fixture.detectChanges();
    expect(preview()).toBe('blob:reselected');
    fixture.destroy();
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:reselected');
  });

  it.each(['sports', 'facilities', 'programs'] as const)('uploads and removes a %s photo through Admin CRUD', async kind => {
    const api = TestBed.inject(CatalogueAdminApi);
    const http = TestBed.inject(HttpTestingController);
    const path = '/api/v1/admin/' + kind + '/17/';
    const photo = new File(['fixture'], 'photo.png', { type: 'image/png' });
    const saved = firstValueFrom(api.save(kind, { published: true }, '17', photo));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const request = http.expectOne({ method: 'PATCH', url: path });
    expect((request.request.body as FormData).get('photo')).toBe(photo);
    request.flush({ id: '17', published: true });
    await saved;
    const removed = firstValueFrom(api.save(kind, {}, '17', null));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const removal = http.expectOne({ method: 'PATCH', url: path });
    expect(removal.request.body).toEqual({ photo: null });
    removal.flush({ id: '17', photoUrl: null });
    await removed;
    expect(api.revision()).toBe(2);
  });

  it('creates a sport, refreshes the table, and confirms deactivation without deleting it', async () => {
    vi.stubGlobal('URL', class extends URL {
      static override createObjectURL = vi.fn(() => 'blob:sport');
      static override revokeObjectURL = vi.fn();
    });
    const fixture = TestBed.createComponent(LiveCatalogueAdmin);
    fixture.componentRef.setInput('kind', 'sports');
    const http = TestBed.inject(HttpTestingController);
    const path = '/api/v1/admin/sports/';
    const page = fixture.nativeElement as HTMLElement;
    const button = (scope: ParentNode, label: string) =>
      [...scope.querySelectorAll('button')].find(item => item.textContent?.trim() === label)!;
    fixture.detectChanges();
    http.expectOne(req => req.method === 'GET' && req.url === path).flush({ items: [], nextCursor: null });
    fixture.detectChanges();
    for (const dialog of page.querySelectorAll('dialog')) {
      dialog.showModal = () => { dialog.open = true; };
      dialog.close = () => { dialog.open = false; dialog.dispatchEvent(new Event('close')); };
    }
    button(page, 'Add sport').click();
    fixture.detectChanges();
    const form = page.querySelector('form')!;
    const sport = { id: '17', name: 'Squash', slug: 'squash', category: 'Court', description: '', enrollmentRequired: false, published: true };
    for (const key of ['name', 'slug', 'category'] as const) form.querySelector<HTMLInputElement>(`[name="${key}"]`)!.value = sport[key];
    form.querySelector<HTMLInputElement>('[name="published"]')!.checked = true;
    const photo = new File(['fixture'], 'squash.png', { type: 'image/png' });
    pick(form.querySelector<HTMLInputElement>('[type="file"]')!, photo);
    fixture.detectChanges();
    form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const create = http.expectOne({ method: 'POST', url: path });
    const body = create.request.body as FormData;
    expect(body.get('name')).toBe('Squash');
    expect(body.get('published')).toBe('true');
    expect(body.get('photo')).toBe(photo);
    create.flush(sport);
    http.expectOne(req => req.method === 'GET' && req.url === path).flush({ items: [sport], nextCursor: null });
    fixture.detectChanges();
    button(page, 'View and edit').click();
    fixture.detectChanges();
    const edit = page.querySelector('form')!;
    edit.querySelector<HTMLInputElement>('[name="name"]')!.value = 'Club Squash';
    edit.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const rename = http.expectOne({ method: 'PATCH', url: path + '17/' });
    expect(rename.request.body).toEqual({ name: 'Club Squash' });
    rename.flush({ ...sport, name: 'Club Squash' });
    http.expectOne(req => req.method === 'GET' && req.url === path).flush({ items: [{ ...sport, name: 'Club Squash' }], nextCursor: null });
    fixture.detectChanges();
    button(page, 'View and edit').click();
    fixture.detectChanges();
    button(page, 'Deactivate').click();
    fixture.detectChanges();
    http.expectNone({ method: 'PATCH', url: path + '17/' });
    button(page, 'Confirm deactivation').click();
    http.expectOne('/api/v1/auth/csrf/').flush(null);
    const update = http.expectOne({ method: 'PATCH', url: path + '17/' });
    expect(update.request.body).toEqual({ published: false });
    update.flush({ ...sport, published: false });
    http.expectOne(req => req.method === 'GET' && req.url === path).flush({ items: [{ ...sport, published: false }], nextCursor: null });
    fixture.detectChanges();
    expect(page.textContent).toContain('Draft');
  });
});
