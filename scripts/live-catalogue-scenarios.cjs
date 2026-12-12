const prefix = '/api/v1/public/';
const testSport = {
  id: '901', slug: 'tennis', name: 'API fixture tennis', category: 'Court',
  description: 'Fixture used to verify the published sports view.', enrollmentRequired: false,
};
const catalogues = {
  [prefix + 'facilities/']: [
    { id: '902', slug: 'fixture-court', name: 'API fixture court', kind: 'COURT', capacity: 12, memberBookable: true, sportIds: [] },
  ],
  [prefix + 'coaches/']: [
    { id: '903', slug: 'fixture-coach', displayName: 'API fixture coach', qualificationLabels: ['Fixture qualification'], sportIds: [] },
  ],
  [prefix + 'plan-versions/']: [
    { id: '904', planCode: 'GOLD', planName: 'API fixture plan', version: 1, price: '1375.50', currency: 'INR', termMonths: 6,
      activeBookingLimit: 2, weeklyBookingLimit: 3, advanceBookingDays: 5, benefits: { includedBenefits: ['Fixture benefit'] } },
  ],
  [prefix + 'events/']: [
    { id: '905', slug: 'fixture-event', title: 'API fixture event', kind: 'EVENT', status: 'OPEN',
      startsAt: '2027-01-05T10:00:00Z', endsAt: '2027-01-05T11:00:00Z',
      registrationClosesAt: '2027-01-04T10:00:00Z', capacity: 10, requiresMembership: false },
  ],
};

function response(url) {
  if (url.pathname === prefix + 'sports/') {
    return url.searchParams.has('cursor')
      ? { items: [{ ...testSport, id: '906', slug: 'climbing', name: 'API fixture climbing' }], nextCursor: null }
      : { items: [testSport], nextCursor: 'browser+cursor' };
  }
  if (Object.hasOwn(catalogues, url.pathname)) return { items: catalogues[url.pathname], nextCursor: null };
  return undefined;
}

async function check({assert, evaluate, goto, viewport, media, waitFor, errors, apiRequests}) {
  assert.deepEqual(apiRequests, [], 'Preview scenarios must never request the business API.');
  const firstApiRequest = apiRequests.length;
  await media('light', 'reduce');
  await viewport(320,800);
  await goto('/?catalogue-check=live','BEYOND THE GAME.');
  await waitFor(async () => {
    const text = await evaluate('document.querySelector("scx-live-public-catalogue")?.textContent');
    for (const phrase of ['API fixture tennis', 'API fixture court', 'API fixture coach', '1375.50', 'API fixture event']) {
      assert.ok(text?.includes(phrase), 'Missing ' + phrase);
    }
    assert.ok(!text?.includes('Example formats'));
  });
  assert.equal(apiRequests.length - firstApiRequest, 5);
  for (const [width, height] of [[320,800], [768,950], [1440,950]]) {
    await viewport(width, height);
    const size = await evaluate('({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth})');
    assert.ok(size.scroll <= size.client + 1, JSON.stringify({width,...size}));
  }
  await evaluate('document.querySelector("#sports nav button:last-child").click()');
  await waitFor(async () => {
    assert.equal(await evaluate('document.querySelector("#sports scx-sport-card h3")?.textContent'), 'API fixture climbing');
    assert.equal(await evaluate('document.querySelector("#sports nav span")?.textContent.trim()'), 'Page 2');
  });
  assert.equal(new URL(apiRequests.at(-1), 'http://localhost').searchParams.get('cursor'), 'browser+cursor');
  assert.deepEqual(errors, []);
  console.log('Chrome verified mocked live catalogue data, cursor navigation and no overflow at 320, 768 and 1440 px. Preview sent no business requests.');
}

module.exports = { response, check };
