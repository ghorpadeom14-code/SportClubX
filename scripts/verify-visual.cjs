const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createServer } = require('node:http');
const { mkdir, mkdtemp, readFile, writeFile } = require('node:fs/promises');
const { resolve, join, extname, sep } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');
const liveCatalogue = require('./live-catalogue-scenarios.cjs');

const capture = process.argv.includes('--capture');
const mediaOnly = process.argv.includes('--media-only');
const catalogueOnly = process.argv.includes('--catalogue-only');
const authOnly = process.argv.includes('--auth-only');
const localDemo = process.argv.includes('--local-demo');
const demoOnly = localDemo || process.argv.includes('--demo-only');
const localAdmin = process.argv.includes('--local-admin-demo');
const adminOnly = localAdmin || process.argv.includes('--admin-demo-only');
const localMotion = process.argv.includes('--local-motion');
const syncOnly = process.argv.includes('--shared-catalogue');
const frontendPreview = process.argv.includes('--frontend-preview');
const directoryOnly = process.argv.includes('--directory-only');
let liveFixtureMode = false;
let visualPortalFixture = false;
const brokenMedia = new Set();
const root = resolve('frontend/dist/sportclubx/browser');
const folder = resolve('docs/screenshots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webm': 'video/webm', '.mp4': 'video/mp4' };
const server = createServer(async (req,res) => {
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api/v1/auth/csrf/') return res.writeHead(204).end();
  if (url.pathname === '/api/v1/auth/refresh/') return res.writeHead(401).end('{}');
  if ((demoOnly || adminOnly) && url.pathname.startsWith('/api/v1/')) return res.writeHead(503).end();
  if (url.pathname === '/api/v1/auth/session/') {
    res.setHeader('Content-Type', 'application/json');
    if (!visualPortalFixture) return res.writeHead(401).end('{}');
    return res.writeHead(200).end(JSON.stringify({
      userId: '1', email: 'visual@example.invalid', memberId: '2', staffId: null,
      portals: ['member', 'admin'], capabilities: [], expiresAt: '2099-01-01T00:00:00Z',
    }));
  }
  if (url.pathname.startsWith('/api/v1/')) {
    const page = liveFixtureMode && liveCatalogue.response(url);
    if (!page) return res.writeHead(404).end();
    return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify(page));
  }
  const path = resolve(root, '.' + decodeURIComponent(url.pathname));
  if (path !== root && !path.startsWith(root + sep)) return res.writeHead(403).end();
  const extension = extname(path);
  try {
    let body = brokenMedia.has(url.pathname)
      ? Buffer.from('intentionally invalid media bytes')
      : await readFile(extension ? path : join(root, 'index.html'));
    if (!extension && liveFixtureMode) {
      body = Buffer.from(body.toString().replace('name="sportclubx-data-mode" content="preview"', 'name="sportclubx-data-mode" content="live"'));
    }
    res.setHeader('Content-Type', types[extension || '.html'] || 'application/octet-stream');
    res.setHeader('Accept-Ranges', 'bytes');
    const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
    if (range) {
      const from = Number(range[1]);
      const to = range[2] ? Math.min(Number(range[2]), body.length - 1) : body.length - 1;
      if (from > to) return res.writeHead(416, { 'Content-Range': 'bytes */' + body.length }).end();
      res.writeHead(206, {
        'Content-Range': `bytes ${from}-${to}/${body.length}`,
        'Content-Length': to - from + 1,
      });
      res.end(body.subarray(from, to + 1));
    } else {
      res.setHeader('Content-Length', body.length);
      res.end(body);
    }
  } catch {
    res.writeHead(404).end();
  }
});
async function waitFor(fn, milliseconds = 10000) {
  const deadline = Date.now() + milliseconds;
  let latest;
  while (Date.now() < deadline) {
    try { return await fn(); }
    catch(error) { latest = error; await delay(60); }
  }
  throw latest;
}
async function main() {
  await mkdir(".cache", { recursive: true });
  if (capture) await mkdir(folder, { recursive: true });
  let origin = process.env.SPORTCLUBX_AUTH_TEST_ORIGIN;
  if (localMotion || localDemo || localAdmin) {
    origin = 'http://localhost:4200';
  } else if (authOnly) {
    assert.match(origin ?? '', /^http:\/\/(?:127\.0\.0\.1|localhost):\d+$/);
  } else {
    await new Promise(done => server.listen(0, '127.0.0.1', done));
    origin = 'http://127.0.0.1:' + server.address().port;
  }
  const profile = await mkdtemp(resolve('.cache/chrome-phase03-'));
  const chromePath = process.env.SPORTCLUBX_CHROME || join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe');
  const chrome = spawn(chromePath, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync', '--no-proxy-server',
    '--disable-breakpad', '--disable-crash-reporter', '--remote-debugging-port=0',
    '--user-data-dir=' + profile, 'about:blank',
  ], {windowsHide:true, stdio:'ignore'});
  let socket;
  try {
    const port = await waitFor(async () => (await readFile(join(profile,'DevToolsActivePort'),'utf8')).split(/\r?\n/)[0]);
    const page = (await (await fetch('http://127.0.0.1:' + port + '/json/list')).json()).find(item => item.type === 'page');
    socket = new WebSocket(page.webSocketDebuggerUrl);
    await new Promise((done,fail) => { socket.addEventListener('open',done,{once:true}); socket.addEventListener('error',fail,{once:true}); });
    let id = 0;
    const pending = new Map();
    const errors = [];
    const mediaRequests = [];
    const apiRequests = [];
    const failedResources = [];
    socket.addEventListener('message', ({data}) => {
      const msg = JSON.parse(data);
      if (msg.id) {
        const request = pending.get(msg.id);
        if (!request) return;
        clearTimeout(request.timer);
        pending.delete(msg.id);
        if(msg.error) request.reject(Error(msg.error.message)); else request.resolve(msg.result);
      }
      if (msg.method === 'Network.responseReceived' && msg.params.response.status >= 400) {
        const { url, status } = msg.params.response;
        failedResources.push({ path: new URL(url).pathname, status });
      }
      if (msg.method === 'Network.requestWillBeSent') {
        const url = new URL(msg.params.request.url);
        if (url.origin === origin && url.pathname.startsWith('/videos/')) mediaRequests.push(url.pathname);
        if (url.origin === origin && url.pathname.startsWith('/api/v1/') &&
          (frontendPreview || authOnly || demoOnly || adminOnly || !/^\/api\/v1\/auth\/(csrf|refresh|session)\/$/.test(url.pathname))) apiRequests.push(url.pathname + url.search);
      }
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails);
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') {
        const { text, url } = msg.params.entry;
        const expectedSessionStatus = localMotion || localDemo || localAdmin ? /\b(401|502)\b/ : (demoOnly || adminOnly) ? /\b503\b/ : /\b401\b/;
        const expectedRestore = url === origin + '/api/v1/auth/refresh/' && /\b401\b/.test(text) ||
          url === origin + '/api/v1/auth/session/' && expectedSessionStatus.test(text) ||
          (localDemo || localAdmin || localMotion) && url === origin + '/api/v1/auth/csrf/' && /\b502\b/.test(text);
        if (authOnly || !expectedRestore) errors.push(text);
      }
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(arg => arg.description || arg.value));
    });
    const send = (method,params={}) => new Promise((resolve,reject) => {
      const requestId=++id;
      const timer=setTimeout(()=>{
        pending.delete(requestId);
        const subject = params.url ? ' (' + params.url + ')' : '';
        reject(Error(method + subject + ' timed out'));
      },30000);
      pending.set(requestId,{resolve,reject,timer});
      socket.send(JSON.stringify({id:requestId,method,params}));
    });
    const evaluate=async(expression)=>{
      const out=await send('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});
      if(out.exceptionDetails) throw Error(JSON.stringify(out.exceptionDetails));
      return out.result.value;
    };
    const goto=async(path,heading)=>{
      const previousDocument = await evaluate('performance.timeOrigin');
      const { errorText, loaderId }=await send('Page.navigate',{url:origin+path});
      assert.equal(errorText,undefined);
      await waitFor(async()=>{
        if (loaderId) assert.notEqual(await evaluate('performance.timeOrigin'), previousDocument);
        const current=await evaluate('document.querySelector("h1")?.innerText.replace(/\\s+/g," ").trim()');
        assert.equal(current,heading);
      });
      if (!authOnly && !localMotion && !localDemo && !localAdmin) await evaluate('document.fonts.ready.then(() => true)');
    };
    const viewport=async(width,height,mobile=width<700)=>{
      await send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile});
      await send('Emulation.setTouchEmulationEnabled',{enabled:mobile,maxTouchPoints:1});
    };
    const screenshot=async name=>{
      if (!capture) return;
      const {data}=await send('Page.captureScreenshot',{format:'jpeg',quality:87,captureBeyondViewport:false});
      await writeFile(join(folder,'phase04a-'+name+'.jpg'),Buffer.from(data,'base64'));
    };
    const media=async (scheme,motion='no-preference')=>send('Emulation.setEmulatedMedia',{features:[{name:'prefers-color-scheme',value:scheme},{name:'prefers-reduced-motion',value:motion}]});
    await send('Page.enable');
    await send('Runtime.enable');
    await send('Log.enable');
    await media('light','reduce');
    await send('Network.enable');
    const context = { assert, evaluate, send, viewport, screenshot, goto, media, delay, waitFor, errors, mediaRequests, brokenMedia, apiRequests, failedResources,
      verifyPortalViews: () => { visualPortalFixture = true; },
      useLiveCatalogueFixtures: () => { liveFixtureMode = true; },
    };
    if (authOnly) {
      await require('./auth-scenarios.cjs')(context, origin);
    } else if (adminOnly) {
      await require('./admin-demo-scenarios.cjs')(context, { local: localAdmin });
    } else if (demoOnly) {
      await require('./demo-scenarios.cjs')(context, { local: localDemo });
    } else if (localMotion && process.argv.includes('--inspect')) {
      await viewport(1440, 900);
      await goto('/sports', 'SPORTS');
      console.log(await evaluate(`({
        title: document.title,
        mode: document.querySelector('meta[name="sportclubx-data-mode"]')?.content,
        gallery: document.querySelector('scx-accordion-gallery h2')?.textContent,
        galleryTop: Math.round(document.querySelector('scx-accordion-gallery')?.getBoundingClientRect().top),
        pills: document.querySelectorAll('.sport-filters button').length,
        firstSpotlight: !!document.querySelector('scx-sport-card [scxSpotlightCard]'),
        assets: [...document.scripts].map(script => script.getAttribute('src')).filter(Boolean)
      })`));
    } else if (localMotion || process.argv.includes('--motion-only')) {
      await require('./motion-scenarios.cjs')(context, { local: localMotion, liveOnly: process.argv.includes('--live-only') });
    } else if (process.argv.includes('--club-pages-only')) {
      await require('./club-pages-scenarios.cjs')(context);
    } else if (frontendPreview) {
      const googleFixture = process.argv.includes('--preview-google-fixture');
      if (googleFixture) {
        await send('Page.addScriptToEvaluateOnNewDocument', { source: `
          let callback;
          window.google = { accounts: { id: {
            initialize(options) { callback = options.callback; },
            renderButton(host, options) {
              const button = document.createElement('button');
              button.textContent = 'Google callback fixture';
              button.onclick = () => callback({ state: options.state, credential: 'mock-google-credential' });
              host.append(button);
            }
          } } };
        ` });
      }
      await viewport(390, 860);
      await goto('/sports', 'SPORTS');
      await goto('/member', 'EXPLORE THE CLUB');
      assert.equal(await evaluate('!!document.querySelector("main form")'), false);
      if (googleFixture) {
        await waitFor(async () => assert.ok(await evaluate('!!document.querySelector("scx-google-sign-in button")')));
        await evaluate('document.querySelector("scx-google-sign-in button").click()');
        await waitFor(async () => assert.match(await evaluate('document.querySelector("main").innerText'), /Google returned a credential/));
        assert.match(await evaluate('location.pathname'), /^\/auth\/sign-in$/);
        console.log('Mock Google callback passed without a backend exchange.');
      }
      await evaluate('document.querySelector(".demo-entry").click()');
      await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/member'));
      await goto('/admin', 'MEMBER PORTAL');
      await evaluate('document.querySelector(".demo-notice button").click()');
      await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/'));
      await viewport(1440, 900);
      await goto('/admin', 'EXPLORE THE CLUB');
      await evaluate('document.querySelector(".admin-demo-entry").click()');
      await waitFor(async () => assert.equal(await evaluate('location.pathname'), '/admin'));
      await goto('/member', 'ADMIN PORTAL');
      assert.deepEqual(apiRequests, []);
      assert.deepEqual(errors, []);
      console.log('Frontend preview passed: public pages, both demo portals, role isolation and zero API requests.');
    } else if (syncOnly) {
      await require('./shared-catalogue-scenarios.cjs')(context);
    } else if (directoryOnly) {
      await require('./directory-scenarios.cjs')(context);
    } else {
      if (!mediaOnly && !catalogueOnly) await require('./visual-scenarios.cjs')(context);
      if (!catalogueOnly) await require('./video-scenarios.cjs')(context);
      if (!mediaOnly) {
        if (catalogueOnly) await goto('/', 'BEYOND THE GAME.');
        liveFixtureMode = true;
        await liveCatalogue.check(context);
      }
    }

    await send('Browser.close').catch(()=>{});
  } finally {
    socket?.close();
    if(chrome.exitCode===null)chrome.kill();
    server.close();
  }
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
