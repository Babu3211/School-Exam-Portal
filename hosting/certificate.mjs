// After the owner's DNS change: ask for the certificate of the real address and wait until it opens securely.
import https from 'node:https'; import {resolve4} from 'node:dns/promises'; import {uapi, clean, host} from './cpanel.mjs';
const SITE = 'smss.babukrishnakhanal.com.np', wait = s => new Promise(r => setTimeout(r, s * 1000)), get = p => new Promise(done => { const q = https.get({host: SITE, path: p, agent: false, timeout: 20000}, r => { let b = ''; r.setEncoding('utf8'); r.on('data', x => b += x); r.on('end', () => done({s: r.statusCode, b})); }); q.on('timeout', () => q.destroy(Object.assign(Error(), {code: 'TIMEOUT'}))); q.on('error', e => done({s: 0, b: String(e.code)})); });
const good = r => r.s === 200 && /"ok":true/.test(r.b);
try {
  const [server] = await resolve4(host); let at = []; for (let i = 0; i < 40; i++) { at = await resolve4(SITE).catch(() => []); if (at.length === 1 && at[0] === server) break; await wait(10); } if (at[0] !== server) throw Error('The address does not point to the hosting yet'); console.log('OK   address points to the hosting');
  let r = await get('/health'); for (let i = 0; i < 40 && !good(r); i++) { if (i % 8 === 0) await uapi('SSL/start_autossl_check').then(() => console.log('OK   certificate requested')).catch(e => console.log('certificate request: ' + clean(e.message))); await wait(15); r = await get('/health'); }
  console.log(`${good(r) ? 'OK  ' : 'FAIL'} https://${SITE}: ${r.s || r.b}`); if (!good(r)) { process.exitCode = 1; const p = await uapi('SSL/get_autossl_problems').catch(() => []); for (const x of [p].flat()) if (x?.domain === SITE) console.log('certificate problem: ' + clean(x.problem)); }
  else for (const p of ['/', '/admin.html', '/result', '/grade-sheet.html']) console.log(`${p}: HTTP ${(await get(p)).s}`);
} catch (e) { console.log('FAIL ' + clean(e.message)); process.exitCode = 1; }
