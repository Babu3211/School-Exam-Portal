// Browser-only test with invented static pages/local server. No production URLs or credentials.
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
const {chromium} = createRequire(import.meta.url)('playwright');
import {renderOfflineShell} from '../offline-shell.mjs';

const build = 'abc1234', versionRoot = '/v/' + build + '/';
const content = {
  'index.html': ['text/html', '<!doctype html><meta charset="utf-8"><h1>Offline test fixture</h1><script type="module" src="' + versionRoot + 'dashboard-console.mjs?build=' + build + '"></script><script>navigator.serviceWorker.register("/v47-service-worker.js")</script>'],
  'dashboard-console.mjs': ['text/javascript', 'document.body.dataset.moduleLoaded = "yes";'],
  '__sdk/firebase-firestore.js': ['text/javascript', 'export const synthetic = true;'],
};
const files = Object.fromEntries(Object.entries(content).map(([name, [type, body]]) => [name, {type, tag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 24) + '"'}]));
const worker = renderOfflineShell({build, files});
const requests = [];
const server = createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path === '/v47-service-worker.js') {res.writeHead(200, {'Content-Type':'text/javascript', 'Cache-Control':'no-cache'});return res.end(worker);}
  if (path === '/__smss/get') {res.writeHead(200, {'Content-Type':'application/json','Cache-Control':'no-store'});return res.end('{"synthetic":"private test record"}');}
  const versioned = path.startsWith(versionRoot), name = path === '/' ? 'index.html' : versioned ? path.slice(versionRoot.length) : path.slice(1);
  if (!Object.hasOwn(content, name)) {res.writeHead(404);return res.end('Not found');}
  requests.push({path, cookie:req.headers.cookie});
  res.writeHead(200, {'Content-Type':files[name].type, ETag:files[name].tag, 'Cache-Control': versioned ? 'public, max-age=31536000, immutable' : 'no-cache'});
  res.end(content[name][1]);
});
server.listen(0, '127.0.0.1'); await once(server, 'listening');
const base = 'http://127.0.0.1:' + server.address().port;
let browser;
try {
  browser = await chromium.launch({headless:true, executablePath:process.env.SMSS_CHROMIUM_PATH || undefined, args:['--no-sandbox']});
  const context = await browser.newContext({viewport:{width:390,height:844}, isMobile:true, hasTouch:true});
  await context.addCookies([{name:'fixture-cookie', value:'invented', url:base}]);
  let page = await context.newPage();
  await page.goto(base);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.reload();
  await page.waitForFunction(() => Boolean(navigator.serviceWorker.controller) && document.body.dataset.moduleLoaded === 'yes');
  const result = await page.evaluate(async () => (await fetch('/__smss/get',{method:'POST'})).json());
  assert.equal(result.synthetic, 'private test record');
  // Browser CacheStorage holds only packaged public files. Precache SDK request has no cookies.
  const inventory = await page.evaluate(async () => {
    const names = await caches.keys(), urls = [];
    for (const name of names) for (const req of await (await caches.open(name)).keys()) urls.push(req.url);
    return urls;
  });
  assert.equal(inventory.length,3);
  assert(inventory.every(url => url.startsWith(base + versionRoot)));
  assert(requests.some(r => r.path === versionRoot + '__sdk/firebase-firestore.js' && !r.cookie));
  await page.close();
  await context.setOffline(true);
  page = await context.newPage();
  await page.goto(base);
  await page.waitForFunction(() => document.body.dataset.moduleLoaded === 'yes');
  assert.equal(await page.locator('h1').textContent(), 'Offline test fixture');
  assert.equal(await page.evaluate(async () => {
    try {await fetch('/__smss/get',{method:'POST'}); return 'unexpected';} catch {return 'network-required';}
  }), 'network-required');
  await context.setOffline(false);
  assert.equal(await page.evaluate(async () => (await fetch('/__smss/get',{method:'POST'})).json().then(r => r.synthetic)), 'private test record');
  console.log('PASS Chromium mobile viewport: app shell reopens offline, modules load, API remains online-only, reconnect works');
  await context.close();
} finally {
  await browser?.close();
  await new Promise(resolve => server.close(resolve));
}
