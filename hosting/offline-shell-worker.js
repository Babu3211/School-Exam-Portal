// The generated manifest contains only build-time public assets. Never cache API calls, requests
// containing credentials, demo pages, arbitrary runtime responses, or private school records.
const shellOrigin = self.location.origin;
const shellBuild = SMSS_OFFLINE_SHELL.build;
const shellPrefix = 'smss-v47-public-shell-v1:';
const shellCache = shellPrefix + shellBuild + ':' + SMSS_OFFLINE_SHELL.fingerprint;
const shellEntries = new Map(SMSS_OFFLINE_SHELL.entries);
const shellURL = name => new URL('/v/' + shellBuild + '/' + name, shellOrigin).href;

async function installShell() {
  const existed = (await caches.keys()).includes(shellCache);
  const store = await caches.open(shellCache);
  let next = 0, failure = null;
  const entries = [...shellEntries];
  async function fill() {
    while (!failure && next < entries.length) {
      const [name, tag] = entries[next++];
      try {
        const url = shellURL(name);
        const response = await fetch(url, {credentials: 'omit', redirect: 'error', cache: 'reload'});
        // An old versioned URL can be served the current server's bytes during a release.
        // Only cache the matching immutable build AND content tag.
        if (!response.ok || response.url !== url || response.headers.get('etag') !== tag ||
            !/\bimmutable\b/i.test(response.headers.get('cache-control') || '')) throw Error('Wrong static shell version');
        await store.put(url, response);
      } catch (error) { failure = error; }
    }
  }
  await Promise.all(Array.from({length: Math.min(6, entries.length)}, fill));
  if (failure) {
    if (!existed) await caches.delete(shellCache);
    throw failure; // previous worker and existing online behavior remain in place
  }
}
self.addEventListener('install', event => event.waitUntil(installShell()));
// Do not skipWaiting or claim existing tabs: never mix an in-use page with another build.
self.addEventListener('activate', event => event.waitUntil((async () => {
  for (const key of await caches.keys()) if (key.startsWith(shellPrefix) && key !== shellCache) await caches.delete(key);
})()));

function shellMatch(request) {
  if (request.method !== 'GET' || request.headers.has('authorization') || request.headers.has('range')) return null;
  const url = new URL(request.url);
  if (url.origin !== shellOrigin) return null;
  if (url.search) {
    // Existing build-hosting adds a single revision query to selected module URLs.
    const query = [...url.searchParams];
    if (query.length !== 1 || query[0][0] !== 'build' || !/^[a-f0-9]{7,40}$/.test(query[0][1]) ||
        !query[0][1].startsWith(shellBuild)) return null;
  }
  const versioned = /^\/v\/([a-f0-9]{7,40})\/(.+)$/.exec(url.pathname);
  if (url.pathname.startsWith('/v/') && (!versioned || versioned[1] !== shellBuild)) return null;
  const path = versioned ? versioned[2] : url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  if (!shellEntries.has(path)) return null;
  // A navigation only gets a static HTML document, never another asset or a dynamic result URL.
  if (request.mode === 'navigate' && !path.endsWith('.html')) return null;
  return {name: path, versioned: !!versioned};
}
async function shellResponse(request, match) {
  const fromShell = async () => {
    try { return await (await caches.open(shellCache)).match(shellURL(match.name)); } catch { return undefined; }
  };
  // Versioned URLs can safely use the matching build. Unversioned URLs remain network-first
  // to retain the existing fast updates and live semantics. HTTP refusals are never masked.
  if (match.versioned && request.mode !== 'navigate') {
    const cached = await fromShell();
    if (cached) return cached;
  }
  try { return await fetch(request); }
  catch (error) {
    const cached = await fromShell();
    if (cached) return cached;
    throw error;
  }
}
self.addEventListener('fetch', event => {
  const match = shellMatch(event.request);
  if (match) event.respondWith(shellResponse(event.request, match));
});
