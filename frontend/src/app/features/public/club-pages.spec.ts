import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { routes } from '../../app.routes';
import { CATALOGUE_MODE } from '../../data-access/catalogue-mode';

describe('essential club pages', () => {
  function setup(mode = 'preview') {
    TestBed.configureTestingModule({providers: [provideRouter(routes), provideHttpClient(), provideHttpClientTesting(),
      {provide: CATALOGUE_MODE, useValue: mode}]});
    return TestBed.inject(HttpTestingController);
  }

  it('compares preview tiers and links a selected tier to enquiries', async () => {
    const http = setup();
    const harness = await RouterTestingHarness.create('/memberships');
    const page = harness.routeNativeElement!;
    expect(page.querySelectorAll('scx-membership-card').length).toBe(3);
    page.querySelector<HTMLButtonElement>('scx-membership-card button')!.click();
    harness.detectChanges();
    expect(page.querySelector('button[aria-pressed=true]')).toBeTruthy();
    expect(page.querySelector('main a[href="/contact"]')).toBeTruthy();
    expect(page.querySelector('scx-membership-comparison')).toBeTruthy();
    http.expectNone(() => true);
  });

  it('searches preview events and provides local detail disclosures', async () => {
    const http = setup();
    const harness = await RouterTestingHarness.create('/events');
    const page = harness.routeNativeElement!;
    const field = page.querySelector<HTMLInputElement>('input[type=search]')!;
    field.value = 'doubles';
    field.dispatchEvent(new Event('input'));
    harness.detectChanges();
    expect(page.querySelectorAll('scx-event-card').length).toBe(1);
    expect(page.querySelector('details')?.textContent).toContain('Online registration is unavailable');
    http.expectNone(() => true);
  });

  it('renders a published plan and exposes retry for failed live events', async () => {
    const http = setup('live');
    const harness = await RouterTestingHarness.create('/memberships');
    http.expectOne('/api/v1/public/plan-versions/').flush({items: [{
      planCode: 'SILVER', planName: 'Published plan', price: '120.50', currency: 'INR', termMonths: 2,
      activeBookingLimit: 1, weeklyBookingLimit: 1, advanceBookingDays: 1, benefits: {},
    }], nextCursor: null});
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('INR 120.50');
    await harness.navigateByUrl('/events');
    http.expectOne('/api/v1/public/events/').flush(null, {status: 503, statusText: 'Unavailable'});
    harness.detectChanges();
    expect(harness.routeNativeElement?.querySelector('[role=alert]')).toBeTruthy();
    const retry = harness.routeNativeElement!.querySelector<HTMLButtonElement>('.catalogue-actions > button')!;
    retry.click();
    http.expectOne('/api/v1/public/events/').flush({items: [], nextCursor: null});
    harness.detectChanges();
    expect(harness.routeNativeElement?.textContent).toContain('No events found');
    http.verify();
  });

  it('validates a draft and leaves submission unavailable', async () => {
    const http = setup('live');
    const harness = await RouterTestingHarness.create('/contact');
    const page = harness.routeNativeElement!;
    const submit = () => {
      page.querySelector('form')!.dispatchEvent(new Event('submit'));
      harness.detectChanges();
    };
    submit();
    expect(page.querySelectorAll('main [aria-invalid=true]').length).toBe(3);
    for (const [name, value] of Object.entries({name:'Example name',email:'member@example.invalid',message:'Club enquiry'})) {
      const input = page.querySelector<HTMLInputElement>(`[formControlName="${name}"]`)!;
      input.value = value;
      input.dispatchEvent(new Event('input'));
    }
    submit();
    expect(page.querySelector('main [role=status]')?.textContent).toContain('Online submission is unavailable');
    await harness.navigateByUrl('/about');
    expect(harness.routeNativeElement?.querySelector('main a[href="/sports"]')).toBeTruthy();
    http.expectNone(() => true);
  });
});
