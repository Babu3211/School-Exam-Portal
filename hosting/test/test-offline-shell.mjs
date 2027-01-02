import assert from 'node:assert/strict';
import vm from 'node:vm';
import {shellManifest, renderOfflineShell} from '../offline-shell.mjs';

const build = 'abc1234', base = 'https://example.test';
const tag = c => '"' + c.repeat(24) + '"';
const files = {
  'index.html': {type: 'text/html; charset=utf-8', tag: tag('a')},
  'dashboard-console.mjs': {type: 'text/javascript; charset=utf-8', tag: tag('b')},
  '__sdk/firebase-firestore.js': {type: 'text/javascript; charset=utf-8', tag: tag('c')},
  'v47-service-worker.js': {type: 'text/javascript', tag: tag('d')},
  '__smss/get': {type: 'application/json', tag: tag('e')},
  'demo/index.html': {type: 'text/html', tag: tag('e')},
  'config.json': {type: 'application/json', tag: tag('e')}
};
const manifest = shellManifest({build, files});
assert.deepEqual(manifest.entries.map(([p]) => p), ['__sdk/firebase-firestore.js','dashboard-console.mjs','index.html']);
assert.throws(() => shellManifest({build: 'oops', files}), /revision/);
assert.throws(() => shellManifest({build, files: {}}), /incomplete/);

const key = 'smss-v47-public-shell-v1:' + build + ':' + manifest.fingerprint;
const scopedURL = name => base + '/v/' + build + '/' + name;

function setup({badTag = false, nonImmutable = false, failAt = '', cacheFailure = false} = {}) {
  const handlers = new Map(), stored = new Map([['unrelated', new Map()], ['smss-v47-public-shell-v1:old:x', new Map()]]);
  const calls = [];
  let offline = false, responseCode = 200;
  const caches = {
    keys: async () => [...stored.keys()],
    delete: async name => stored.delete(name),
    open: async name => {
      if (!stored.has(name)) stored.set(name, new Map());
      const items = stored.get(name);
      return {put: async (url, value) => { if (cacheFailure) throw Error('quota'); items.set(url, value); }, match: async url => items.get(url)};
    },
  };
  const wire = async (input, options) => {
    const url = typeof input === 'string' ? input : input.url;
    calls.push({url, options});
    if (offline || (failAt && url.endsWith(failAt))) throw Error('offline');
    const name = url.replace(base + '/v/' + build + '/', '');
    const response = {url, ok: responseCode === 200, status: responseCode, headers: new Headers({'etag': badTag ? tag('f') : files[name]?.tag || tag('f'), 'cache-control': nonImmutable ? 'no-store' : 'public, max-age=31536000, immutable'}), marker: options ? 'precached' : 'network'};
    return response;
  };
  const self = {location: {origin: base}, addEventListener: (name, cb) => handlers.set(name, cb)};
  vm.runInNewContext(renderOfflineShell({build, files}), {self, caches, fetch: wire, URL, Map, Promise, Array, Error, Math});
  async function event(name, request) {
    let result;
    handlers.get(name)({request, waitUntil: v => {result = v;}, respondWith: v => {result = v;}});
    return result;
  }
  const request = (path, {method = 'GET', mode = 'cors', headers = {}} = {}) => ({url: path.startsWith('https:') ? path : base + path, method, mode, headers: new Headers(headers)});
  return {stored, calls, event, request, setOffline: v => {offline = v;}, setStatus: v => {responseCode = v;}};
}

{
  const s = setup();
  await s.event('install');
  assert.equal(s.stored.get(key).size, 3);
  assert(s.calls.every(c => c.options.credentials === 'omit' && c.options.redirect === 'error' && c.url.startsWith(base + '/v/' + build + '/')));
  await s.event('activate');
  assert(s.stored.has('unrelated'));
  assert(!s.stored.has('smss-v47-public-shell-v1:old:x'));
  assert.equal((await s.event('fetch', s.request('/', {mode: 'navigate'}))).marker, 'network');
  s.setStatus(403);
  assert.equal((await s.event('fetch', s.request('/', {mode: 'navigate'}))).status, 403); // never hide server refusals
  s.setStatus(200);
  s.setOffline(true);
  assert.equal((await s.event('fetch', s.request('/', {mode: 'navigate'}))).marker, 'precached');
  assert.equal((await s.event('fetch', s.request('/v/' + build + '/dashboard-console.mjs?build=' + build + 'a'.repeat(33)))).marker, 'precached');
  assert.equal((await s.event('fetch', s.request('/dashboard-console.mjs'))).marker, 'precached');
  for (const r of [s.request('/__smss/get', {method:'POST'}), s.request('/__smss/get'), s.request('/demo/'), s.request('/result/student'), s.request('/backup-download'), s.request('/reset-password'), s.request('/unknown'), s.request('/v/fffffff/dashboard-console.mjs'), s.request('/?token=private'), s.request('/dashboard-console.mjs?build=fffffff'), s.request('/dashboard-console.mjs', {headers:{authorization:'Bearer synthetic'}}), s.request('/dashboard-console.mjs', {headers:{range:'bytes=0-10'}}), s.request('https://other.test/index.html')]) assert.equal(await s.event('fetch',r), undefined);
  assert.equal(s.stored.get(key).size, 3);
  console.log('PASS static shell: exact build, network-first navigation, offline fallback, no API/private/runtime caching');
}
for (const options of [{badTag:true}, {nonImmutable:true}, {failAt:'index.html'}, {cacheFailure:true}]) {
  const s = setup(options);
  await assert.rejects(s.event('install'));
  assert(!s.stored.has(key));
  assert(s.stored.has('smss-v47-public-shell-v1:old:x'));
  assert(s.stored.has('unrelated'));
}
console.log('PASS failed installation: mismatched revision, unavailable file and quota preserve previous worker cache');
