import { TestBed } from '@angular/core/testing';
import { Router, provideRouter, withComponentInputBinding } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';

import { routes } from './app.routes';

describe('development routes', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideRouter(routes, withComponentInputBinding())],
    });
  });

  it.each([
    ['/', 'SportClubX'],
    ['/auth', 'Authentication'],
    ['/member', 'Member portal'],
    ['/admin', 'Admin portal'],
    ['/super-admin', 'Super admin portal'],
    ['/not-found', 'Page not found'],
  ])('renders the shell for %s', async (url, heading) => {
    const harness = await RouterTestingHarness.create(url);

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe(heading);
  });

  it('redirects unknown URLs to the not-found shell', async () => {
    const harness = await RouterTestingHarness.create('/unregistered/path');

    expect(TestBed.inject(Router).url).toBe('/not-found');
    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Page not found');
  });

  it('keeps shell content when query parameters collide with the component input names', async () => {
    const harness = await RouterTestingHarness.create('/admin?heading=Other&description=Other');

    expect(harness.routeNativeElement?.querySelector('h1')?.textContent?.trim()).toBe('Admin portal');
    expect(harness.routeNativeElement?.querySelector('p')?.textContent).toContain('Development shell');
  });
});
