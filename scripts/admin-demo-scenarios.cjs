const { writeFile } = require('node:fs/promises');

module.exports = async function verifyAdminDemo(context, { local = false } = {}) {
  const { assert, evaluate, send, viewport, goto, media, waitFor, errors, apiRequests, failedResources } = context;
  const activeDialog = 'dialog[open]';
  const search = 'main input[type=search]';
  const pathFor = section => '/admin' + (section ? '?section=' + section : '');
  const ready = (path, phrase) => waitFor(async () => {
    assert.equal(await evaluate('location.pathname + location.search'), path);
    assert.ok((await evaluate('document.querySelector("main")?.innerText'))?.toLowerCase().includes(phrase.toLowerCase()), phrase);
  });
  const click = selector => evaluate('(() => { const target = document.querySelector(' + JSON.stringify(selector) +
    '); target.focus(); target.click(); })()');
  const button = (label, scope = 'main') => evaluate('(() => { const target = [...document.querySelectorAll(' +
    JSON.stringify(scope + ' button') + ')].find(button => button.textContent.trim() === ' + JSON.stringify(label) +
    '); target.focus(); target.click(); })()');
  const set = (selector, value, event = 'input') => evaluate('(() => { const control = document.querySelector(' +
    JSON.stringify(selector) + '); control.value = ' + JSON.stringify(value) +
    '; control.dispatchEvent(new Event(' + JSON.stringify(event) + ', {bubbles:true})); })()');
  const open = title => waitFor(async () => assert.equal(await evaluate('document.querySelector("dialog[open] h2")?.textContent.trim()'), title));
  const closed = () => waitFor(async () => assert.equal(await evaluate('document.querySelector("dialog[open]") === null'), true));
  const details = name => click('button[aria-label="View details ' + name + '"]').then(() => open(name));
  const key = async (name, keyCode) => {
    await send('Input.dispatchKeyEvent', { type: 'keyDown', key: name, code: name, windowsVirtualKeyCode: keyCode, ...(name === 'Enter' ? { text: '\r' } : {}) });
    await send('Input.dispatchKeyEvent', { type: 'keyUp', key: name, code: name, windowsVirtualKeyCode: keyCode });
  };
  const section = async (name, scope = '.sidebar') => {
    await click(scope + ' a[href="' + pathFor(name) + '"]');
    await ready(pathFor(name), name ? name + ' directory' : 'Club operations at a glance');
    await waitFor(async () => assert.equal(await evaluate(
      'document.querySelector(' + JSON.stringify(scope + ' a[href="' + pathFor(name) + '"]') + ')?.getAttribute("aria-current")'), 'page'));
  };
  const countMetric = (label, value) => waitFor(async () => assert.equal(await evaluate(
    '[...document.querySelectorAll(".dashboard-metrics article")].find(el=>el.querySelector("h3").textContent.trim()===' +
    JSON.stringify(label) + ')?.querySelector("strong")?.textContent.trim()'), String(value)));
  const fits = width => waitFor(async () => {
    const result = await evaluate('({ width: innerWidth, client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth })');
    assert.equal(result.width, width);
    assert.ok(result.scroll <= result.client + 1, JSON.stringify(result));
  });
  const capture = async name => {
    if (!local) return;
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile('.cache/phase10a-' + name + '.png', Buffer.from(data, 'base64'));
  };
  const theme = async mode => {
    await click('.workspace-header button[aria-label="Color theme"]');
    await click('.theme-menu button[value="' + mode + '"]');
    await waitFor(async () => assert.equal(await evaluate('document.documentElement.dataset.theme'), mode));
  };
  const contrast = selector => waitFor(async () => {
    const ratio = await evaluate(`(() => {
      const element = document.querySelector(${JSON.stringify(selector)});
      const style = getComputedStyle(element);
      const luminance = color => {
        const [r, g, b] = color.match(/[0-9.]+/g).slice(0, 3).map(value => {
          const channel = Number(value) / 255;
          return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
        });
        return .2126 * r + .7152 * g + .0722 * b;
      };
      const [dark, light] = [luminance(style.color), luminance(style.backgroundColor)].sort((a, b) => a - b);
      return (light + .05) / (dark + .05);
    })()`);
    assert.ok(ratio >= 4.5, selector + ' text contrast ' + ratio.toFixed(2));
  });
  const chooseSport = name => evaluate('(() => { const input = [...document.querySelectorAll("dialog[open] fieldset label")]' +
    '.find(label => label.textContent.trim() === ' + JSON.stringify(name) + ').querySelector("input"); input.click(); })()');
  const checkRow = name => waitFor(async () => assert.equal(await evaluate(
    '[...document.querySelectorAll("main tbody th")].some(cell => cell.textContent.trim() === ' + JSON.stringify(name) + ')'), true));

  await viewport(1440, 950);
  await media('light', 'reduce');
  await goto('/auth/sign-in', 'SIGN IN');
  await waitFor(async () => assert.ok(failedResources.some(({path}) => path === (local ? '/api/v1/auth/csrf/' : '/api/v1/auth/session/'))));
  const preDemo = apiRequests.length;
  await evaluate('document.querySelector(".admin-demo-entry").focus()');
  await key('Enter', 13);
  await ready('/admin', 'Welcome, Riya Kulkarni.');
  await fits(1440);
  await countMetric('Registered members', 10);
  await countMetric('Active memberships', 7);
  await countMetric('Sports offered', 3);
  await countMetric('Active coaches', 2);
  await countMetric('Available facilities', 3);
  await countMetric('Active staff', 2);
  await waitFor(async () => assert.equal(await evaluate('document.querySelectorAll(".admin-insights scx-dashboard-chart").length'), 2));
  await contrast('.sidebar .side-links .current');
  await contrast('.demo-notice .status-badge');
  await capture('dashboard');
  await click('button[aria-label="Collapse sidebar"]');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector(".admin-demo").classList.contains("compact")'), true));
  await click('button[aria-label="Expand sidebar"]');
  await click('summary[aria-label="Account menu"]');
  await button('Admin profile', '.profile-menu');
  await open('Demo Admin profile');
  await key('Escape', 27);
  await closed();
  await waitFor(async () => assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Account menu'));

  await section('members');
  await button('Next', 'scx-pagination');
  await waitFor(async () => assert.match(await evaluate('document.querySelector("scx-pagination").innerText'), /Page 2 of 2/));
  await button('Previous', 'scx-pagination');
  await click('th .column-sort');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("th[aria-sort]")?.getAttribute("aria-sort")'), 'ascending'));
  await click('th .column-sort');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("th[aria-sort]")?.getAttribute("aria-sort")'), 'descending'));
  await set('.table-controls select', 'inactive', 'change');
  await ready(pathFor('members'), 'Showing 1–1 of 1');
  await checkRow('Tara Joshi');
  await button('Reset filters and sort');
  await set(search, 'MEM-001');
  await checkRow('Aarav Sharma');
  await set(search, 'aarav.sharma@example.invalid');
  await checkRow('Aarav Sharma');
  await set(search, 'Never matches');
  await ready(pathFor('members'), 'No matching rows');
  await set(search, '');

  const records = [
    { section: 'members', entity: 'member', name: 'Sample Member', fields: { email: 'sample.member@example.invalid', membership: 'Active' }, sport: 'Tennis' },
    { section: 'sports', entity: 'sport', name: 'Sample Badminton', fields: { category: 'Racquet', 'sport-type': 'Both' } },
    { section: 'coaches', entity: 'coach', name: 'Sample Coach', fields: { email: 'sample.coach@example.invalid' }, sport: 'Sample Badminton' },
    { section: 'facilities', entity: 'facility', name: 'Sample Court', fields: { capacity: '8' }, sport: 'Sample Badminton' },
    { section: 'staff', entity: 'staff record', name: 'Sample Staff', fields: { email: 'sample.staff@example.invalid', job: 'Court attendant', department: 'Facilities' } },
  ];
  for (const record of records) {
    const { section: page, entity, name, fields, sport } = record;
    if (page !== 'members') await section(page);
    await button('Add ' + entity);
    await open('Add ' + entity);
    assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Close dialog');
    await set('#admin-record-name', name);
    if (page === 'members') {
      await set('#admin-record-email', 'invalid');
      await button('Save demo record', activeDialog);
      await waitFor(async () => assert.match(await evaluate('document.querySelector("dialog[open] [role=alert]")?.innerText ?? ""'), /valid fictional email/));
    }
    for (const [field, value] of Object.entries(fields)) {
      await set('#admin-record-' + field, value, field === 'membership' || field === 'sport-type' ? 'change' : 'input');
    }
    if (sport) await chooseSport(sport);
    await button('Save demo record', activeDialog);
    await closed();
    await set(search, name);
    await checkRow(name);
    await details(name);
    await button('Edit ' + entity, activeDialog);
    await open('Edit ' + entity);
    await set('#admin-record-name', name + (page === 'sports' ? '' : ' Updated'));
    if (page === 'sports') await set('#admin-record-category', 'Racquet programmes');
    if (page === 'facilities') await set('#admin-record-capacity', '12');
    await button('Save demo record', activeDialog);
    await closed();
    await checkRow(name + (page === 'sports' ? '' : ' Updated'));
    if (page === 'sports') await ready(pathFor(page), 'Racquet programmes');
  }

  await details('Sample Staff Updated');
  await button('Deactivate', activeDialog);
  await open('Deactivate Sample Staff Updated');
  await button('Confirm', activeDialog);
  await closed();
  await ready(pathFor('staff'), 'Inactive');
  await set('.table-controls select', 'inactive', 'change');
  await checkRow('Sample Staff Updated');
  await details('Sample Staff Updated');
  await button('Reactivate', activeDialog);
  await open('Reactivate Sample Staff Updated');
  await button('Confirm', activeDialog);
  await closed();
  await ready(pathFor('staff'), 'No matching rows');
  await section('facilities');
  await set(search, 'Tennis court');
  await checkRow('Tennis court');
  await details('Tennis court');
  await button('Deactivate', activeDialog);
  await open('Deactivate Tennis court');
  await button('Confirm', activeDialog);
  await waitFor(async () => assert.match(await evaluate('document.querySelector("dialog[open] [role=alert]")?.innerText ?? ""'), /upcoming demo bookings/));
  await key('Escape', 27);
  await closed();

  await section('');
  await countMetric('Registered members', 11);
  await countMetric('Active memberships', 8);
  await countMetric('Sports offered', 4);
  await countMetric('Active coaches', 3);
  await countMetric('Available facilities', 4);
  await countMetric('Active staff', 3);
  await ready('/admin', 'Sample Member Updated');
  await click('button[aria-label^="Open demo notifications"]');
  await open('Demo notifications');
  await button('Mark all as read', activeDialog);
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("dialog[open] [role=status]").textContent.trim()'), '0 unread'));
  await key('Escape', 27);
  await closed();

  await theme('dark');
  await contrast('.sidebar .side-links .current');
  await contrast('.demo-notice .status-badge');
  const darkSurface = await evaluate('getComputedStyle(document.querySelector(".workspace-header")).backgroundColor');
  await theme('light');
  const lightSurface = await evaluate('getComputedStyle(document.querySelector(".workspace-header")).backgroundColor');
  assert.notEqual(darkSurface, lightSurface);
  await theme('system');
  await media('dark', 'reduce');
  await waitFor(async () => assert.equal(await evaluate('getComputedStyle(document.querySelector(".workspace-header")).backgroundColor'), darkSurface));
  await media('light', 'reduce');

  await goto('/admin?section=staff', 'STAFF');
  await set(search, 'sample.staff@example.invalid');
  await checkRow('Sample Staff Updated');
  for (const width of [1440, 1024, 768, 390, 320]) {
    await viewport(width, 940);
    await fits(width);
    await checkRow('Sample Staff Updated');
  }
  assert.equal(await evaluate('getComputedStyle(document.querySelector("main tbody")).display'), 'grid');
  await viewport(390, 900);
  await capture('mobile');
  const drawer = 'button[aria-label="Open admin navigation"]';
  await evaluate('document.querySelector(' + JSON.stringify(drawer) + ').focus()');
  await key('Enter', 13);
  await open('Admin navigation');
  assert.equal(await evaluate('getComputedStyle(document.querySelector("dialog[open]")).transitionDuration'), '0s');
  await key('Escape', 27);
  await closed();
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Open admin navigation');
  await click(drawer);
  await open('Admin navigation');
  await section('sports', '.mobile-links');
  await closed();
  await fits(390);
  for (const name of ['members', 'coaches', 'facilities', 'staff', '']) {
    await click(drawer);
    await open('Admin navigation');
    await section(name, '.mobile-links');
    await closed();
    await fits(390);
  }
  await viewport(320, 900);
  await fits(320);
  await countMetric('Registered members', 11);

  await goto('/member', 'ADMIN PORTAL');
  await ready('/admin', 'Welcome, Riya Kulkarni.');
  await goto('/super-admin', 'PAGE NOT FOUND');
  await goto('/admin', 'ADMIN PORTAL');
  assert.deepEqual(apiRequests.slice(preDemo), [], 'The Admin Demo must stay offline');
  assert.deepEqual(errors, [], 'Admin console errors');
  await button('Exit Demo');
  await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/'));
  assert.equal(await evaluate('sessionStorage.getItem("sportclubx-admin-demo")'), null);
  await goto('/admin?section=staff', 'SIGN IN');
  assert.match(await evaluate('location.search'), /returnTo=%2Fadmin%3Fsection%3Dstaff/);
  await click('.demo-entry:not(.admin-demo-entry)');
  await ready('/member', 'Welcome, Aarav Sharma.');
  await goto('/admin', 'MEMBER PORTAL');
  await ready('/member', 'Welcome, Aarav Sharma.');
  assert.deepEqual(errors, [], 'Admin and Member route transition console errors');
  console.log('Admin Demo Chrome passed · five directories with add/edit, validation and relationship checks · five widths · Light/Dark/System · keyboard and refresh · zero API requests while Admin Demo active.');
};
