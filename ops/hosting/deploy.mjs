// Places the fake-data test app on the test hosting through cPanel's own API.
// Creates only things named smss_test*. Public logs: no names, addresses or secrets are printed.
import crypto from 'node:crypto'; import fs from 'node:fs'; import https from 'node:https'; import {endpoint} from './check.mjs';
const [host, user, token] = ['CPANEL_HOST', 'CPANEL_USER', 'CPANEL_TOKEN'].map(k => (process.env[k] ?? '').trim());
const secrets = [host, user, token];
const clean = s => { let t = String(s ?? ''); for (const x of secrets) if (x) t = t.replaceAll(x, '***'); return t.replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '***').slice(0, 300); };
const auth = {Authorization: `cpanel ${user}:${token}`};
async function uapi(call, params = {}) {
  const r = await fetch(endpoint(host, call), {method: 'POST', headers: auth, body: new URLSearchParams(params), redirect: 'error', signal: AbortSignal.timeout(60000)});
  if (!r.ok) throw Error(`${call}: HTTP ${r.status}`);
  const b = await r.json(); if (Number(b.status) !== 1) throw Error(`${call}: ${clean((b.errors ?? []).join('; '))}`);
  return b.data;
}
async function mkdir(name) { // folder creation exists only in cPanel's older API
  const q = new URLSearchParams({cpanel_jsonapi_apiversion: '2', cpanel_jsonapi_module: 'Fileman', cpanel_jsonapi_func: 'mkdir', path: '/', name});
  const r = await fetch(`https://${host}:2083/json-api/cpanel`, {method: 'POST', headers: auth, body: q, redirect: 'error', signal: AbortSignal.timeout(30000)});
  const b = await r.json(); if (b.cpanelresult?.error) throw Error('mkdir: ' + clean(b.cpanelresult.error));
}
const step = async (name, f) => { try { const v = await f(); console.log('OK   ' + name); return v; } catch (e) { console.log(`FAIL ${name}: ${clean(e.message)}`); throw Error('stopped'); } };
const APP = 'smss_test_app', SUB = 'smss-test';
try {
  const d = await step('read domains', () => uapi('DomainInfo/list_domains')); secrets.push(d.main_domain);
  const domain = `${SUB}.${d.main_domain}`;
  const dirs = (await step('read folders', () => uapi('Fileman/list_files', {dir: '/', types: 'dir'}))).map(x => x.file);
  if (!dirs.includes(APP)) await step('create app folder', () => mkdir(APP));
  if (!d.sub_domains.includes(domain)) await step('create test subdomain on the hosting', () => uapi('SubDomain/addsubdomain', {domain: SUB, rootdomain: d.main_domain, dir: 'smss_test_web'}));
  const {prefix} = await step('read database rules', () => uapi('Postgresql/get_restrictions')); const name = `${prefix ?? ''}smsstest`, dbUser = name + '_u'; // cPanel refuses a user named like a database
  const password = crypto.randomBytes(24).toString('hex'); secrets.push(password);
  const dbs = JSON.stringify(await uapi('Postgresql/list_databases')), users = JSON.stringify(await uapi('Postgresql/list_users'));
  if (!dbs.includes(`"${name}"`)) await step('create test database', () => uapi('Postgresql/create_database', {name}));
  if (users.includes(`"${dbUser}"`)) await step('renew database password', () => uapi('Postgresql/set_password', {user: dbUser, password}));
  else await step('create database user', () => uapi('Postgresql/create_user', {name: dbUser, password}));
  await step('give access to test database', () => uapi('Postgresql/grant_all_privileges', {user: dbUser, database: name}));
  const loginPassword = crypto.randomBytes(6).toString('hex'); secrets.push(loginPassword);
  const files = {'app.js': fs.readFileSync('dist/app.js', 'utf8'), 'page.html': fs.readFileSync('ops/hosting/app/page.html', 'utf8'), 'package.json': '{"name":"smss-test","private":true,"main":"app.js"}',
    'config.json': JSON.stringify({db: {host: '127.0.0.1', port: 5432, user: dbUser, password, database: name}, sessionSecret: crypto.randomBytes(32).toString('hex'), loginPassword}, null, 1)};
  for (const [file, content] of Object.entries(files)) await step('upload ' + file, () => uapi('Fileman/save_file_content', {dir: APP, file, content, from_charset: 'UTF-8', to_charset: 'UTF-8'}));
  // Application Manager has no Node.js here; the plan's Node.js is CloudLinux's (Setup Node.js App).
  // Remove our own earlier registration and use the same web server settings that tool writes.
  const apps = await step('read apps', () => uapi('PassengerApps/list_applications'));
  if (apps?.smss_test) await step('remove our earlier app registration', () => uapi('PassengerApps/unregister_application', {name: 'smss_test'}));
  const home = (await step('read home folder', () => uapi('Variables/get_user_information', {name: 'home'}))).home; if (!/^\/[\w/-]+$/.test(home)) throw Error('home folder not readable'); secrets.push(home);
  // No DNS points here yet, so ask the hosting server directly for this name. Only a health read with no login is sent.
  const ask = p => new Promise(done => { const q = https.request({host, servername: domain, path: p, headers: {Host: domain}, rejectUnauthorized: false, timeout: 30000}, r => { let b = ''; r.on('data', x => b += x); r.on('end', () => done({status: r.statusCode, body: b, server: r.headers.server})); }); q.on('timeout', () => q.destroy(Error('timeout'))); q.on('error', e => done({status: 0, body: e.code ?? 'timeout'})); q.end(); });
  let h;
  for (const v of ['22', '20', '24', '18']) {
    await step(`try Node.js ${v}`, () => uapi('Fileman/save_file_content', {dir: 'public_html/smss_test_web', file: '.htaccess', from_charset: 'UTF-8', to_charset: 'UTF-8',
      content: `PassengerAppRoot "${home}/${APP}"\nPassengerBaseURI "/"\nPassengerNodejs "/opt/alt/alt-nodejs${v}/root/usr/bin/node"\nPassengerAppType node\nPassengerStartupFile app.js\n`}));
    await new Promise(r => setTimeout(r, 5000)); h = await ask('/health');
    console.log(`  Node.js ${v}: HTTP ${h.status} ${h.status ? '' : clean(h.body)}`);
    if (h.status === 200 && h.body.includes('"ok":true')) break;
  }
  console.log(`health: HTTP ${h.status} ${/^\{"ok":true,"node":"v[\d.]+"\}$/.test(h.body) ? h.body : 'not the app: ' + clean(h.body.replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()).slice(0, 160)}`);
  process.exitCode = h.status === 200 && h.body.includes('"ok":true') ? 0 : 1;
} catch (e) { if (e.message !== 'stopped') console.log('FAIL ' + clean(e.message)); process.exitCode = 1; }
