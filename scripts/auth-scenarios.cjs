module.exports = async function checkAuth(context, origin) {
  const { assert, evaluate, send, viewport, goto, waitFor, errors, failedResources, apiRequests } = context;
  const memberEmail = process.env.SPORTCLUBX_AUTH_TEST_MEMBER;
  const adminEmail = process.env.SPORTCLUBX_AUTH_TEST_ADMIN;
  const password = process.env.SPORTCLUBX_AUTH_TEST_PASSWORD;
  assert.ok(memberEmail && adminEmail && password, 'Isolated test credentials are required');

  async function submit(fields) {
    await evaluate(`(() => {
      for (const [field, value] of Object.entries(${JSON.stringify(fields)})) {
        const input = document.getElementById('auth-' + field);
        input.value = value;
        input.dispatchEvent(new Event('input', { bubbles: true }));
      }
      document.querySelector('button[type=submit]').click();
    })()`);
  }

  async function checkPath(path) {
    await waitFor(async () => assert.equal(await evaluate('location.pathname'), path));
  }

  async function signOut() {
    await evaluate(`document.querySelector('summary[aria-label="Account menu"]').click();
      [...document.querySelectorAll('button')].find(button => button.textContent.trim() === 'Sign out').click()`);
    await checkPath('/');
  }

  await viewport(390, 844);
  await goto('/member?section=classes', 'SIGN IN');
  assert.equal(await evaluate("new URL(location.href).searchParams.get('returnTo')"), '/member?section=classes');
  await evaluate("document.querySelector('a[href^=\"/auth/register\"]').click()");
  await checkPath('/auth/register');
  await submit({ name: 'Browser QA Member', email: memberEmail, password, confirmation: 'mismatch' });
  await waitFor(async () => assert.match(await evaluate('document.body.innerText'), /same password/));
  assert.equal(apiRequests.filter(path => path === '/api/v1/auth/register/').length, 0);
  await submit({ confirmation: password });
  await checkPath('/auth/sign-in');
  assert.match(await evaluate('document.body.innerText'), /If you already have an account/);

  await submit({ email: memberEmail, password: 'intentionally-invalid-password' });
  await waitFor(async () => assert.match(await evaluate('document.body.innerText'), /email address or password is incorrect/));
  await submit({ email: memberEmail, password });
  await checkPath('/member');
  assert.equal(await evaluate('location.search'), '?section=classes');
  const { cookies } = await send('Network.getCookies', { urls: [origin + '/api/v1/auth/refresh/'] });
  const refreshCookie = cookies.find(cookie => cookie.name === 'sportclubx_refresh');
  assert.ok(refreshCookie?.httpOnly);
  assert.equal(refreshCookie.path, '/api/v1/auth/');
  await send('Network.deleteCookies', { name: 'sessionid', url: origin });
  const refreshRequests = apiRequests.filter(path => path === '/api/v1/auth/refresh/').length;
  await goto('/member', 'MEMBER PORTAL');
  assert.ok(apiRequests.filter(path => path === '/api/v1/auth/refresh/').length > refreshRequests);
  await goto('/admin', 'MEMBER PORTAL');
  await checkPath('/member');
  await signOut();
  await goto('/member', 'SIGN IN');

  console.log('Member signup, login, refresh, role guard and logout passed.');
  await viewport(1440, 900);
  await goto('/admin', 'SIGN IN');
  await submit({ email: adminEmail, password });
  await checkPath('/admin');
  await goto('/admin', 'ADMIN PORTAL');
  await goto('/member', 'ADMIN PORTAL');
  await checkPath('/admin');
  await signOut();
  await goto('/admin', 'SIGN IN');
  await submit({ email: adminEmail, password });
  await checkPath('/admin');
  console.log('Admin login, refresh, role guard and logout passed.');
  await send('Network.deleteCookies', { name: 'sessionid', url: origin });
  await send('Network.deleteCookies', { name: 'sportclubx_refresh', url: origin + '/api/v1/auth/refresh/' });
  await goto('/admin', 'SIGN IN');

  const unexpected = failedResources.filter(({ path, status }) =>
    status !== 401 || !['/api/v1/auth/session/', '/api/v1/auth/login/', '/api/v1/auth/refresh/'].includes(path));
  assert.deepEqual(unexpected, []);
  assert.deepEqual(errors.filter(error => typeof error !== 'string' || !/^Failed to load resource:.*\b401\b/.test(error)), []);
  console.log('Chrome authentication walkthrough passed at 390px and 1440px.');
};
