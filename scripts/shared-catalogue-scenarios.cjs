module.exports = async ({ assert, evaluate, viewport, media, goto, waitFor, apiRequests, errors }) => {
  const lookup = selector => 'document.querySelector(' + JSON.stringify(selector) + ')';
  const click = selector => evaluate(lookup(selector) + '.click()');
  const button = (label, scope = 'main') => evaluate(
    '[...document.querySelectorAll(' + JSON.stringify(scope + ' button') + ')].find(item=>item.textContent.trim()===' +
    JSON.stringify(label) + ').click()');
  const set = (selector, value, event = 'input') => evaluate(lookup(selector) + '.value=' + JSON.stringify(value) + ';' +
    lookup(selector) + '.dispatchEvent(new Event(' + JSON.stringify(event) + ',{bubbles:true}))');
  const count = value => waitFor(async () => assert.equal(await evaluate('document.querySelectorAll("scx-coach-card").length'), value));
  const dialog = 'dialog[open]';
  const published = dialog + ' input[formcontrolname=published]';
  const body = () => evaluate('document.querySelector("main").innerText');
  const close = () => waitFor(async () => assert.equal(await evaluate('!!document.querySelector("dialog[open]")'), false));

  await viewport(1440, 900);
  await goto('/auth/sign-in', 'SIGN IN');
  await click('.admin-demo-entry');
  await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/admin'));
  const admin = '/admin?section=coaches';
  await goto(admin, 'COACHES');
  await button('Add coach');
  await set('#admin-record-name', 'Demo Shared Coach');
  await set('#admin-record-email', 'private.coach@example.invalid');
  await set('#admin-coach-specialization', 'Rally practice');
  await click(dialog + ' fieldset input[type=checkbox]');
  await click(published);
  await button('Save demo record', dialog);
  await close();

  for (const width of [320, 768, 1440]) {
    await viewport(width, 900);
    await media(width === 768 ? 'dark' : 'light', 'reduce');
    await goto('/coaches', 'COACHES');
    await count(3);
    assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1'), true);
    assert.match(await body(), /Rally practice/);
    assert.doesNotMatch(await body(), /private\.coach|Neel Joshi/);
  }
  await goto('/coaches/coa-001', 'DEMO SHARED COACH');
  await goto('/coaches', 'COACHES');
  await set('main input[type=search]', 'Rally practice');
  await count(1);
  await set('main input[type=search]', '');
  await set('main .directory-controls label:last-of-type select', '-name', 'change');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("scx-coach-card h3").textContent.trim()'), 'Meera Rao'));
  await goto(admin, 'COACHES');
  await click('button[aria-label="View details Demo Shared Coach"]');
  await button('Edit coach', dialog);
  await set('#admin-record-name', 'Renamed Shared Coach');
  await click(published);
  await button('Save demo record', dialog);
  await close();
  await goto('/coaches/coa-001', 'COACH PROFILE NOT FOUND');
  await goto('/coaches', 'COACHES');
  await count(2);
  await goto(admin, 'COACHES');
  await click('button[aria-label="View details Renamed Shared Coach"]');
  await button('Edit coach', dialog);
  await click(published);
  await button('Save demo record', dialog);
  await close();
  await goto('/coaches/coa-001', 'RENAMED SHARED COACH');
  await goto(admin, 'COACHES');
  await click('button[aria-label="View details Renamed Shared Coach"]');
  await button('Delete coach', dialog);
  await button('Confirm', dialog);
  await close();
  await goto('/coaches/coa-001', 'COACH PROFILE NOT FOUND');
  assert.deepEqual(apiRequests, []);
  assert.deepEqual(errors, []);
  console.log('Chrome verified Admin to public coach synchronization, refresh, filtering and privacy at 320, 768 and 1440px in Light and Dark with zero business API requests.');
};
