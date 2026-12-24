// Joins test.babukrishnakhanal.com.np to the fake-data test folder on the test hosting and asks for its certificate.
// Changes nothing else. Logs are public: no account names or addresses are printed.
import https from 'node:https'; import {resolve4} from 'node:dns/promises';
const NAME = 'test.babukrishnakhanal.com.np', WEB = 'public_html/smss_test_web';
const [host, user, token] = ['CPANEL_HOST', 'CPANEL_USER', 'CPANEL_TOKEN'].map(k => (process.env[k] ?? '').trim()), secrets = [host, user, token], auth = {Authorization: `cpanel ${user}:${token}`};
const clean = s => { let t = String(s ?? ''); for (const x of secrets) if (x) t = t.replaceAll(x, '***'); return t.replace(/\b\d{1,3}(\.\d{1,3}){3}\b/g, '***').replace(/\/home\S*/g, '***').slice(0, 400); };
async function uapi(call, params = {}) { const r = await fetch(`https://${host}:2083/execute/${call}`, {method: 'POST', headers: auth, body: new URLSearchParams(params), redirect: 'error', signal: AbortSignal.timeout(120000)}); if (!r.ok) throw Error(`${call}: HTTP ${r.status}`); const b = await r.json(); if (Number(b.status) !== 1) throw Error(`${call}: ${(b.errors ?? []).join('; ')}`); return b.data; }
async function addDomain() { // cPanel adds extra domains only through its older API
  const r = await fetch(`https://${host}:2083/json-api/cpanel`, {method: 'POST', headers: auth, body: new URLSearchParams({cpanel_jsonapi_apiversion: '2', cpanel_jsonapi_module: 'AddonDomain', cpanel_jsonapi_func: 'addaddondomain', newdomain: NAME, subdomain: 'smsstestaddr', dir: WEB, ftp_is_optional: '1'}), signal: AbortSignal.timeout(120000)}), b = (await r.json()).cpanelresult ?? {}; const d = [b.data].flat()[0] ?? {};
  if (Number(d.result) !== 1) throw Error(b.error ?? d.reason ?? 'not added');
}
const listed = d => [...(d.addon_domains ?? []), ...(d.sub_domains ?? []), ...(d.parked_domains ?? []), d.main_domain].includes(NAME);
const open = () => new Promise(done => { const q = https.get({host: NAME, path: '/health', agent: false, timeout: 20000}, r => { let b = ''; r.setEncoding('utf8'); r.on('data', x => b += x); r.on('end', () => done(`HTTP ${r.statusCode} ${/"ok":true/.test(b) ? 'portal answers, certificate valid' : 'not the portal'}`)); }); q.on('timeout', () => q.destroy(Object.assign(Error(), {code: 'TIMEOUT'}))); q.on('error', e => done(String(e.code ?? 'error'))); });
try {
  const [a, b] = await Promise.all([resolve4(NAME).catch(() => []), resolve4(host)]); console.log(`DNS: ${a.length ? a.some(x => b.includes(x)) ? 'points to the hosting' : 'points elsewhere' : 'not visible yet'}`);
  const d = await uapi('DomainInfo/list_domains'); secrets.push(d.main_domain); console.log('address already on hosting:', listed(d) ? 'yes' : 'no');
  const root = 'babukrishnakhanal.com.np', guess = [root, 'banukrishnakhanal.com.np', 'www.' + root, 'smss.' + root, 'babukrishnakhanal.com', 'babukrishnakhanal.np'].find(x => x === d.main_domain);
  console.log('main domain correct:', guess === root ? 'yes' : `no, another name (${d.main_domain.length} letters, ends .${d.main_domain.split('.').slice(1).join('.').replace(/[^.]{8,}/g, '…')}, contains krishna: ${/krishna/.test(d.main_domain)})`);
  for (const u of await uapi('ResourceUsage/get_usages')) if (/domain|alias|park|addon/i.test(u.id)) console.log(`limit ${u.id}: used ${Number(u.usage)}, allowed ${u.maximum === null ? 'unlimited' : Number(u.maximum)}`);
  if (!listed(d) && d.main_domain === root) { await uapi('SubDomain/addsubdomain', {domain: 'test', rootdomain: root, dir: WEB}); console.log('OK   address added'); }
  else if (!listed(d)) throw Error('This account cannot take the test address yet');
  const now = await uapi('DomainInfo/domains_data', {format: 'list'}), row = [now].flat().find(x => x.domain === NAME || String(x.serveralias ?? '').split(' ').includes(NAME)); console.log('folder is the test folder:', String(row?.documentroot ?? '').endsWith('/' + WEB) ? 'yes' : 'no');
  let s = await open(); console.log('https now: ' + s);
  if (!/certificate valid/.test(s)) { try { await uapi('SSL/start_autossl_check'); console.log('OK   certificate requested'); } catch (e) { console.log('certificate request: ' + clean(e.message)); }
    for (let i = 0; i < 24 && !/certificate valid/.test(s); i++) { await new Promise(r => setTimeout(r, 15000)); s = await open(); } console.log('https after waiting: ' + s);
    if (!/certificate valid/.test(s)) for (const p of [await uapi('SSL/get_autossl_problems').catch(() => [])].flat().slice(0, 4)) if (p?.domain === NAME) console.log('certificate problem: ' + clean(p.problem)); }
} catch (e) { console.log('FAIL ' + clean(e.message)); process.exitCode = 1; }
