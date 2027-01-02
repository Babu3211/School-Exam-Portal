// The program that runs on the hosting: V47's own pages, plus the database and login service.
import http from 'node:http'; import {readFileSync} from 'node:fs'; import {join, dirname, basename} from 'node:path'; import {gunzipSync} from 'node:zlib'; import pg from 'pg';
import {createBackend} from './backend.mjs'; import {createAccounts} from './accounts.mjs'; import {createService} from './service.mjs'; import {pgStorage, pgAccounts, prepareDatabase} from './pg-storage.mjs'; import {PREFIX} from './transport.mjs'; import {startBackups, listBackups} from './backup.mjs'; import {BACKUP_PAGE} from './backup-page.mjs'; import {mailer, welcomeMailer, RESET_PAGE} from './mail.mjs'; import {seedInventedSchools} from './seed-test.mjs';
import {createSchoolBell} from './school-bell.mjs';
import {createOfflinePilotHandlers} from './offline-pilot-server.mjs';
import {existsSync} from 'node:fs'; import {gmailState} from './gmail.mjs'; import {createSchools} from './schools.mjs'; import {REGISTER_PAGE} from './register-page.mjs'; import {APP_PAGE, APP_LINKS} from './app-page.mjs'; import {createDemo, demoStorage, demoAccounts, pgDemoStore, demoSchema, demoScript, demoStyle, START_PAGE, DEMO} from './demo.mjs';
// Each release sits in releases/<build>/ next to the shared settings and backups (the packed file is CommonJS).
const here = process.env.SMSS_HOME || __dirname, home = basename(dirname(here)) === 'releases' ? dirname(dirname(here)) : here, config = JSON.parse(readFileSync(join(home, 'config.json')));
const site = JSON.parse(gunzipSync(readFileSync(join(here, 'site.json.gz')))); // {rules, redirects, rewrites, files: {name: {type, tag, gzip}}}
const pool = new pg.Pool({...config.db, max: 6, connectionTimeoutMillis: 10000, idleTimeoutMillis: 60000, statement_timeout: 30000}); pool.on('error', () => {});
const log = e => console.error(new Date().toISOString(), 'error', e?.code ?? '', e?.name ?? ''); // never request data
// The owner's Gmail for letters, when it has been set up (user and app password; never in the repository).
const gmailFile = join(home, 'gmail.json'); if (config.mail && existsSync(gmailFile)) config.mail.gmail = JSON.parse(readFileSync(gmailFile));
let letters = 'checking'; if (config.mail) void gmailState(config.mail.gmail).then(v => { letters = v; });
const backend = createBackend({rules: site.rules, storage: pgStorage(pool)}), accounts = createAccounts({store: pgAccounts(pool), firebaseHashParameters: config.firebaseHash ?? null, sendReset: config.mail ? mailer({...config.mail, log}) : null}), schools = createSchools({backend, accounts, publicUrl: config.mail?.publicUrl ?? '', sendWelcome: config.mail ? welcomeMailer({...config.mail, log}) : null}), service = createService({backend, accounts, log, more: {...schools.handlers, ...createSchoolBell({storage:pgStorage(pool)}), ...createOfflinePilotHandlers({storage:pgStorage(pool),rules:site.rules,site:site.offlinePilot,config:config.offlinePilot,inventedData:!!config.inventedData})}, latestBackup: async uid => { // Super Admin only
  const [d] = await backend.get({unrestricted: true, auth: null}, ['v47_super_admins/' + uid]); if (d.data?.active !== true) return null; const dir = join(home, 'backups'), name = (await listBackups(dir)).at(-1); return name ? {name, body: readFileSync(join(dir, name))} : null; }});
let ready; const start = () => ready ??= prepareDatabase(pool).then(() => config.inventedData ? seedInventedSchools({backend, accounts, passwords: config.inventedData}) : null).catch(e => { ready = null; throw e; });
let backups = {last: null, restored: null}; start().then(() => { backups = startBackups({pool, dir: join(home, 'backups'), home, log}); }).catch(log);
const yearEnds = () => start().then(() => schools.sweep()).catch(log); void yearEnds(); setInterval(yearEnds, 300000).unref(); // schools whose paid year is over
// The free demo has its own database and connections; without it, or if it fails, the real portal is unaffected.
let demo = null; const openDemo = () => demo ??= (async () => {
  const file = join(home, 'demo.json'); if (!existsSync(file) || !site.demo) return null; const db = JSON.parse(readFileSync(file)).db; if (db.database === config.db.database) throw Error('The demo needs its own database');
  const p = new pg.Pool({...db, max: 3, connectionTimeoutMillis: 10000, idleTimeoutMillis: 60000, statement_timeout: 30000}); p.on('error', () => {}); await prepareDatabase(p); await p.query(demoSchema).catch(e => { if (e.code !== '23505') throw e; });
  const store = pgDemoStore(p), b = createBackend({rules: site.rules, storage: demoStorage(pgStorage(p), store.size)}), a = createAccounts({store: demoAccounts(pgAccounts(p))}), tidy = () => store.clean().catch(log); void tidy(); setInterval(tidy, 600000).unref();
  return createDemo({store, template: site.demo, backend: b, accounts: a, service: createService({backend: b, accounts: a, log})});
})().catch(e => { demo = null; throw e; });
const SAFE = {'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000', ...(config.inventedData ? {'X-Robots-Tag': 'noindex'} : {})};
function page(req, res) {
  if (req.url.startsWith(DEMO) && !/^\/demo\/start(\?|$)/.test(req.url)) return demoPage(req, res);
  const path = req.url.split('?')[0], to = site.redirects[path]; if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, SAFE); return res.end(); }
  if (to) { res.writeHead(302, {...SAFE, Location: to}); return res.end(); }
  let name = path === '/' ? 'index.html' : path.slice(1); if (path === '/result' || path.startsWith('/result/')) name = 'result.html';
  if (path === '/backup-download') { res.writeHead(200, {...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex'}); return res.end(BACKUP_PAGE); }
  if (path === '/school-registration') { res.writeHead(200, {...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}); return res.end(REGISTER_PAGE); }
  if (path === '/app' || path === '/app/') { res.writeHead(200, {...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache'}); return res.end(APP_PAGE); }
  if (Object.hasOwn(APP_LINKS, path)) { res.writeHead(302, {...SAFE, Location: APP_LINKS[path], 'Cache-Control': 'no-store'}); return res.end(); }
  if (path === '/demo') { res.writeHead(302, {...SAFE, Location: DEMO}); return res.end(); }
  if (path === '/demo/start') { res.writeHead(200, {...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}); return res.end(START_PAGE); }
  if (path === '/reset-password') { res.writeHead(200, {...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}); return res.end(RESET_PAGE); }
  const versioned = /^v\/([\w-]{1,40})\/(.+)$/.exec(name); if (versioned) name = versioned[2]; const keep = versioned?.[1] === site.build;
  const f = Object.hasOwn(site.files, name) ? site.files[name] : null; if (!f) { res.writeHead(404, {...SAFE, 'Content-Type': 'text/plain'}); return res.end('Not found'); }
  const h = {...SAFE, 'Content-Type': f.type, 'Cache-Control': keep ? 'public, max-age=31536000, immutable' : versioned ? 'no-store' : 'no-cache', ETag: f.tag, Vary: 'Accept-Encoding'};
  if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, h); return res.end(); }
  // Safari media playback requests byte ranges even for short WAV clips. Only
  // the fixed bell audio files use identity encoding and this range response.
  if (/^school-bell-[a-z0-9-]+\.wav$/.test(name) && f.type === 'audio/wav') {
    const body = f.audioBody ??= gunzipSync(Buffer.from(f.gzip, 'base64'));
    h['Accept-Ranges'] = 'bytes';
    const range = req.headers.range;
    if (range && (!req.headers['if-range'] || req.headers['if-range'] === f.tag)) {
      const match = /^bytes=(\d*)-(\d*)$/.exec(range);
      const start = match?.[1] ? Number(match[1]) : match?.[2] ? Math.max(0, body.length - Number(match[2])) : NaN;
      const end = match?.[1] && match?.[2] ? Math.min(body.length - 1, Number(match[2])) : body.length - 1;
      if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start >= body.length || start > end) {
        res.writeHead(416, {...h, 'Content-Range': 'bytes */' + body.length}); return res.end();
      }
      res.writeHead(206, {...h, 'Content-Range': 'bytes ' + start + '-' + end + '/' + body.length, 'Content-Length': end-start+1});
      return res.end(req.method === 'HEAD' ? undefined : body.subarray(start,end+1));
    }
    res.writeHead(200, {...h, 'Content-Length': body.length}); return res.end(req.method === 'HEAD' ? undefined : body);
  }
  f.body ??= Buffer.from(f.gzip, 'base64'); const takes = req.headers['accept-encoding'] ?? '', small = f.br && /\bbr\b/.test(takes), zip = /\bgzip\b/.test(takes), body = small ? f.brBody ??= Buffer.from(f.br, 'base64') : zip ? f.body : gunzipSync(f.body); if (small || zip) h['Content-Encoding'] = small ? 'br' : 'gzip';
  res.writeHead(200, {...h, 'Content-Length': body.length}); res.end(req.method === 'HEAD' ? undefined : body);
}
// The same pages for the demo, each with the demo's own first script. (Request headers cannot tell an opened page from a fetched one: the service worker hides it.)
function demoPage(req, res) {
  const path = req.url.split('?')[0].slice(DEMO.length), name = path === '' ? 'index.html' : path === 'result' || path.startsWith('result/') ? 'result.html' : path, f = ['GET', 'HEAD'].includes(req.method) && Object.hasOwn(site.files, name) ? site.files[name] : null; if (!f) { res.writeHead(404, {...SAFE, 'Content-Type': 'text/plain'}); return res.end('Not found'); }
  let body = gunzipSync(f.body ??= Buffer.from(f.gzip, 'base64')); if (name.endsWith('.html')) body = Buffer.from(body.toString('utf8').replace(/<head>/i, () => `<head><meta name="robots" content="noindex"><script>${demoScript}</script><style>${demoStyle}</style>`));
  res.writeHead(200, {...SAFE, 'X-Robots-Tag': 'noindex', 'Content-Type': f.type, 'Cache-Control': 'no-store', 'Content-Length': body.length}); res.end(req.method === 'HEAD' ? undefined : body);
}
http.createServer(async (req, res) => {
  try {
    if (req.url === '/health') { await start(); await pool.query('select 1'); res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}); return res.end(JSON.stringify({ok: true, node: process.version, build: site.build, backup: backups.last, restored: backups.restored, gmail: letters})); }
    if (req.url.startsWith(PREFIX)) { await start(); return void await service(req, res); }
    if (req.url.startsWith('/demo/__smss/')) { const d = await openDemo(); if (!d) { res.writeHead(503, {'Content-Type': 'application/json'}); return res.end('{"error":{"code":"unavailable","message":"Demo unavailable"}}'); } return void await d(req, res); }
    page(req, res);
  } catch (e) { log(e); if (!res.headersSent) { res.writeHead(503, {'Content-Type': 'application/json'}); res.end('{"error":{"code":"unavailable","message":"Server unavailable"}}'); } }
}).listen(process.env.PORT || 3000);

