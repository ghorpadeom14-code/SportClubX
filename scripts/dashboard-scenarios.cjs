module.exports = async ({assert, evaluate, viewport, goto, waitFor, key}) => {
  const activateQuick = async (label) => {
    await evaluate(`Array.from(document.querySelectorAll(".quick-actions button")).find(button =>
      button.textContent.trim() === ${JSON.stringify(label)}).focus()`);
    await key('Enter');
    await waitFor(async () => assert.equal(await evaluate('document.activeElement.id'), 'main-content'));
  };
  const hasText = (selector, expected) => waitFor(async () => {
    const text = await evaluate('document.querySelector(' + JSON.stringify(selector) + ')?.textContent');
    assert.match(text ?? '', expected);
  });

  await viewport(390,844);
  await goto('/member','MEMBER PORTAL');
  await hasText('.dashboard-metrics', /Membership plan and status.*Next booking.*Outstanding balance/s);
  await hasText('#workspace-panel-activity', /Upcoming sessions.*Registered events/s);
  assert.equal(await evaluate('document.querySelector(".quick-actions a").getAttribute("href")'), '/#events');
  await activateQuick('View payment preview');
  await hasText('.workspace-detail', /Recent transactions.*Verified transactions/s);
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Payments');

  await viewport(768,900,false);
  await goto('/admin','ADMIN PORTAL');
  await hasText('.dashboard-metrics', /Active members.*Today’s bookings.*Facility utilization.*Pending payments.*Attendance summary/s);
  await hasText('scx-dashboard-chart dl', /Indoor.*2.*Outdoor.*1/s);
  await activateQuick('Preview schedule management');
  await hasText('.detail-feeds', /Upcoming events.*Example event formats.*Schedule pending/s);
  await evaluate('document.querySelector(".detail-feeds summary").focus()');
  await key('Enter');
  assert.equal(await evaluate('document.activeElement.parentElement.open'), true);

  await viewport(1440,950);
  await goto('/super-admin','PAGE NOT FOUND');
  console.log('Chrome verified Member and Admin dashboard previews, keyboard quick actions, and the deferred Super Admin route.');
};
