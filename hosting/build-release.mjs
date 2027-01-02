// Packs V47's normal public build for the hosting. Only Firebase's library address changes; no screen file is edited in the repository.
import {readdirSync, readFileSync, writeFileSync, mkdirSync} from 'node:fs'; import {extname} from 'node:path'; import {gzipSync, brotliCompressSync, constants as Z} from 'node:zlib'; import {createRequire} from 'node:module'; import {createHash} from 'node:crypto'; import {execFileSync} from 'node:child_process';
const out = process.argv[2], CDN = 'https://www.gstatic.com/firebasejs/11.10.0/', SDK = '/__sdk/', dist = 'v47/dist/'; mkdirSync(out, {recursive: true});
const TYPES = {'.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.woff2': 'font/woff2', '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', '.webp': 'image/webp', '.wav': 'audio/wav'};
const {portalPages} = await import('../v47/academic-workspace-route.mjs');
const files = {}, used = new Set(), stray = [];
// Every release gets its own folder name, so phones may keep its files for good and never mix two releases.
const raw = {}, build = execFileSync('git', ['rev-parse', '--short', 'HEAD']).toString().trim(), V = `/v/${build}/`;
// Smaller files for slow phones: spaces and comments leave the code (names and order stay), and text is also packed with Brotli.
// V46's IEMIS importer files stay exactly as they are.
const {transformSync, buildSync} = (() => { for (const p of [process.cwd() + '/x.js', '/opt/npm-tools/x.js']) try { return createRequire(p)('esbuild'); } catch {} throw Error('missing esbuild'); })();
const slim = (name, body) => /iemis|service-worker/.test(name) || !/\.(mjs|js|css)$/.test(name) ? body : Buffer.from(transformSync(body.toString('utf8'), {loader: name.endsWith('.css') ? 'css' : 'js', minifyWhitespace: true, legalComments: 'none', charset: 'utf8', target: 'esnext'}).code);
const add = (name, body) => { const type = TYPES[extname(name)]; if (!type) throw Error('Unknown file type ' + name); body = slim(name, body); raw[name] = body; const gzip = gzipSync(body, {level: 9}), br = body.length > 1000 && !/^(image|font|audio)\/(?!svg)/.test(type) ? brotliCompressSync(body, {params: {[Z.BROTLI_PARAM_QUALITY]: 11, [Z.BROTLI_PARAM_SIZE_HINT]: body.length}}) : null; files[name] = {type, tag: '"' + createHash('sha256').update(body).digest('hex').slice(0, 24) + '"', gzip: gzip.toString('base64'), ...(br && br.length < gzip.length ? {br: br.toString('base64')} : {})}; };
for (const e of readdirSync(dist, {recursive: true, withFileTypes: true})) {
  if (!e.isFile()) continue; const path = (e.parentPath + '/' + e.name).replace(/\/+/g, '/'), name = path.slice(path.indexOf(dist) + dist.length); let body = readFileSync(path);
  if (/\.(html|mjs|js)$/.test(name)) { let t = body.toString('utf8'); if (t.includes(CDN)) { used.add(name); t = t.replaceAll(CDN, V + '__sdk/'); } if (/gstatic\.com\/firebasejs|firestore\.googleapis|identitytoolkit/.test(t)) stray.push(name);
    if (name === 'pwa-install.mjs') { const old = "host==='127.0.0.1'||"; if (t.split(old).length !== 2) throw Error('pwa-install.mjs changed'); t = t.replace(old, old + "host==='smss.babukrishnakhanal.com.np'||"); }
    // A module page opened by its own address goes into the portal; hidden for the short moment before that, never for good.
    if (portalPages.has(name) && !/http-equiv="refresh"/.test(t)) { if (t.split('<head>').length !== 2) throw Error(name + ' changed'); t = t.replace('<head>', () => '<head><style>html{visibility:hidden;animation:door 0s 2.5s forwards}html.inside{visibility:visible;animation:none}@keyframes door{to{visibility:visible}}</style><script type="module" src="./page-door.mjs"></script>'); }
    if (name.endsWith('.html')) t = t.replace(/<link rel="preconnect" href="https:\/\/www\.gstatic\.com"[^>]*>/, '').replace(/(["'])\.\/([\w./-]+\.(?:mjs|js|css|png))(\?[^"'<>]*)?\1/g, (m, q, f, query = '') => f.startsWith('icon') || f.startsWith('apple') || f.includes('service-worker') ? m : `${q}${V}${f}${query}${q}`);
    // The first page names at once the library files and the one .js file it would otherwise find only step by step.
    if (name === 'index.html') { const early = ['iemis-ledger.js', ...['app-client', 'auth-client', 'firestore-client', 'firestore', 'transport', 'values'].map(n => `__sdk/${n}.js`)].map(n => `<link rel="modulepreload" href="${V}${n}">`).join(''); if (t.split('</head>').length !== 2) throw Error('index.html changed'); t = t.replace('</head>', () => early + '</head>'); }
    body = Buffer.from(t); }
  add(name, body);
}
const js = n => readFileSync(`hosting/${n}.mjs`, 'utf8').replace(/(['"]\.\/[\w-]+)\.mjs/g, '$1.js');
for (const n of ['values', 'transport', 'firestore', 'app-client', 'auth-client', 'firestore-client']) add(`__sdk/${n}.js`, js(n));
for (const [n, m] of [['app', 'app-client'], ['auth', 'auth-client'], ['firestore', 'firestore-client'], ['firestore-lite', 'firestore-client']]) add(`__sdk/firebase-${n}.js`, `export * from './${m}.js';`);
// The private pilot is deliberately absent from all regular releases.
const pilotPublicKey=process.env.SMSS_OFFLINE_PILOT_PUBLIC_KEY;
if(pilotPublicKey!==undefined){
  if(process.env.SMSS_OFFLINE_SHELL!=='1'||!/^04[a-f0-9]{128}$/.test(pilotPublicKey))throw Error('Offline pilot requires an explicit P-256 public key and shell');
  const link='<a class="login-extra-link" href="/offline-workspace.html">Offline Workspace</a>';
  let index=raw['index.html'].toString('utf8');
  for(const mark of ['<div class="login-new-school">','<aside class="portal-sidebar" id="verifiedSidebar" hidden aria-label="V47 main menu">']){
    if(index.split(mark).length!==2)throw Error('Portal link target changed');
    index=index.replace(mark,mark+link);
  }
  add('index.html',Buffer.from(index));
  const html=readFileSync('hosting/offline-workspace.html','utf8').replace('__PUBLIC_KEY__',pilotPublicKey).replace('__WORKSPACE_SCRIPT__',V+'offline-pilot/workspace.mjs');
  add('offline-workspace.html',Buffer.from(html));
  const bundle=buildSync({entryPoints:['hosting/offline-workspace-client.mjs'],bundle:true,write:false,platform:'browser',format:'esm',target:'es2022'});
  add('offline-pilot/workspace.mjs',Buffer.from(bundle.outputFiles[0].contents));
}
// Experimental V47 app shell only: explicitly enabled for isolated, invented-data tests.
// Default release output remains the existing network-only worker.
if (process.env.SMSS_OFFLINE_SHELL === '1') {
  const {renderOfflineShell} = await import('./offline-shell.mjs');
  add('v47-service-worker.js', Buffer.from(renderOfflineShell({build, files})));
}
if (stray.length) throw Error('These files still reach Firebase: ' + stray.join(', '));
const hosting = JSON.parse(readFileSync('v47/firebase.json', 'utf8')).hosting, redirects = Object.fromEntries(hosting.redirects.map(r => [r.source, r.destination]));
if (JSON.stringify(hosting.rewrites) !== JSON.stringify([{source: '/result', destination: '/result.html'}, {source: '/result/*', destination: '/result.html'}])) throw Error('Hosting rewrites changed: update server.mjs');
const {marks, ...demo} = await (await import('./build-demo.mjs')).buildDemoSchool(); if (marks < 10) throw Error('The demo school has no marks');
writeFileSync(out + '/build.txt', build);
const site = gzipSync(JSON.stringify({build, rules: readFileSync('v47/firestore.rules', 'utf8'), redirects, files, demo, ...(pilotPublicKey?{offlinePilot:{publicKey:pilotPublicKey}}:{})})); writeFileSync(out + '/site.json.gz', site);
console.log(`Packed ${Object.keys(files).length} files, ${(site.length / 1e6).toFixed(1)} MB; Firebase address replaced in ${used.size}: ${[...used].join(' ')}`);
process.exit(0);

