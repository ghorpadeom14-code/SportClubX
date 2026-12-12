module.exports = async ({assert, evaluate, send, viewport, goto, media, waitFor, errors, apiRequests}) => {
  const routes = [
    ['/sports', 'SPORTS'], ['/sports/tennis', 'TENNIS'],
    ['/facilities', 'FACILITIES'], ['/facilities/club-courts', 'CLUB COURTS'],
    ['/coaches', 'COACHES'], ['/coaches/club-coaching', 'CLUB COACHING PROFILE PREVIEW'],
  ];
  await media('light', 'reduce');
  for (const [width, height] of [[320, 800], [768, 950], [1440, 950]]) {
    await viewport(width, height);
    for (const [path, heading] of routes) {
      await goto(path, heading);
      const size = await evaluate('({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth})');
      assert.ok(size.scroll <= size.client + 1, JSON.stringify({path,width,...size}));
    }
  }

  const pressEnter = async () => {
    const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
    await send('Input.dispatchKeyEvent', { ...enter, type: 'keyDown', text: '\r' });
    await send('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' });
  };
  await goto('/', 'BEYOND THE GAME.');
  await evaluate('document.querySelector(".desktop-nav a[href=\\"/sports\\"]").focus()');
  await pressEnter();
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("main h1")?.textContent.trim()'), 'Sports'));
  await evaluate('document.querySelector("main input[type=search]").value = "tennis"; document.querySelector("main input[type=search]").dispatchEvent(new Event("input"))');
  await waitFor(async () => assert.equal(await evaluate('document.querySelectorAll("main scx-sport-card").length'), 1));
  await evaluate('document.querySelector("main scx-sport-card a").focus()');
  await pressEnter();
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("main h1")?.textContent.trim()'), 'Tennis'));

  await evaluate('document.querySelector("main a[href$=\\"#programs\\"]").click()');
  await waitFor(async () => assert.equal(await evaluate('location.hash'), '#programs'));
  assert.match(await evaluate('document.querySelector("#programs").textContent'), /Tennis practice format/);

  await media('light', 'no-preference');
  await goto('/sports/tennis', 'TENNIS');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector(".detail-media video")?.hasAttribute("src")'), false));
  await evaluate('document.querySelector(".detail-media .video-control").click()');
  await waitFor(async () => {
    assert.equal(await evaluate('document.querySelector(".detail-media video").currentSrc.endsWith("/tennis-practice.webm")'), true);
    assert.ok(await evaluate('document.querySelector(".detail-media video").currentTime > 0'));
  });

  await goto('/', 'BEYOND THE GAME.');
  await waitFor(async () => assert.ok(await evaluate('document.querySelector(".hero video")?.currentTime > 0')));
  await evaluate(`document.querySelector('#sports button[aria-label="Explore Tennis"]').click()`);
  await waitFor(async () => assert.ok(await evaluate('!!document.querySelector("dialog[open] .sport-dialog-media")')));

  await media('light', 'reduce');
  await viewport(390, 844);
  await goto('/', 'BEYOND THE GAME.');
  await evaluate('document.querySelector(".mobile-menu").click()');
  await waitFor(async () => assert.equal(await evaluate('!!document.querySelector("dialog[open] nav")'), true));
  await evaluate('document.querySelector("dialog[open] a[href=\\"/coaches\\"]").click()');
  await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/coaches'));
  await waitFor(async () => assert.equal(await evaluate('!!document.querySelector("dialog[open]")'), false));

  await evaluate('document.querySelector("scx-theme-control > button").click()');
  await waitFor(async () => assert.ok(await evaluate('!!document.querySelector("scx-theme-control [popover]:popover-open")')));
  await evaluate('document.querySelector("scx-theme-control [popover] button[value=dark]").click()');
  await waitFor(async () => assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark'));
  await goto('/facilities/club-courts', 'CLUB COURTS');
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');

  assert.deepEqual(apiRequests, []);
  assert.deepEqual(errors, []);
  console.log('Chrome verified all six directory routes at mobile, tablet and desktop widths, keyboard and mobile navigation, filtering, homepage video and dialogs, deferred sport playback and persisted theme without preview HTTP requests or console errors.');
};
