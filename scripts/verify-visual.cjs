const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { createServer } = require('node:http');
const { mkdir, mkdtemp, readFile, writeFile } = require('node:fs/promises');
const { resolve, join, extname, sep } = require('node:path');
const { setTimeout: delay } = require('node:timers/promises');

const capture = process.argv.includes('--capture');
const mediaOnly = process.argv.includes('--media-only');
const brokenMedia = new Set();
const root = resolve('frontend/dist/sportclubx/browser');
const folder = resolve('docs/screenshots');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.jpg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.woff2': 'font/woff2', '.webm': 'video/webm', '.mp4': 'video/mp4' };
const server = createServer(async (req,res) => {
  const path = resolve(root, '.' + decodeURIComponent(new URL(req.url, 'http://localhost').pathname));
  if (path !== root && !path.startsWith(root + sep)) return res.writeHead(403).end();
  const extension = extname(path);
  try {
    const pathname = new URL(req.url, 'http://localhost').pathname;
    const body = brokenMedia.has(pathname)
      ? Buffer.from('intentionally invalid media bytes')
      : await readFile(extension ? path : join(root, 'index.html'));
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
  await new Promise(done => server.listen(0, '127.0.0.1', done));
  const origin = 'http://127.0.0.1:' + server.address().port;
  const profile = await mkdtemp(resolve('.cache/chrome-phase03-'));
  const chromePath = process.env.SPORTCLUBX_CHROME || join(process.env.ProgramFiles || '', 'Google/Chrome/Application/chrome.exe');
  const chrome = spawn(chromePath, [
    '--headless', '--disable-gpu', '--no-first-run', '--no-default-browser-check',
    '--disable-background-networking', '--disable-component-update', '--disable-sync',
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
    socket.addEventListener('message', ({data}) => {
      const msg = JSON.parse(data);
      if (msg.id) {
        const request = pending.get(msg.id);
        if (!request) return;
        clearTimeout(request.timer);
        pending.delete(msg.id);
        if(msg.error) request.reject(Error(msg.error.message)); else request.resolve(msg.result);
      }
      if (msg.method === 'Network.requestWillBeSent') {
        const url = new URL(msg.params.request.url);
        if (url.origin === origin && url.pathname.startsWith('/videos/')) mediaRequests.push(url.pathname);
      }
      if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails);
      if (msg.method === 'Log.entryAdded' && msg.params.entry.level === 'error') errors.push(msg.params.entry.text);
      if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') errors.push(msg.params.args.map(arg => arg.description || arg.value));
    });
    const send = (method,params={}) => new Promise((resolve,reject) => {
      const requestId=++id;
      const timer=setTimeout(()=>{ pending.delete(requestId); reject(Error(method + ' timed out')); },10000);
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
      await evaluate('document.fonts.ready.then(() => true)');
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
    const context = { assert, evaluate, send, viewport, screenshot, goto, media, delay, waitFor, errors, mediaRequests, brokenMedia };
    if (!mediaOnly) await require('./visual-scenarios.cjs')(context);
    await require('./video-scenarios.cjs')(context);

    await send('Browser.close').catch(()=>{});
  } finally {
    socket?.close();
    if(chrome.exitCode===null)chrome.kill();
    server.close();
  }
}
main().catch(error=>{ console.error(error); process.exitCode=1; });
