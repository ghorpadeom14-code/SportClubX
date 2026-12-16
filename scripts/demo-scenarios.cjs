const { writeFile } = require('node:fs/promises');

module.exports = async function verifyDemo(context, { local = false } = {}) {
  const { assert, evaluate, send, viewport, goto, media, waitFor, errors, apiRequests, failedResources } = context;
  const ready = (path, phrase) => waitFor(async () => {
    assert.equal(await evaluate('location.pathname + location.search'), path);
    assert.ok((await evaluate('document.querySelector("main")?.innerText'))?.toLowerCase().includes(phrase.toLowerCase()), phrase);
  });
  const click = selector => evaluate('document.querySelector(' + JSON.stringify(selector) + ').click()');
  const button = (label, scope = 'main') => evaluate(
    '[...document.querySelectorAll(' + JSON.stringify(scope + ' button') + ')].find(button => ' +
    'button.textContent.trim() === ' + JSON.stringify(label) + ').click()');
  const section = (id, phrase) => click('.sidebar nav a[href="/member' + (id ? '?section=' + id : '') + '"]')
    .then(() => ready('/member' + (id ? '?section=' + id : ''), phrase));
  const set = (selector, value, type = 'input') => evaluate('(() => { const control = document.querySelector(' +
    JSON.stringify(selector) + '); control.value = ' + JSON.stringify(value) +
    '; control.dispatchEvent(new Event(' + JSON.stringify(type) + ', {bubbles:true})); })()');
  const capture = async name => {
    if (!local) return;
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile('.cache/phase09f-' + name + '.png', Buffer.from(data, 'base64'));
  };
  const fits = () => waitFor(async () => {
    const size = await evaluate(`(() => {
      const { clientWidth, scrollWidth } = document.documentElement;
      return { clientWidth, scrollWidth, overflowing: scrollWidth <= clientWidth + 1 ? [] :
        [...document.querySelectorAll('body *')].filter(element => element.getBoundingClientRect().right > clientWidth + 1)
          .slice(0, 8).map(element => element.localName + '.' + (element.getAttribute('class') ?? '')) };
    })()`);
    assert.ok(size.scrollWidth <= size.clientWidth + 1, JSON.stringify(size));
  });
  const confirm = () => button('Confirm', 'dialog[open]');
  const countMetric = (label, value) => waitFor(async () => assert.equal(await evaluate(
    '[...document.querySelectorAll(".dashboard-metrics article")].find(el=>el.querySelector("h3").textContent.trim()===' +
    JSON.stringify(label) + ').querySelector("strong").textContent.trim()'), String(value)));

  await viewport(1440, 950);
  await media('light', 'reduce');
  await goto('/auth/sign-in', 'SIGN IN');
  await waitFor(async () => assert.ok(failedResources.some(({path}) => path === (local ? '/api/v1/auth/csrf/' : '/api/v1/auth/session/'))));
  assert.ok(await evaluate('Boolean(document.querySelector("form #auth-email") && document.querySelector("form #auth-password"))'));
  const beforeDemo = apiRequests.length;
  await evaluate('document.querySelector(".demo-entry").focus()');
  await send('Input.dispatchKeyEvent', { type: 'keyDown', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
  await send('Input.dispatchKeyEvent', { type: 'keyUp', key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await ready('/member', 'Welcome, Aarav Sharma.');
  await fits();
  await countMetric('Enrolled sports', 2);
  await countMetric('Upcoming bookings', 2);
  await countMetric('Attendance', 1);
  await capture('dashboard');
  await click('button[aria-label="Collapse sidebar"]');
  await waitFor(async () => assert.ok(await evaluate('!!document.querySelector(".portal.compact")')));
  await click('button[aria-label="Expand sidebar"]');

  await click('summary[aria-label="Account menu"]');
  await button('Member profile', '.profile-menu');
  await ready('/member?section=account', 'Fictional member profile');
  await button('Edit profile');
  await set('#demo-email', 'invalid');
  await button('Save profile');
  await ready('/member?section=account', 'Enter a valid sample email address.');
  await set('#demo-email', 'aarav.demo@example.invalid');
  await set('#demo-name', 'Aarav Demo');
  await button('Save profile');
  await ready('/member?section=account', 'Aarav Demo');
  await goto('/member?section=account', 'MEMBER PORTAL');
  await ready('/member?section=account', 'aarav.demo@example.invalid');
  await button('Edit profile');
  await set('#demo-name', 'Discard sample');
  await button('Cancel');
  await ready('/member?section=account', 'Aarav Demo');

  await section('sports', 'My sports');
  await set('main input[type=search]', 'Football');
  await waitFor(async () => assert.equal(await evaluate('document.querySelectorAll("scx-demo-activities article").length'), 1));
  await button('Enroll');
  await confirm();
  await ready('/member?section=sports', 'Leave sport');
  await section('', 'Welcome, Aarav Demo.');
  await countMetric('Enrolled sports', 3);
  await section('training', 'Training schedule');
  await button('Calendar agenda');
  await waitFor(async () => assert.ok(await evaluate('!!document.querySelector(".session-group")')));
  await set('main input[type=search]', 'Football');
  await button('Join session');
  await confirm();
  await ready('/member?section=training', 'Cancel session');
  await button('Cancel session');
  await confirm();
  await ready('/member?section=training', 'Join session');
  await section('sports', 'My sports');
  await set('main input[type=search]', 'Football');
  await button('Leave sport');
  await confirm();
  await ready('/member?section=sports', 'Available');
  await click('scx-demo-activities article a');
  await ready('/sports/football', 'Football');
  await click('.demo-navigation a');
  await ready('/member', 'Welcome, Aarav Demo.');
  await countMetric('Enrolled sports', 2);

  await section('reservations', 'Booking history');
  const slotSelect = 'scx-demo-activities .controls label:nth-child(3) select';
  const slot = await evaluate('document.querySelector(' + JSON.stringify(slotSelect) + ').options[1].value');
  await set(slotSelect, slot, 'change');
  await button('Book demo slot');
  await confirm();
  await section('', 'Welcome, Aarav Demo.');
  await countMetric('Upcoming bookings', 3);
  await section('reservations', 'Booking history');
  await button('Cancel booking');
  await confirm();
  await ready('/member?section=reservations', 'Sample cancelled');
  await section('', 'Welcome, Aarav Demo.');
  await countMetric('Upcoming bookings', 2);

  await section('membership', 'Current membership');
  await button('Demo renewal');
  await confirm();
  await waitFor(async () => assert.ok(await evaluate('!document.querySelector("dialog[open]")')));
  await button('Demo upgrade');
  await confirm();
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("scx-demo-finance article h3").textContent.trim()'), 'Premium Plus Member'));
  await section('payments', 'Sample transaction history');
  assert.equal(await evaluate('document.querySelector("scx-demo-finance .member-grid article strong").textContent.trim()'), '₹8,000');
  await set('main input[type=search]', 'Renewed');
  await waitFor(async () => assert.equal(await evaluate('document.querySelectorAll("main tbody tr").length'), 1));
  await button('View receipt');
  await waitFor(async () => assert.match(await evaluate('document.querySelector("dialog[open] .demo-receipt")?.innerText'), /Sample amount/));
  await click('dialog[open] button[aria-label="Close dialog"]');

  await section('notifications', 'Mark all as read');
  await button('Mark all as read');
  await ready('/member?section=notifications', '0 unread');
  await button('Dismiss');
  await section('settings', 'Account preferences');
  await set('#demo-theme', 'dark', 'change');
  await waitFor(async () => assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark'));
  await click('main input[type=checkbox]');
  await goto('/member?section=settings', 'MEMBER PORTAL');
  await ready('/member?section=settings', 'Account preferences');
  assert.equal(await evaluate('document.querySelector("main input[type=checkbox]").checked'), false);
  await section('events', 'Browse club events');
  await click('main a[href="/events"]');
  await ready('/events', 'Example event formats');
  await goto('/admin', 'MEMBER PORTAL');
  await ready('/member', 'Welcome, Aarav Demo.');
  assert.equal(await evaluate('Boolean(document.querySelector(".sidebar").textContent.includes("Club operations"))'), false);

  for (const width of [320, 390, 768, 1024, 1440]) {
    await viewport(width, 844);
    await fits();
  }
  await viewport(390, 844);
  await click('.drawer-toggle');
  await waitFor(async () => assert.ok(await evaluate('Boolean(document.querySelector("dialog[open]"))')));
  await button('Bookings', 'dialog[open]');
  await ready('/member?section=reservations', 'Booking history');
  await fits();
  await capture('bookings-mobile');
  await goto('/member?section=payments', 'MEMBER PORTAL');
  await ready('/member?section=payments', 'Sample transaction history');
  await fits();
  const caption = await evaluate('document.querySelector("main caption").getBoundingClientRect().width');
  assert.ok(caption > 200, 'The mobile transaction caption must have room to remain readable.');
  await evaluate('document.querySelector("main caption").scrollIntoView({block:"center"})');
  await capture('payments-mobile');

  assert.deepEqual(apiRequests.slice(beforeDemo), [], 'Demo should make zero Django requests.');
  await button('Exit Demo', '.demo-notice');
  await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/'));
  assert.equal(await evaluate('sessionStorage.getItem("sportclubx-member-demo")'), null);
  await goto('/member', 'SIGN IN');
  assert.match(await evaluate('location.search'), /returnTo=%2Fmember/);
  assert.deepEqual(errors, []);
  assert.deepEqual(failedResources.filter(({path}) => !/^\/api\/v1\/auth\/(csrf|refresh|session)\/$/.test(path)), []);
  console.log('Chrome passed: keyboard entry, sidebar collapse, profile validation and refresh, enrolment, training, booking, membership, receipts, notifications, settings, public events, Admin denial, and exit.');
  console.log('Verified light and dark layouts at 320, 390, 768, 1024 and 1440px. Zero Django requests while the demo was active.');
};
