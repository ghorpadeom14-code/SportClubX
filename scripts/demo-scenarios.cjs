module.exports = async function verifyDemo(context) {
  const { assert, evaluate, send, viewport, goto, media, waitFor, errors, apiRequests } = context;
  const ready = async (path, phrase) => waitFor(async () => {
    assert.equal(await evaluate('location.pathname + location.search'), path);
    assert.ok((await evaluate('document.querySelector("main")?.innerText'))?.toLowerCase().includes(phrase.toLowerCase()));
  });
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const button = (container, label) => evaluate(
    '[...document.querySelectorAll(' + JSON.stringify(container + ' button') + ')].find(button => ' +
    'button.textContent.trim() === ' + JSON.stringify(label) + ').click()');
  const useSearch = value => evaluate('(() => { const input = document.querySelector("main input[type=search]"); ' +
    'input.value = ' + JSON.stringify(value) + '; input.dispatchEvent(new Event("input", {bubbles:true})); })()');
  const fits = () => waitFor(async () => {
    const size = await evaluate(`(() => {
      const { clientWidth, scrollWidth } = document.documentElement;
      return { clientWidth, scrollWidth, overflowing: scrollWidth <= clientWidth + 1 ? [] :
        [...document.querySelectorAll('body *')].filter(element => element.getBoundingClientRect().right > clientWidth + 1)
          .slice(0, 12).map(element => element.localName + '.' + (element.getAttribute('class') ?? '')) };
    })()`);
    assert.ok(size.scrollWidth <= size.clientWidth + 1, JSON.stringify(size));
  });

  await viewport(1440, 900);
  await media('light', 'reduce');
  await goto('/auth/sign-in', 'SIGN IN');
  await waitFor(async () => assert.ok(apiRequests.includes('/api/v1/auth/session/')));
  assert.ok(await evaluate('Boolean(document.querySelector("form #auth-email") && document.querySelector("form #auth-password"))'));
  await fits();
  const beforeDemo = apiRequests.length;
  await evaluate('document.querySelector(".demo-entry").focus()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await ready('/member', 'Welcome, Aarav Sharma.');
  await fits();
  assert.match(await evaluate('document.querySelector(".demo-notice").innerText'), /Demo Mode/);
  assert.match(await evaluate('document.querySelector(".dashboard-metrics").innerText'), /Premium Member/);
  assert.match(await evaluate('document.querySelector(".dashboard-metrics").innerText'), /Tennis and Basketball/);
  await button('.sidebar', 'Bookings');
  await ready('/member?section=reservations', 'Booking history');
  await click('scx-dashboard-feed summary');
  assert.ok(await evaluate('document.querySelector("scx-dashboard-feed details").open'));
  await goto('/member?section=reservations', 'MEMBER PORTAL');
  await ready('/member?section=reservations', 'Sample confirmed');
  await button('.sidebar', 'Membership');
  await ready('/member?section=membership', 'Premium Member');
  await click('scx-dashboard-feed summary');
  assert.match(await evaluate('document.querySelector("details[open]").innerText'), /Example renewal/);
  await button('.sidebar', 'Payments');
  await ready('/member?section=payments', 'Sample transaction history');
  await click('button[aria-label="Open demo member profile"]');
  await ready('/member?section=account', 'Fictional member profile');

  await button('.sidebar', 'Sports & training');
  await ready('/member?section=training', 'Tennis skills clinic');
  await click('.demo-links a[href="/sports"]');
  await ready('/sports', 'Featured Sports Explorer');
  await useSearch('tennis');
  await waitFor(async () => assert.equal(await evaluate('document.querySelectorAll("scx-sport-card").length'), 1));
  await click('scx-sport-card a');
  await ready('/sports/tennis', 'Tennis');
  await click('.demo-navigation a');
  await ready('/member', 'Welcome, Aarav Sharma.');
  await button('.sidebar', 'Sports & training');
  await ready('/member?section=training', 'Browse coaches');
  await click('.demo-links a[href="/coaches"]');
  await ready('/coaches', 'Club coaching profile preview');
  await click('scx-coach-card a');
  await ready('/coaches/club-coaching', 'Club coaching profile preview');
  await goto('/facilities', 'FACILITIES');
  await ready('/facilities', 'Club courts');
  await click('scx-facility-card a[href="/facilities/club-courts"]');
  await ready('/facilities/club-courts', 'Club courts');
  await goto('/admin', 'MEMBER PORTAL');
  await ready('/member', 'Welcome, Aarav Sharma.');
  assert.equal(await evaluate('Boolean(document.querySelector(".sidebar").textContent.includes("Club operations"))'), false);

  await viewport(390, 844);
  await media('dark', 'reduce');
  await goto('/member', 'MEMBER PORTAL');
  await fits();
  assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'), 'dark');
  await click('.drawer-toggle');
  await waitFor(async () => assert.ok(await evaluate('Boolean(document.querySelector("dialog[open]"))')));
  await button('dialog[open]', 'Member profile');
  await ready('/member?section=account', 'Fictional member profile');
  await fits();
  assert.deepEqual(apiRequests.slice(beforeDemo), [], 'Demo should make zero requests to the Django boundary.');

  await button('.demo-notice', 'Exit Demo');
  await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/'));
  assert.equal(await evaluate('sessionStorage.getItem("sportclubx-member-demo")'), null);
  await goto('/member', 'SIGN IN');
  assert.match(await evaluate('location.search'), /returnTo=%2Fmember/);
  assert.deepEqual(errors, []);
  console.log('Chrome verified offline demo entry, profile, sections, refresh, browsing, filtering, Admin denial and exit.');
  console.log('Verified 1440px light and 390px dark layouts, with zero Django requests while the demo was active.');
};
