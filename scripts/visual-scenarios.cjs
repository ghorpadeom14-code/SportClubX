module.exports = async ({assert,evaluate,send,viewport,screenshot,goto,media,delay,waitFor,errors}) => {
  await media('light','reduce');
  await viewport(1440,950);
  await goto('/','BEYOND THE GAME.');
  await waitFor(async ()=>assert.equal(await evaluate('document.querySelector(".hero img")?.complete && document.querySelector(".hero img")?.naturalWidth > 0'),true));
  assert.equal(await evaluate('getComputedStyle(document.querySelector(".hero h1")).color'),'rgb(245, 248, 246)');
  await media('light'); await delay(800); await screenshot('phase03-desktop');
  await viewport(390,844);
  await goto('/','BEYOND THE GAME.');
  await delay(800); await screenshot('phase03-mobile'); await media('light','reduce');
  await viewport(1440,950);
  await goto('/auth/sign-in','SIGN IN');
  await screenshot('phase03-sign-in-desktop');
  await viewport(390,844);
  await goto('/auth/register','CREATE YOUR ACCOUNT');
  await screenshot('phase03-signup-mobile');
  await viewport(1440,900);
  for(const [route,heading,name] of [
    ['/member','MEMBER PORTAL','member'], ['/admin','ADMIN PORTAL','admin'], ['/super-admin','SUPER ADMIN PORTAL','super-admin']
  ]){
    await goto(route,heading);
    await screenshot('phase03-'+name+'-desktop');
  }
  const routes = [['/','BEYOND THE GAME.'],['/auth','SIGN IN'],['/auth/register','CREATE YOUR ACCOUNT'],['/auth/forgot-password','RESET YOUR PASSWORD'],['/member','MEMBER PORTAL'],['/admin','ADMIN PORTAL'],['/super-admin','SUPER ADMIN PORTAL'],['/not-found','PAGE NOT FOUND']];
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
  const changeTheme=(value)=>evaluate('(()=>{const control=document.querySelector("select[aria-label=\\"Color theme\\"]");control.value='+JSON.stringify(value)+';control.dispatchEvent(new Event("change",{bubbles:true}));})()');
  await changeTheme('light');
  await waitFor(async()=>assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'light'));
  await goto('/member','MEMBER PORTAL');
  assert.equal(await evaluate('document.documentElement.dataset.theme'),'light');
  await changeTheme('dark');
  await waitFor(async()=>assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'dark'));
  await delay(350);
  await screenshot('phase03-member-dark');
  await changeTheme('system');
  await media('light');
  await waitFor(async()=>assert.equal(await evaluate('getComputedStyle(document.documentElement).colorScheme'),'light'));

  const key=async(name,code)=>{const windowsVirtualKeyCode={Enter:13,Escape:27,ArrowRight:39}[name];await send('Input.dispatchKeyEvent',{type:'keyDown',key:name,code,windowsVirtualKeyCode,text:name === 'Enter' ? '\r' : undefined});await send('Input.dispatchKeyEvent',{type:'keyUp',key:name,code,windowsVirtualKeyCode});};
  await evaluate('document.querySelector("#workspace-tab-activity").focus()');
  await key('ArrowRight','ArrowRight');
  await waitFor(async()=>assert.equal(await evaluate('document.activeElement.id'), 'workspace-tab-updates'));
  await waitFor(async()=>assert.equal(await evaluate('document.getElementById("workspace-panel-updates").hidden'),false));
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
  assert.equal(await evaluate('document.querySelector(".hero video") === null'), true);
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

  await viewport(390,844);
  await goto('/auth/sign-in','SIGN IN');
  await evaluate('document.querySelector("button[type=submit]").click()');
  await waitFor(async()=>assert.equal(await evaluate('document.activeElement.id'),'auth-email'));
  await evaluate('document.querySelector("button[aria-label=\\"Show password\\"]").click()');
  assert.equal(await evaluate('document.querySelector("#auth-password").type'),'text');
  await evaluate('document.querySelector(".google").click()');
  await waitFor(async()=>assert.equal(await evaluate('document.querySelector("dialog[open]")?.getAttribute("aria-label")'),'Google sign-in preview'));
  await key('Escape','Escape');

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

  assert.deepEqual(errors,[]);
  console.log('Chrome verified themes, focus and keyboard controls, modal dismiss/restore, sports filtering, password visibility, marquee animation and reduced motion; no console errors.');
};
