module.exports = async ({assert,evaluate,send,viewport,screenshot,goto,media,delay,waitFor,errors,verifyPortalViews}) => {
  await media('light','reduce');
  await viewport(1440,950);
  await goto('/','BEYOND THE GAME.');
  await waitFor(async ()=>assert.equal(await evaluate('document.querySelector(".hero img")?.complete && document.querySelector(".hero img")?.naturalWidth > 0'),true));
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".hero h1")).color'),'rgb(245, 248, 246)');
  await media('light'); await delay(800); await screenshot('visual-desktop');
  await viewport(390,844);
  await goto('/','BEYOND THE GAME.');
  await delay(800); await screenshot('visual-mobile'); await media('light','reduce');
  await viewport(1440,950);
  await goto('/auth/sign-in','SIGN IN');
  await screenshot('visual-sign-in-desktop');
  await viewport(390,844);
  await goto('/auth/register','CREATE YOUR ACCOUNT');
  await screenshot('visual-signup-mobile');
  await viewport(1440,900);
  verifyPortalViews();
  for(const [route,heading,name] of [
    ['/member','MEMBER PORTAL','member'], ['/admin','ADMIN PORTAL','admin']
  ]){
    await goto(route,heading);
    await screenshot('visual-'+name+'-desktop');
  }
  const routes = [['/','BEYOND THE GAME.'],['/auth','SIGN IN'],['/auth/register','CREATE YOUR ACCOUNT'],['/auth/forgot-password','RESET YOUR PASSWORD'],['/member','MEMBER PORTAL'],['/admin','ADMIN PORTAL'],['/super-admin','PAGE NOT FOUND'],['/not-found','PAGE NOT FOUND']];
  const checkWidth = async (width,height,mobile=width<700)=>{
    await viewport(width,height,mobile);
    for(const [route,heading] of routes){
      await goto(route,heading);
      const size=await evaluate('({scroll:document.documentElement.scrollWidth,client:document.documentElement.clientWidth})');
      assert.ok(size.scroll<=size.client+1, JSON.stringify({width,height,route,...size}));
    }
    console.log('No horizontal overflow across 8 routes at ' + width + '×' + height);
  };
  for(const width of [320,375,430,768,1024,1440,1920]) await checkWidth(width,width<700?800:950);
  await checkWidth(844,390,true);
  await viewport(1440,950);
  await media('dark');
  await goto('/','BEYOND THE GAME.');
  await evaluate('localStorage.removeItem("sportclubx-theme")');
  await goto('/auth/sign-in','SIGN IN');
  assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'dark');
  const themeTrigger = 'document.querySelector("scx-theme-control > button")';
  const themeMenu = 'document.querySelector("scx-theme-control [popover]:popover-open")';
  const waitForMenu = (open) => waitFor(async () => {
    assert.equal(await evaluate('Boolean(' + themeMenu + ')'), open);
    assert.equal(await evaluate(themeTrigger + '.getAttribute("aria-expanded")'), String(open));
  });
  const changeTheme = async (value) => {
    await evaluate(themeTrigger + '.click()');
    await waitForMenu(true);
    await evaluate(themeMenu + '.querySelector(' + JSON.stringify('button[value="' + value + '"]') + ').click()');
    await waitForMenu(false);
    assert.equal(await evaluate('localStorage.getItem("sportclubx-theme")'), value);
  };
  await changeTheme('light');
  await waitFor(async()=>assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'light'));
  await goto('/member','MEMBER PORTAL');
  assert.equal(await evaluate('document.documentElement.dataset.theme'),'light');
  await changeTheme('dark');
  await waitFor(async()=>assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'dark'));
  await delay(350);
  await screenshot('visual-member-dark');
  await changeTheme('system');
  await media('light');
  await waitFor(async()=>assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'light'));

  const key = async (name, code = name) => {
    const windowsVirtualKeyCode = { Enter:13, Escape:27, ' ':32, End:35, Home:36, ArrowUp:38, ArrowRight:39, ArrowDown:40 }[name];
    const text = { Enter:'\r', ' ':' ' }[name];
    await send('Input.dispatchKeyEvent', {type:'keyDown', key:name, code, windowsVirtualKeyCode, text});
    await send('Input.dispatchKeyEvent', {type:'keyUp', key:name, code, windowsVirtualKeyCode});
  };
  await evaluate('document.querySelector("#workspace-tab-activity").focus()');
  await key('ArrowRight','ArrowRight');
  await waitFor(async()=>assert.equal(await evaluate('document.activeElement.id'), 'workspace-tab-updates'));
  await waitFor(async()=>assert.equal(await evaluate('document.getElementById("workspace-panel-updates").hidden'),false));
  await viewport(320,800);
  await media('light','reduce');
  await goto('/','BEYOND THE GAME.');
  const tap = async (x, y) => {
    await send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x,y}] });
    await send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
  };
  const triggerCenter = await evaluate(`(() => {
    const rect = ${themeTrigger}.getBoundingClientRect();
    return [rect.x + rect.width / 2, rect.y + rect.height / 2];
  })()`);
  await tap(...triggerCenter);
  await waitForMenu(true);
  assert.equal(await evaluate(`(() => {
    const anchor = ${themeTrigger}.getBoundingClientRect();
    const menu = ${themeMenu}.getBoundingClientRect();
    return menu.left >= 8 && menu.right <= innerWidth - 8 &&
      Math.abs(menu.top - anchor.bottom - 8) <= 1 && menu.bottom <= innerHeight - 8;
  })()`), true);
  assert.equal(await evaluate(themeMenu + '.querySelector("[aria-checked=true]").value'), 'system');
  const activeOption = () => evaluate('document.activeElement.value');
  assert.equal(await activeOption(), 'system');
  await key('ArrowDown');
  assert.equal(await activeOption(), 'light');
  await key('ArrowUp');
  assert.equal(await activeOption(), 'system');
  await key('Home');
  assert.equal(await activeOption(), 'light');
  await key('End');
  assert.equal(await activeOption(), 'system');
  await key('ArrowUp');
  await key(' ', 'Space');
  await waitForMenu(false);
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'dark');
  assert.equal(await evaluate('document.activeElement === ' + themeTrigger), true);
  await key('ArrowDown');
  await waitForMenu(true);
  assert.equal(await activeOption(), 'light');
  await key('Enter');
  await waitForMenu(false);
  assert.equal(await evaluate('document.documentElement.dataset.theme'), 'light');
  await key('ArrowUp');
  await waitForMenu(true);
  assert.equal(await activeOption(), 'system');
  await key('Escape');
  await waitForMenu(false);
  assert.equal(await evaluate('document.activeElement === ' + themeTrigger), true);
  await tap(...triggerCenter);
  await waitForMenu(true);
  await tap(10, 400);
  await waitForMenu(false);
  await changeTheme('system');
  console.log('Chrome verified the theme menu at 320px with touch, keyboard, focus return, and outside dismissal.');

  await viewport(375,812);
  await goto('/','BEYOND THE GAME.');
  await evaluate('document.querySelector("button[aria-label=\\"Open navigation\\"]").focus()');
  await key('Enter','Enter');
  await waitFor(async()=>assert.equal(await evaluate('!!document.querySelector("dialog[open]")'),true));
  await key('Escape','Escape');
  await waitFor(async()=>assert.equal(await evaluate('!!document.querySelector("dialog[open]")'),false));
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'),'Open navigation');
  await evaluate('document.querySelector("button[aria-label=\\"Open navigation\\"]").blur()');
  await evaluate('document.querySelector(".skip-link").focus()');
  await key('Enter','Enter');
  await waitFor(async()=>assert.equal(await evaluate('document.activeElement?.id'),'main-content'));

  await viewport(1440,950);
  await media('light');
  await goto('/','BEYOND THE GAME.');
  if(await evaluate("matchMedia('(hover: hover) and (pointer: fine)').matches")){
    await send('Input.dispatchMouseEvent',{type:'mouseMoved',x:800,y:280});
    await waitFor(async()=>assert.equal(await evaluate('document.querySelector(".hero").classList.contains("spotlight-active")'),true));
    console.log('Fine-pointer hero spotlight responds in Chrome.');
  }
  const transform=()=>evaluate('getComputedStyle(document.querySelector(".track")).transform');
  const initial=await transform();
  await delay(300);
  assert.notEqual(await transform(),initial);
  await evaluate('document.querySelector("button[aria-label=\\"Pause moving tagline\\"]").click()');
  await delay(120);
  const parked=await transform();
  await delay(250);
  assert.equal(await transform(),parked);
  await evaluate('document.querySelector("button[aria-label=\\"Resume moving tagline\\"]").click()');
  await delay(260);
  assert.notEqual(await transform(),parked);
  await media('light','reduce');
  assert.deepEqual(await evaluate('[getComputedStyle(document.querySelector(".static")).display,getComputedStyle(document.querySelector(".strip button")).display]'),['block','none']);
  await waitFor(async()=>assert.equal(await evaluate('document.querySelector(".hero").classList.contains("spotlight-active")'),false));

  await evaluate('(()=>{const select=document.querySelector("#sports select");select.value="Field sports";select.dispatchEvent(new Event("change",{bubbles:true}));})()');
  await waitFor(async()=>assert.equal(await evaluate('document.querySelectorAll("scx-sport-card").length'),1));
  await evaluate('document.querySelector("button[aria-label=\\"Explore Football\\"]").click()');
  await waitFor(async()=>assert.equal(await evaluate('document.querySelector("dialog[open]")?.getAttribute("aria-label")'),'Football'));
  await key('Escape','Escape');

  const sportNames = () => evaluate('Array.from(document.querySelectorAll("scx-sport-card h3"), heading => heading.textContent)');
  await evaluate('document.querySelector("#sports .reset-link").click()');
  await waitFor(async () => assert.equal((await sportNames()).length, 3));
  const setValue = (selector, value, type) => evaluate(`(() => {
    const node = document.querySelector(${JSON.stringify(selector)});
    node.value = ${JSON.stringify(value)};
    node.dispatchEvent(new Event(${JSON.stringify(type)}, { bubbles:true }));
  })()`);
  await setValue('#sports input[type=search]', 'foOt', 'input');
  await waitFor(async () => assert.deepEqual(await sportNames(), ['Football']));
  await setValue('#sports input[type=search]', 'no match', 'input');
  await waitFor(async () => assert.match(await evaluate('document.querySelector("#sports scx-preview-state h2")?.textContent'), /No matching sports/));
  await evaluate('document.querySelector("#sports .empty-reset").click()');
  await setValue('#sports .catalogue-controls > label:last-child select', 'name-asc', 'change');
  await waitFor(async () => assert.deepEqual(await sportNames(), ['Basketball', 'Football', 'Tennis']));

  await evaluate('document.querySelector("scx-coach-card button[editorial-action]").click()');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("dialog[open]")?.getAttribute("aria-label")'), 'Club coaching profile preview'));
  await key('Escape');
  await evaluate('document.querySelector("#membership scx-membership-card button").click()');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("#membership scx-membership-card button").getAttribute("aria-pressed")'), 'true'));
  await evaluate('document.querySelector("#membership summary").click()');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("#membership table").getBoundingClientRect().height > 0'), true));
  assert.equal(await evaluate('Array.from(document.querySelectorAll("scx-event-card img")).every(image => image.getAttribute("src").includes("images/sports/"))'), true);

  await goto('/admin','ADMIN PORTAL');
  await evaluate('Array.from(document.querySelectorAll(".sidebar button")).find(button => button.innerText.trim() === "Facilities").click()');
  const rowNames = () => evaluate('Array.from(document.querySelectorAll("scx-data-table tbody th"), cell => cell.textContent.trim())');
  await waitFor(async () => assert.deepEqual(await rowNames(), ['Multi-sport court', 'Floodlit pitch']));
  await evaluate('document.querySelector("scx-data-table thead button").focus()');
  await key('Enter');
  await waitFor(async () => assert.deepEqual(await rowNames(), ['Floodlit pitch', 'Multi-sport court']));
  assert.equal(await evaluate('document.querySelector("scx-data-table th[aria-sort]").getAttribute("aria-sort")'), 'ascending');
  await evaluate('document.querySelector("scx-pagination button:last-child").focus()');
  await key('Enter');
  await waitFor(async () => assert.deepEqual(await rowNames(), ['Training studio']));
  assert.equal(await evaluate('document.activeElement.getAttribute("aria-disabled")'), 'true');
  await evaluate('document.querySelector("scx-data-table tbody button").focus()');
  await key('Enter');
  await waitFor(async () => assert.equal(await evaluate('document.querySelector("dialog[open]")?.getAttribute("aria-label")'), 'Training studio'));
  await key('Escape');
  await waitFor(async () => assert.equal(await evaluate('document.activeElement.getAttribute("aria-label")'), 'View details Training studio'));

  const tableDisplay = () => evaluate('getComputedStyle(document.querySelector("scx-data-table table")).display');
  await viewport(768,900,false);
  assert.equal(await tableDisplay(), 'table');
  await viewport(390,844,true);
  assert.equal(await tableDisplay(), 'block');
  await setValue('scx-data-table .mobile-sort select', '1', 'change');
  await waitFor(async () => assert.deepEqual(await rowNames(), ['Training studio', 'Multi-sport court']));
  await setValue('scx-data-table .table-controls > label:not(.mobile-sort) select', 'outdoor', 'change');
  await waitFor(async () => assert.deepEqual(await rowNames(), ['Floodlit pitch']));
  await setValue('scx-data-table input[type=search]', 'court', 'input');
  await waitFor(async () => assert.match(await evaluate('document.querySelector("scx-data-table scx-preview-state h2")?.textContent'), /No matching rows/));
  await evaluate('document.querySelector("scx-data-table .reset").click()');
  await waitFor(async () => assert.deepEqual(await rowNames(), ['Multi-sport court', 'Floodlit pitch']));
  await changeTheme('dark');
  assert.equal(await evaluate('document.querySelector("scx-data-table .status-badge").getBoundingClientRect().width > 0'), true);
  const tableWidth = await evaluate('({scroll:document.documentElement.scrollWidth, client:document.documentElement.clientWidth})');
  assert.ok(tableWidth.scroll <= tableWidth.client + 1);
  await changeTheme('system');
  console.log('Chrome verified sports search and sorting, card actions, membership comparison, and facilities table sorting, filters, paging and stacked rows.');

  await viewport(390,844);
  await goto('/auth/sign-in','SIGN IN');
  await evaluate('document.querySelector("button[type=submit]").click()');
  await waitFor(async()=>assert.equal(await evaluate('document.activeElement.id'),'auth-email'));
  await evaluate('document.querySelector("button[aria-label=\\"Show password\\"]").click()');
  assert.equal(await evaluate('document.querySelector("#auth-password").type'),'text');
  await evaluate('document.querySelector(".google").click()');
  await waitFor(async()=>assert.equal(await evaluate('document.querySelector("dialog[open]")?.getAttribute("aria-label")'),'Google sign-in preview'));
  assert.match(await evaluate('document.getElementById(document.querySelector("dialog[open]").getAttribute("aria-describedby")).textContent'), /Google sign-in/);
  await key('Escape','Escape');
  await evaluate('document.querySelector("input[role=switch]").focus()');
  await key(' ', 'Space');
  assert.equal(await evaluate('document.querySelector("input[role=switch]").checked'), true);
  await goto('/auth/register','CREATE YOUR ACCOUNT');
  assert.equal(await evaluate('document.querySelector("#auth-password").getAttribute("aria-describedby")'), 'auth-password-hint');
  assert.equal(await evaluate('document.getElementById("auth-password-hint").textContent'), 'Use at least 10 characters.');

  const contrast = (first, second) => evaluate(`(() => {
    const style = getComputedStyle(document.documentElement);
    function luminance(name) {
      const hex = style.getPropertyValue(name).trim().slice(1);
      const components = [0, 2, 4].map(index => parseInt(hex.slice(index, index + 2), 16) / 255)
        .map(channel => channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4);
      return components[0] * .2126 + components[1] * .7152 + components[2] * .0722;
    }
    const values = [luminance('${first}'), luminance('${second}')].sort((a, b) => b - a);
    return (values[0] + .05) / (values[1] + .05);
  })()`);
  for (const scheme of ['light', 'dark']) {
    await changeTheme(scheme);
    await waitFor(async () => assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'), scheme));
    for (const foreground of ['--ink', '--ink-muted', '--accent-ink']) {
      assert.ok(await contrast(foreground, '--page') >= 4.5, scheme + ': ' + foreground);
    }
    assert.ok(await contrast('--action-ink', '--action') >= 4.5, scheme + ': primary action');
  }
  await changeTheme('system');
  await media('light');

  await require('./dashboard-scenarios.cjs')({assert, evaluate, send, viewport, goto, waitFor, key, setValue});
  assert.deepEqual(errors,[]);
  console.log('Chrome verified themes, focus and keyboard controls, modal dismiss/restore, sports filtering, password visibility, marquee animation and reduced motion; no console errors.');
};
