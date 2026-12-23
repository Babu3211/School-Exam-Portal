// Short single bursts of invented results against our own test app; stops when a round has over 5% errors.
import https from 'node:https'; import {endpoint} from './check.mjs';
const [host, user, token] = ['CPANEL_HOST', 'CPANEL_USER', 'CPANEL_TOKEN'].map(k => (process.env[k] ?? '').trim());
const d = (await (await fetch(endpoint(host, 'DomainInfo/list_domains'), {headers: {Authorization: `cpanel ${user}:${token}`}})).json()).data;
const name = `smss-test.${d.main_domain}`;
const ask = p => new Promise(done => { const t = performance.now(), end = (status, ok) => done({status, ok, ms: performance.now() - t});
  const q = https.request({host, servername: name, path: p, headers: {Host: name}, rejectUnauthorized: false, agent: false, timeout: 30000}, r => { let b = ''; r.on('data', x => b += x); r.on('end', () => end(r.statusCode, r.statusCode === 200)); r.on('error', () => end('cut', false)); });
  q.on('timeout', () => q.destroy(Object.assign(Error(), {code: 'TIMEOUT'}))); q.on('error', e => end(e.code ?? 'error', false)); q.end(); });
const code = i => '/api/result?code=TEST-' + String(i % 300 + 1).padStart(3, '0'), wait = s => new Promise(r => setTimeout(r, s * 1000));
for (const p of ['/config.json', '/app.js', '/.htaccess', '/../config.json']) console.log(`private file ${p}: HTTP ${(await ask(p)).status}`);
await ask('/health');
for (const n of [1, 25, 100, 300]) {
  let bad = 0, all = 0;
  for (let round = 1; round <= 3; round++) {
    const t = performance.now(), r = await Promise.all(Array.from({length: n}, (_, i) => ask(code(i)))), total = performance.now() - t;
    const ms = r.map(x => x.ms).sort((a, b) => a - b), at = q => (ms[Math.min(ms.length - 1, Math.floor(ms.length * q))] / 1000).toFixed(2), errors = {};
    for (const x of r) if (!x.ok) errors[x.status] = (errors[x.status] ?? 0) + 1;
    all += n; bad += r.filter(x => !x.ok).length;
    console.log(`together=${n} round=${round} ok=${r.filter(x => x.ok).length}/${n} middle=${at(.5)}s slow5%=${at(.95)}s slowest=${at(1)}s all-done=${(total / 1000).toFixed(2)}s errors=${JSON.stringify(errors)}`);
    await wait(5);
  }
  if (bad / all > .05) { console.log('stopped: too many errors at ' + n); break; }
}
const u = (await (await fetch(endpoint(host, 'ResourceUsage/get_usages'), {headers: {Authorization: `cpanel ${user}:${token}`}})).json()).data;
for (const x of u ?? []) if (['lvecpu', 'lveep', 'lvememphy', 'lvenproc'].includes(x.id)) console.log(`${x.id}: ${Number(x.usage)} of ${Number(x.maximum)}`);
