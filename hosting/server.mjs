// The program that runs on the hosting: V47's own pages, plus the database and login service.
import http from 'node:http'; import {readFileSync} from 'node:fs'; import {join} from 'node:path'; import {gunzipSync} from 'node:zlib'; import pg from 'pg';
import {createBackend} from './backend.mjs'; import {createAccounts} from './accounts.mjs'; import {createService} from './service.mjs'; import {pgStorage, pgAccounts, prepareDatabase} from './pg-storage.mjs'; import {PREFIX} from './transport.mjs'; import {startBackups} from './backup.mjs'; import {mailer, RESET_PAGE} from './mail.mjs'; import {seedInventedSchools} from './seed-test.mjs';
const home = process.env.SMSS_HOME || __dirname /* the packed file is CommonJS; the web server starts it through a loader */, read = n => readFileSync(join(home, n)), config = JSON.parse(read('config.json'));
const site = JSON.parse(gunzipSync(read('site.json.gz'))); // {rules, redirects, rewrites, files: {name: {type, tag, gzip}}}
const pool = new pg.Pool({...config.db, max: 6, connectionTimeoutMillis: 10000, idleTimeoutMillis: 60000, statement_timeout: 30000}); pool.on('error', () => {});
const log = e => console.error(new Date().toISOString(), 'error', e?.code ?? '', e?.name ?? ''); // never request data
const backend = createBackend({rules: site.rules, storage: pgStorage(pool)}), accounts = createAccounts({store: pgAccounts(pool), firebaseHashParameters: config.firebaseHash ?? null, sendReset: config.mail ? mailer({...config.mail, log}) : null}), service = createService({backend, accounts, log});
let ready; const start = () => ready ??= prepareDatabase(pool).then(() => config.inventedData ? seedInventedSchools({backend, accounts, passwords: config.inventedData}) : null).catch(e => { ready = null; throw e; });
let backups = {last: null, restored: null}; start().then(() => { backups = startBackups({pool, dir: join(home, 'backups'), home, log}); }).catch(log);
const SAFE = {'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', 'Strict-Transport-Security': 'max-age=31536000', ...(config.inventedData ? {'X-Robots-Tag': 'noindex'} : {})};
function page(req, res) {
  const path = req.url.split('?')[0], to = site.redirects[path]; if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, SAFE); return res.end(); }
  if (to) { res.writeHead(302, {...SAFE, Location: to}); return res.end(); }
  let name = path === '/' ? 'index.html' : path.slice(1); if (path === '/result' || path.startsWith('/result/')) name = 'result.html';
  if (path === '/reset-password') { res.writeHead(200, {...SAFE, 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store'}); return res.end(RESET_PAGE); }
  const versioned = /^v\/([\w-]{1,40})\/(.+)$/.exec(name); if (versioned) name = versioned[2]; const keep = versioned?.[1] === site.build;
  const f = Object.hasOwn(site.files, name) ? site.files[name] : null; if (!f) { res.writeHead(404, {...SAFE, 'Content-Type': 'text/plain'}); return res.end('Not found'); }
  const h = {...SAFE, 'Content-Type': f.type, 'Cache-Control': keep ? 'public, max-age=31536000, immutable' : versioned ? 'no-store' : 'no-cache', ETag: f.tag, Vary: 'Accept-Encoding'};
  if (req.headers['if-none-match'] === f.tag) { res.writeHead(304, h); return res.end(); }
  f.body ??= Buffer.from(f.gzip, 'base64'); const zip = /\bgzip\b/.test(req.headers['accept-encoding'] ?? ''), body = zip ? f.body : gunzipSync(f.body); if (zip) h['Content-Encoding'] = 'gzip';
  res.writeHead(200, {...h, 'Content-Length': body.length}); res.end(req.method === 'HEAD' ? undefined : body);
}
http.createServer(async (req, res) => {
  try {
    if (req.url === '/health') { await start(); await pool.query('select 1'); res.writeHead(200, {'Content-Type': 'application/json', 'Cache-Control': 'no-store'}); return res.end(JSON.stringify({ok: true, node: process.version, build: site.build, backup: backups.last, restored: backups.restored})); }
    if (req.url.startsWith(PREFIX)) { await start(); return void await service(req, res); }
    page(req, res);
  } catch (e) { log(e); if (!res.headersSent) { res.writeHead(503, {'Content-Type': 'application/json'}); res.end('{"error":{"code":"unavailable","message":"Server unavailable"}}'); } }
}).listen(process.env.PORT || 3000);
