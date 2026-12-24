// Packs V47's normal public build for the hosting. Only Firebase's library address changes; no screen file is edited in the repository.
import {readdirSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs'; import {extname} from 'node:path'; import {gzipSync} from 'node:zlib'; import {createHash} from 'node:crypto'; import {execFileSync} from 'node:child_process';
const out = process.argv[2], CDN = 'https://www.gstatic.com/firebasejs/11.10.0/', SDK = '/__sdk/', dist = 'v47/dist/'; mkdirSync(out, {recursive: true});
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.webp': 'image/webp'};
const files = {}, used = new Set(), stray = [];
// Every release gets its own folder name, so phones may keep its files for good and never mix two releases.
const raw = {}, build = execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim(), V = `/v/${build}/`;
const add = (name, body) => { const type = TYPES[extname(name)]; if (!type) throw Error('Unknown file type ' + name); raw[name] = body; const gzip = gzipSync(body, {level: 9}); files[name] = {type, tag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 24) + '"', gzip: gzip.toString('base64')}; };
for (const e of readdirSync(dist, {recursive: true, withFileTypes: true})) {
  if (!e.isFile()) continue; const path = (e.parentPath + '/' + e.name).replace(/\/+/g, '/'), name = path.slice(path.indexOf(dist) + dist.length); let body = readFileSync(path);
  if (/\.(html|mjs|js)$/.test(name)) { let t = body.toString('utf8'); if (t.includes(CDN)) { used.add(name); t = t.replaceAll(CDN, V + '__sdk/'); } if (/gstatic\.com\/firebasejs|firestore\.googleapis|identitytoolkit/.test(t)) stray.push(name);
    if (name === 'pwa-install.mjs') { const old = "host==='127.0.0.1'||"; if (t.split(old).length !== 2) throw Error('pwa-install.mjs changed'); t = t.replace(old, old + "host==='smss.babukrishnakhanal.com.np'||"); }
    if (name.endsWith('.html')) t = t.replace(/<link rel="preconnect" href="https:\/\/www\.gstatic\.com"[^>]*>/, '').replace(/(["'])\.\/([\w./-]+\.(?:mjs|js|css|png))(\?[^"'<>]*)?\1/g, (m, q, f, query = '') => f.startsWith('icon') || f.startsWith('apple') || f.includes('service-worker') ? m : `${q}${V}${f}${query}${q}`);
    body = Buffer.from(t); }
  add(name, body);
}
const js = n => readFileSync(`hosting/${n}.mjs`, 'utf8').replace(/(['"]\.\/[\w-]+)\.mjs/g, '$1.js');
for (const n of ['values', 'transport', 'firestore', 'app-client', 'auth-client', 'firestore-client']) add(`__sdk/${n}.js`, js(n));
for (const [n, m] of [['app', 'app-client'], ['auth', 'auth-client'], ['firestore', 'firestore-client'], ['firestore-lite', 'firestore-client']]) add(`__sdk/firebase-${n}.js`, `export * from './${m}.js';`);
if (stray.length) throw Error('These files still reach Firebase: ' + stray.join(', '));
const hosting = JSON.parse(readFileSync('v47/firebase.json', 'utf8')).hosting, redirects = Object.fromEntries(hosting.redirects.map(r => [r.source, r.destination]));
if (JSON.stringify(hosting.rewrites) !== JSON.stringify([{source: '/result', destination: '/result.html'}, {source: '/result/*', destination: '/result.html'}])) throw Error('Hosting rewrites changed: update server.mjs');
const {marks, ...demo} = await (await import('./build-demo.mjs')).buildDemoSchool(); if (marks < 10) throw Error('The demo school has no marks');
writeFileSync(out + '/build.txt', build);
const site = gzipSync(JSON.stringify({build, rules: readFileSync('v47/firestore.rules', 'utf8'), redirects, files, demo})); writeFileSync(out + '/site.json.gz', site);
console.log(`Packed ${Object.keys(files).length} files, ${(site.length / 1e6).toFixed(1)} MB; Firebase address replaced in ${used.size}: ${[...used].join(' ')}`);
process.exit(0);
