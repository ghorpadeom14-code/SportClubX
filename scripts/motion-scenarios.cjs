const { writeFile } = require('node:fs/promises');

module.exports = async function verifyMotion(context, { local = false, liveOnly = false } = {}) {
  const { assert, evaluate, send, viewport, goto, media, waitFor, errors, apiRequests, failedResources, useLiveCatalogueFixtures } = context;
  const buttons = 'scx-accordion-gallery h3 button';
  const activePanel = 'scx-accordion-gallery .details:not([inert])';
  const sportCard = 'scx-sport-card article';
  const count = () => evaluate('document.querySelectorAll("scx-sport-card").length');
  const names = () => evaluate('[...document.querySelectorAll("scx-sport-card h3")].map(h => h.textContent.trim())');
  const checkOverflow = async label => {
    assert.equal(await evaluate('document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1'), true, label);
  };
  const fromPage = (selector, expression) =>
    evaluate('(() => { const element = document.querySelector(' + JSON.stringify(selector) + '); return ' + expression + '; })()');
  const click = selector => fromPage(selector, 'element.click()');
  const set = (selector, value, type) => fromPage(selector,
    '(element.value = ' + JSON.stringify(value) + ', element.dispatchEvent(new Event(' + JSON.stringify(type) + ', {bubbles:true})))');
  const key = async (name, code) => {
    const event = { key: name, code: name, windowsVirtualKeyCode: code };
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyDown', ...(name === 'Enter' ? { text: '\r' } : {}) });
    await send('Input.dispatchKeyEvent', { ...event, type: 'keyUp' });
  };

  const capture = async name => {
    if (!local) return;
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    await writeFile('.cache/phase07c-repair-' + name + '.png', Buffer.from(data, 'base64'));
  };

  const record = async action => {
    if (!local) return action();
    const clip = await fromPage('scx-accordion-gallery .gallery',
      '({ x: element.getBoundingClientRect().left + scrollX, y: element.getBoundingClientRect().top + scrollY, ' +
      'width: element.offsetWidth, height: element.offsetHeight, scale: .65 })');
    const frames = [];
    const sample = async () => {
      const { data } = await send('Page.captureScreenshot', { format: 'jpeg', quality: 75, clip });
      frames.push(data);
    };
    await sample();
    await action();
    const end = Date.now() + 730;
    while (Date.now() < end) await sample();
    try {
      assert.ok(frames.length >= 3);
      const webm = await evaluate(`(async () => {
        const images = await Promise.all(${JSON.stringify(frames)}.map(data => new Promise((resolve, reject) => {
          const image = new Image();
          image.onload = () => resolve(image);
          image.onerror = reject;
          image.src = 'data:image/jpeg;base64,' + data;
        })));
        const canvas = document.createElement('canvas');
        canvas.width = images[0].width;
        canvas.height = images[0].height;
        const context = canvas.getContext('2d');
        const stream = canvas.captureStream(24);
        const recorder = new MediaRecorder(stream, { mimeType: 'video/webm' });
        const chunks = [];
        const finished = new Promise((resolve, reject) => {
          recorder.ondataavailable = event => chunks.push(event.data);
          recorder.onerror = reject;
          recorder.onstop = () => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result.split(',')[1]);
            reader.onerror = reject;
            reader.readAsDataURL(new Blob(chunks, { type: 'video/webm' }));
          };
        });
        recorder.start();
        for (const [index, image] of images.entries()) {
          context.drawImage(image, 0, 0);
          await new Promise(resolve => setTimeout(resolve, index === 0 || index === images.length - 1 ? 350 : 70));
        }
        recorder.stop();
        return finished;
      })()`);
      await writeFile('.cache/phase07c-repair-gallery-transition.webm', Buffer.from(webm, 'base64'));
      console.log('Recorded ' + frames.length + ' browser frames from the gallery transition.');
    } catch (error) {
      console.log('Browser recording unavailable: ' + error.message);
    }
  };

  const checkLive = async () => {
    useLiveCatalogueFixtures();
    await goto('/sports', 'SPORTS');
    await waitFor(async () => assert.deepEqual(await names(), ['API fixture tennis']));
    assert.equal(await fromPage(activePanel + ' a', 'element.textContent.trim()'), 'Explore Sport');
    assert.equal(apiRequests.length, 1, 'The gallery must reuse the initial sports response.');
    await click('.catalogue-actions nav button:last-child');
    await waitFor(async () => assert.deepEqual(await names(), ['API fixture climbing']));
    assert.match(await fromPage(buttons, 'element.textContent'), /API fixture tennis/);
    assert.equal(apiRequests.length, 2);
    assert.equal(new URL(apiRequests.at(-1), 'http://localhost').searchParams.get('cursor'), 'browser+cursor');
    await click('.sport-filters button:nth-child(2)');
    await waitFor(async () => assert.deepEqual(await names(), ['API fixture tennis']));
    assert.equal(new URL(apiRequests.at(-1), 'http://localhost').searchParams.get('category'), 'Court');
    assert.equal(new URL(apiRequests.at(-1), 'http://localhost').searchParams.has('cursor'), false);
    assert.deepEqual(errors, []);
    console.log('Chrome verified live catalogue pagination, category filtering and one initial sports request.');
  };

  if (liveOnly) return checkLive();

  await viewport(1440, 900);
  await media('light', 'no-preference');
  await goto('/', 'BEYOND THE GAME.');
  const header = '.header-pills';
  const underlay = header + ' .pill-underlay';
  const activeLink = header + ' a[aria-current="page"]';
  const activeHeader = () => fromPage(activeLink, 'element.getAttribute("href")');
  const pillLeft = () => fromPage(underlay, 'element.getBoundingClientRect().left');
  await waitFor(async () => assert.equal(await activeHeader(), '/'));
  await checkOverflow('Desktop Home');
  assert.equal(await fromPage('.hero a.button--primary', 'element.getAttribute("href")'), '/sports');
  await capture('pill-home');
  for (const route of ['/sports', '/facilities', '/coaches', '/memberships', '/events']) {
    const oldLeft = await pillLeft();
    await click(route === '/sports' ? '.hero a.button--primary' : header + ' a[href="' + route + '"]');
    await waitFor(async () => {
      assert.equal(await activeHeader(), route);
      assert.ok(await fromPage(underlay, 'element.getAnimations().some(animation => animation.transitionProperty === "transform")'));
    });
    await waitFor(async () => {
      assert.ok(Math.abs(await pillLeft() - oldLeft) > 16);
      assert.ok(Math.abs(await pillLeft() - await fromPage(activeLink, 'element.getBoundingClientRect().left')) < 1);
    });
    assert.equal(await fromPage(activeLink, 'getComputedStyle(element).backgroundColor'), 'rgba(0, 0, 0, 0)');
    if (route === '/sports') await capture('pill-sports');
  }
  await goto('/events', 'EVENTS');
  await waitFor(async () => assert.equal(await activeHeader(), '/events'));
  await click(header + ' a[href="/sports"]');
  await waitFor(async () => {
    assert.equal(await activeHeader(), '/sports');
    assert.equal(await fromPage('scx-accordion-gallery h2', 'element.textContent.trim()'), 'Featured Sports Explorer');
  });
  assert.equal(await fromPage(activePanel + ' a', 'element.getAttribute("href")'), '/sports/tennis');
  const galleryTop = Math.round(await fromPage('scx-accordion-gallery', 'element.getBoundingClientRect().top'));
  assert.ok(galleryTop < 400, 'Gallery starts at ' + galleryTop + 'px on desktop');
  await waitFor(async () => assert.equal(await fromPage('scx-accordion-gallery img', 'element.complete && element.naturalWidth > 0'), true));
  await capture('explorer-tennis-desktop');
  const width = index => fromPage('.sport-panel:nth-child(' + index + ')', 'element.getBoundingClientRect().width');
  const initialWidths = [await width(1), await width(2)];
  await fromPage(buttons, 'element.focus()');
  await record(() => key('ArrowRight', 39));
  assert.equal(await evaluate('document.activeElement.textContent.trim()'), 'Basketball');
  assert.equal(await evaluate('getComputedStyle(document.activeElement).outlineStyle'), 'solid');
  await key('Enter', 13);
  await waitFor(async () => assert.equal(await fromPage(activePanel + ' a', 'element.getAttribute("href")'), '/sports/basketball'));
  await waitFor(async () => {
    const ratio = await evaluate('document.querySelector(".sport-panel.active").offsetWidth / document.querySelector(".sport-panel:not(.active)").offsetWidth');
    assert.ok(ratio > 2.48 && ratio < 2.62);
    assert.equal(await fromPage('.sport-panel.active .selected-marker', 'element.textContent.trim()'), 'Selected sport');
  });
  assert.ok(await width(1) < initialWidths[0]);
  assert.ok(await width(2) > initialWidths[1]);
  await capture('explorer-basketball-desktop');
  const firstPanel = await fromPage('.sport-panel:first-child', 'element.getBoundingClientRect().toJSON()');
  const point = { x: firstPanel.x + 35, y: firstPanel.y + 45 };
  await send('Input.dispatchMouseEvent', { type: 'mousePressed', ...point, button: 'left', clickCount: 1 });
  await send('Input.dispatchMouseEvent', { type: 'mouseReleased', ...point, button: 'left', clickCount: 1 });
  await waitFor(async () => assert.equal(await fromPage(activePanel + ' a', 'element.getAttribute("href")'), '/sports/tennis'));
  await click('#featured-trigger-1');

  const position = await fromPage(sportCard, '(element.scrollIntoView({block:"center"}), element.getBoundingClientRect().toJSON())');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 8, y: 90 });
  await waitFor(async () => assert.equal(await fromPage('#directory-results .three-grid', 'getComputedStyle(element).opacity'), '1'));
  await capture('spotlight-idle');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x + 30, y: position.y + 275 });
  await waitFor(async () => assert.equal(await fromPage(sportCard, 'element.classList.contains("spotlight-active")'), true));
  const firstX = await fromPage(sportCard, 'parseFloat(element.style.getPropertyValue("--spot-x"))');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: position.x + 105, y: position.y + 275 });
  await waitFor(async () => {
    const tracked = await fromPage(sportCard, 'parseFloat(element.style.getPropertyValue("--spot-x"))');
    assert.ok(tracked > firstX && tracked < 104);
  });
  await waitFor(async () => {
    const settled = await fromPage(sportCard, 'parseFloat(element.style.getPropertyValue("--spot-x"))');
    const target = await fromPage(sportCard, (position.x + 105) + ' - element.getBoundingClientRect().left - element.clientLeft');
    assert.ok(Math.abs(settled - target) < 1.5, 'Spotlight settled at ' + settled + 'px, pointer is at ' + target + 'px');
  });
  await waitFor(async () => assert.match(await fromPage(sportCard + ' img', 'getComputedStyle(element).transform'), /1\.035/));
  await waitFor(async () => assert.equal(await fromPage(sportCard, 'getComputedStyle(element,"::after").opacity'), '1'));
  assert.ok(parseFloat(await fromPage(sportCard, 'getComputedStyle(element,"::before").opacity')) > .8);
  assert.match(await fromPage(sportCard, 'getComputedStyle(element,"::after").backgroundImage'), /radial-gradient.*radial-gradient/);
  await capture('spotlight-light');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 8, y: 90 });
  await waitFor(async () => assert.equal(await fromPage(sportCard, 'getComputedStyle(element,"::after").opacity'), '0'));

  const dot = '.sport-filters .category-dot';
  const destination = '.sport-filters button:nth-child(2)';
  const firstDot = await fromPage(dot, 'element.getBoundingClientRect().left');
  const pill = await fromPage(destination, '(element.scrollIntoView({block:"center"}), element.getBoundingClientRect().toJSON())');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: pill.x + pill.width / 2, y: pill.y + pill.height / 2 });
  await waitFor(async () => assert.match(await fromPage(destination, 'getComputedStyle(element,"::before").clipPath'), /^inset\(0px/));
  await fromPage(destination, 'element.focus()');
  await key('Enter', 13);
  await waitFor(async () => assert.equal(await fromPage(dot,
    'element.getAnimations().some(animation => animation.transitionProperty === "transform")'), true));
  await waitFor(async () => assert.ok(await fromPage(dot, 'element.getBoundingClientRect().left') > firstDot + 28));
  await waitFor(async () => assert.deepEqual(await names(), ['Basketball', 'Tennis']));
  assert.equal(await fromPage('.sport-filters button:nth-child(2)', 'element.getAttribute("aria-pressed")'), 'true');
  await set('main select', '-name', 'change');
  await waitFor(async () => assert.deepEqual(await names(), ['Tennis', 'Basketball']));
  await set('input[type=search]', 'basketball', 'input');
  await waitFor(async () => assert.equal(await count(), 1));
  await set('input[type=search]', 'swimming', 'input');
  await waitFor(async () => assert.match(await evaluate('document.querySelector("#directory-results").textContent'), /No sports found/));
  await click('button[empty-action]');
  await waitFor(async () => assert.equal(await count(), 3));
  assert.equal(await fromPage(activePanel + ' a', 'element.getAttribute("href")'), '/sports/basketball');
  await click(activePanel + ' a');
  await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/sports/basketball'));
  assert.equal(await activeHeader(), '/sports');

  await goto('/', 'BEYOND THE GAME.');
  const reveal = '#membership [data-fade-content]';
  await fromPage(reveal, 'element.scrollIntoView({block:"start"})');
  await waitFor(async () => {
    assert.equal(await fromPage(reveal, 'element.hasAttribute("data-fade-playing")'), true);
    const opacity = Number(await fromPage(reveal, 'getComputedStyle(element).opacity'));
    assert.ok(opacity >= .6 && opacity < .98, 'Reveal should be visible during entry at opacity ' + opacity);
    assert.notEqual(await fromPage(reveal, 'getComputedStyle(element).transform'), 'none');
  });
  await capture('fade-entry');
  await waitFor(async () => {
    assert.equal(await fromPage(reveal, 'element.hasAttribute("data-fade-playing")'), false);
    assert.equal(await fromPage(reveal, 'getComputedStyle(element).opacity'), '1');
  });
  await capture('fade-settled');
  await fromPage('#sports button[aria-label="Explore Tennis"]', 'element.focus()');
  await key('Enter', 13);
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("dialog[open]")?.getAttribute("aria-label")'), 'Tennis'));
  await key('Escape', 27);
  await waitFor(async () => assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'Explore Tennis'));

  await media('dark', 'no-preference');
  await goto('/sports', 'SPORTS');
  const darkCard = await fromPage(sportCard, '(element.scrollIntoView({block:"center"}), element.getBoundingClientRect().toJSON())');
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: darkCard.x + 100, y: darkCard.y + 275 });
  await waitFor(async () => assert.equal(await fromPage(sportCard, 'getComputedStyle(element,"::after").opacity'), '1'));
  await capture('spotlight-dark');
  await media('dark', 'reduce');
  await viewport(390, 844);
  await goto('/sports', 'SPORTS');
  await checkOverflow('Mobile Sports');
  await click('.mobile-menu');
  await waitFor(async () => assert.equal(await fromPage('dialog[open] a[aria-current="page"]', 'element.getAttribute("href")'), '/sports'));
  await key('Escape', 27);
  await waitFor(async () => assert.equal(await evaluate('Boolean(document.querySelector("dialog[open]"))'), false));
  assert.equal(await fromPage('scx-accordion-gallery .gallery', 'getComputedStyle(element).flexDirection'), 'column');
  assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'), 'dark');
  await waitFor(async () => assert.equal(await fromPage('scx-accordion-gallery img', 'element.complete && element.naturalWidth > 0'), true));
  const third = await fromPage(buttons + '[id="featured-trigger-2"]',
    '(element.scrollIntoView({block:"center"}), element.getBoundingClientRect().toJSON())');
  await send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: third.x + 25, y: third.y + 20 }] });
  await send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await waitFor(async () => assert.equal(await fromPage(activePanel + ' a', 'element.getAttribute("href")'), '/sports/football'));
  await fromPage('scx-accordion-gallery', 'element.scrollIntoView({block:"start"})');
  await capture('explorer-football-mobile');
  await fromPage(sportCard, 'element.dispatchEvent(new PointerEvent("pointermove", { pointerType: "touch", bubbles: true }))');
  assert.equal(await fromPage(sportCard, 'element.classList.contains("spotlight-active")'), false);
  assert.equal(await fromPage('scx-sport-card', 'getComputedStyle(element).animationName'), 'none');
  assert.equal(await fromPage('scx-accordion-gallery [data-fade-content]', 'element.hasAttribute("data-fade-playing")'), false);
  assert.equal(await fromPage('scx-accordion-gallery [data-fade-content]', 'getComputedStyle(element).opacity'), '1');
  await fromPage(sportCard + ' img', 'element.dispatchEvent(new Event("error"))');
  await waitFor(async () => assert.equal(await fromPage(sportCard + ' img', 'getComputedStyle(element).visibility'), 'hidden'));
  assert.equal(await fromPage(sportCard + ' a', 'getComputedStyle(element).visibility'), 'visible');

  for (const width of [320, 768, 1024]) {
    await viewport(width, 900);
    await checkOverflow('Sports at ' + width + 'px');
    assert.equal(await fromPage('scx-accordion-gallery .gallery', 'getComputedStyle(element).flexDirection'), width === 320 ? 'column' : 'row');
  }
  await viewport(390, 844);
  for (const [path, heading] of [['/facilities', 'FACILITIES'], ['/coaches', 'COACHES'], ['/memberships', 'MEMBERSHIPS'], ['/events', 'EVENTS']]) {
    await goto(path, heading);
    await checkOverflow(path);
  }
  await click('scx-event-card summary');
  assert.equal(await fromPage('scx-event-card details', 'element.open'), true);
  assert.deepEqual(apiRequests, [], 'Preview catalogue made a business API request.');
  if (local) console.log('Desktop and mobile sports interactions and public routes passed.');

  await viewport(1440, 900);
  await media('light', 'no-preference');
  for (const [path, heading, selector] of [
    ['/facilities', 'FACILITIES', 'scx-facility-card article'],
    ['/coaches', 'COACHES', 'scx-coach-card article'],
    ['/memberships', 'MEMBERSHIPS', 'scx-membership-card article'],
  ]) {
    await goto(path, heading);
    const box = await fromPage(selector, '(element.scrollIntoView({block:"center"}), element.getBoundingClientRect().toJSON())');
    await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: box.x + 35, y: box.y + 42 });
    await waitFor(async () => assert.equal(await fromPage(selector, 'getComputedStyle(element,"::after").opacity'), '1'));
    if (local) console.log('Verified spotlight on ' + path + '.');
  }

  if (local) {
    const authSession = '/api/v1/auth/session/';
    assert.deepEqual(failedResources.filter(({ path, status }) =>
      path !== authSession || (status !== 401 && status !== 502)), []);
    assert.deepEqual(errors, []);
    const unavailable = failedResources.filter(({ path, status }) => path === authSession && status === 502).length;
    if (unavailable) console.log(unavailable + ' session checks returned 502 because the local Django upstream was unavailable.');
    console.log('Chrome verified localhost:4200 at 320, 390, 768, 1024 and 1440px. Desktop gallery starts at ' + galleryTop + 'px.');
    console.log('Screenshots saved under .cache/phase07c-repair-*.png.');
    return;
  }

  console.log('Chrome verified public navigation, spotlight cards, accordion selection and Fade Content, including reduced motion and mobile navigation.');
  await checkLive();
};
