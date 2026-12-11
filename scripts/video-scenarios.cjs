module.exports = async function verifyVideo(context) {
  const { assert, evaluate, send, viewport, screenshot, goto, media, delay, waitFor,
    errors, mediaRequests, brokenMedia } = context;
  const hero = '.hero';
  const auth = '.visual';
  const dialog = 'dialog[open] scx-video-background';
  const homeHeading = 'BEYOND THE GAME.';
  const movie = surface => JSON.stringify(surface + ' video');
  const button = surface => JSON.stringify(surface + ' .video-control');
  const getVideo = (surface, expression) => evaluate(
    '(() => { const video = document.querySelector(' + movie(surface) + '); return ' + expression + '; })()',
  );
  const press = surface => evaluate('document.querySelector(' + button(surface) + ').click()');
  const assertPlaying = (surface, filename) => waitFor(async () => {
    const state = await getVideo(surface, 'video && ({src: video.currentSrc, paused: video.paused, time: video.currentTime, ready: video.readyState, muted: video.muted, loop: video.loop, inline: video.playsInline})');
    assert.ok(state && state.src.endsWith(filename) && !state.paused && state.time > 0 && state.ready >= 2
      && state.muted && state.loop && state.inline, JSON.stringify(state));
  });

  await send('Network.setCacheDisabled', { cacheDisabled: true });
  await viewport(1440, 950);
  await media('light');
  const start = mediaRequests.length;
  await goto('/', homeHeading);
  await assertPlaying(hero, '/club-montage.webm');
  assert.deepEqual([...new Set(mediaRequests.slice(start))], ['/videos/club-montage.webm']);
  const nativeSize = await getVideo(hero, '[video.videoWidth, video.videoHeight]');
  assert.deepEqual(nativeSize, [1280, 720]);
  await waitFor(async () => assert.ok(await getVideo(hero, 'video.currentTime > 1.45')));
  await screenshot('hero-playing');

  await evaluate('document.querySelector(' + button(hero) + ').focus()');
  const enter = { key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 };
  await send('Input.dispatchKeyEvent', { ...enter, type: 'keyDown', text: '\r' });
  await send('Input.dispatchKeyEvent', { ...enter, type: 'keyUp' });
  await waitFor(async () => assert.equal(await getVideo(hero, 'video.paused'), true));
  const time = await getVideo(hero, 'video.currentTime');
  await delay(220);
  assert.equal(await getVideo(hero, 'video.currentTime'), time);
  await press(hero);
  await assertPlaying(hero, '/club-montage.webm');
  await getVideo(hero, '(video.currentTime = video.duration - 0.2)');
  await waitFor(async () => assert.ok(await getVideo(hero, '!video.paused && video.currentTime < 1.2')));

  await evaluate('document.querySelector("#purpose").scrollIntoView()');
  await waitFor(async () => assert.equal(await getVideo(hero, 'video.paused'), true));
  for (const sport of ['Football', 'Basketball', 'Tennis']) {
    const beforeDialog = mediaRequests.length;
    const open = JSON.stringify('button[aria-label="Explore ' + sport + '"]');
    await evaluate('document.querySelector(' + open + ').click()');
    await waitFor(async () => assert.equal(await getVideo(dialog, 'video?.hasAttribute("src")'), false));
    assert.equal(mediaRequests.length, beforeDialog);
    await press(dialog);
    await assertPlaying(dialog, '/' + sport.toLowerCase() + '-practice.webm');
    await getVideo(dialog, '(window.removedVideo = video, true)');
    await evaluate('document.querySelector(\'dialog[open] button[aria-label="Close dialog"]\').click()');
    await waitFor(async () => assert.equal(await evaluate('window.removedVideo.paused && !window.removedVideo.hasAttribute("src")'), true));
  }

  await viewport(390, 844, true);
  const beforeMobile = mediaRequests.length;
  await goto('/', homeHeading);
  await assertPlaying(hero, '/club-montage-mobile.webm');
  assert.deepEqual([...new Set(mediaRequests.slice(beforeMobile))], ['/videos/club-montage-mobile.webm']);
  assert.deepEqual(await getVideo(hero, '[video.videoWidth, video.videoHeight]'), [480, 640]);
  await waitFor(async () => assert.ok(await getVideo(hero, 'video.currentTime > 1.3')));
  await screenshot('mobile-playing');

  const touch = await evaluate('(() => { const bounds = document.querySelector(' + button(hero) + ').getBoundingClientRect(); return { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 }; })()');
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [touch] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor(async () => assert.equal(await getVideo(hero, 'video.paused'), true));

  const beforeAuthMobile = mediaRequests.length;
  await goto('/auth/sign-in', 'SIGN IN');
  assert.equal(await getVideo(auth, 'video'), null);
  assert.ok((await evaluate('document.querySelector(".visual img").currentSrc')).endsWith('track-hero-mobile.webp'));
  assert.equal(mediaRequests.length, beforeAuthMobile);
  await screenshot('auth-mobile-poster');

  await viewport(844, 390, true);
  const beforeLandscape = mediaRequests.length;
  await goto('/?media-test=landscape', homeHeading);
  await assertPlaying(hero, '/club-montage-mobile.webm');
  assert.deepEqual([...new Set(mediaRequests.slice(beforeLandscape))], ['/videos/club-montage-mobile.webm']);
  const beforeAuthLandscape = mediaRequests.length;
  await goto('/auth/register', 'CREATE YOUR ACCOUNT');
  assert.equal(await getVideo(auth, 'video'), null);
  assert.equal(mediaRequests.length, beforeAuthLandscape);

  await viewport(1440, 950);
  for (const [route, title] of [
    ['/auth/sign-in', 'SIGN IN'],
    ['/auth/register', 'CREATE YOUR ACCOUNT'],
    ['/auth/forgot-password', 'RESET YOUR PASSWORD'],
  ]) {
    await goto(route, title);
    await assertPlaying(auth, '/club-montage.webm');
  }
  await goto('/auth/sign-in', 'SIGN IN');
  await assertPlaying(auth, '/club-montage.webm');
  await waitFor(async () => assert.ok(await getVideo(auth, 'video.currentTime > 1.45')));
  await screenshot('auth-playing');

  await media('light', 'reduce');
  const beforeReduced = mediaRequests.length;
  await goto('/', homeHeading);
  await waitFor(async () => assert.equal(await getVideo(hero, 'video?.hasAttribute("src")'), false));
  assert.equal(mediaRequests.length, beforeReduced);
  const height = await evaluate('document.querySelector(".hero").getBoundingClientRect().height');
  await press(hero);
  await assertPlaying(hero, '/club-montage.webm');
  assert.equal(await evaluate('document.querySelector(".hero").getBoundingClientRect().height'), height);
  await media('light');

  const rejection = await send('Page.addScriptToEvaluateOnNewDocument', {
    source: `(() => {
      const originalPlay = HTMLMediaElement.prototype.play;
      window.phase04PlayAttempts = [];
      HTMLMediaElement.prototype.play = function () {
        window.phase04PlayAttempts.push(this.getAttribute('src'));
        if (window.phase04PlayAttempts.length === 1) {
          return Promise.reject(new DOMException('Test autoplay policy', 'NotAllowedError'));
        }
        return originalPlay.call(this);
      };
    })()`,
  });
  await goto('/?media-test=autoplay', homeHeading);
  await waitFor(async () => {
    const status = await evaluate(`({
      attempts: window.phase04PlayAttempts,
      status: document.querySelector('.hero [role=status]')?.textContent,
      paused: document.querySelector('.hero video')?.paused
    })`);
    assert.ok(status.attempts?.length === 1 && status.status?.includes('did not start automatically'), JSON.stringify(status));
  });
  await send('Page.removeScriptToEvaluateOnNewDocument', { identifier: rejection.identifier });
  assert.equal(await getVideo(hero, 'video.paused'), true);
  await press(hero);
  await assertPlaying(hero, '/club-montage.webm');

  brokenMedia.add('/videos/club-montage.webm');
  await goto('/?media-test=alternate', homeHeading);
  await assertPlaying(hero, '/club-montage.mp4');
  brokenMedia.add('/videos/club-montage.mp4');
  await goto('/?media-test=poster', homeHeading);
  await waitFor(async () => assert.match(await evaluate('document.querySelector(".hero [role=status]").textContent'), /Showing poster/));
  assert.equal(await getVideo(hero, 'video.hasAttribute("src")'), false);
  assert.equal(await evaluate('document.querySelector(".hero img").naturalWidth > 0'), true);
  brokenMedia.clear();

  assert.deepEqual(errors, []);
  console.log('Chrome verified real WebM playback, loop, keyboard and touch pause controls, offscreen pause, all three lazy sport details, mobile-only media, auth media and poster, reduced motion, blocked autoplay recovery, MP4 failover and poster fallback.');
};
