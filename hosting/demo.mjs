// "Try Free Demo": every visitor gets a private copy of an invented school in a separate database, removed after 24 hours.
// The visitor's key lives only in their own browser, so nobody can be sent into someone else's copy.
// The Online Result link carries only the copy's public name (view): with it a student or parent, on any phone, reads what the Rules show without a login, never more.
import crypto from 'node:crypto'; import {AsyncLocalStorage} from 'node:async_hooks'; import {fail} from './values.mjs';
export const DEMO = '/demo/', KEEP = 86400000, LOGIN = {school: '999999999', password: 'Demo@2083', emails: {school_admin: 'admin@demo.invalid', teacher: 'teacher@demo.invalid', viewer: 'viewer@demo.invalid'}};
const MOST_RECORDS = 5000, MOST_BYTES = 15000000, here = new AsyncLocalStorage(), ns = () => here.getStore() ?? (() => { throw Error('outside a demo'); })();
const idOf = key => crypto.createHash('sha256').update(key).digest('hex').slice(0, 32);
export const demoStorage = (inner, size = null) => ({transaction: async (readOnly, work) => { const full = !readOnly && size ? await size(ns()) : null; const pre = `trials/${ns()}/`, cut = p => p.slice(pre.length); return inner.transaction(readOnly, tx => work({
  async read(paths) { const m = await tx.read(paths.map(p => pre + p)); return new Map([...m].map(([p, d]) => [cut(p), d && {...d, path: cut(p)}])); },
  async list(collection, q) { return (await tx.list(pre + collection, q)).map(d => ({...d, path: cut(d.path)})); },
  async write(after) { if (full && (full.records + after.size > MOST_RECORDS || full.bytes > MOST_BYTES)) throw fail('resource-exhausted', 'Demo is full'); await tx.write(new Map([...after].map(([p, d]) => [pre + p, d]))); },
})); }});
export function demoAccounts(inner) {
  const add = v => ns() + ':' + v, cut = v => v.slice(33), out = a => a && {...a, uid: cut(a.uid), email: cut(a.email)};
  return {addAccount: a => inner.addAccount({...a, uid: add(a.uid), email: add(a.email)}), byEmail: async e => out(await inner.byEmail(add(e))), byUid: async u => out(await inner.byUid(add(u))),
    addSession: s => inner.addSession({...s, id: add(s.id), uid: add(s.uid), expires: Math.min(s.expires, Date.now() + KEEP)}), session: async id => { const s = await inner.session(add(id)); return s && {...s, uid: cut(s.uid)}; },
    endSession: id => inner.endSession(add(id)), takeSession: id => inner.takeSession(add(id)), setPassword: (u, p) => inner.setPassword(add(u), p), endAll: u => inner.endAll(add(u))};
}
// store: {open(id, expires), active(id), count(), clean()} keeps the list of open copies.
export function createDemo({store, template, backend, accounts, service, now = Date.now}) {
  const starts = new Map(); let hashes;
  const boss = {unrestricted: true, auth: null};
  async function start(from) {
    const t = now(), l = (starts.get(from) ?? []).filter(x => x > t - 3600000); if (l.length >= 30) throw fail('resource-exhausted', 'Too many demos'); l.push(t); if (starts.size > 5000) starts.clear(); starts.set(from, l);
    await store.clean(); if (await store.count() >= 300) throw fail('resource-exhausted', 'Too many demos');
    const key = crypto.randomBytes(32).toString('base64url'), id = idOf(key), expires = t + KEEP; await store.open(id, expires); // listed first, so even a half-made copy is removed later
    await here.run(id, async () => {
      for (let i = 0; i < template.records.length; i += 500) await backend.commit(boss, template.records.slice(i, i + 500).map(r => ({op: 'set', path: r.path, data: r.data, expect: null})));
      for (const a of template.accounts) await accounts.create({uid: a.uid, email: a.email, displayName: a.displayName, ...(hashes?.[a.uid] ? {passwordHash: hashes[a.uid]} : {password: LOGIN.password})}).then(x => { (hashes ??= {})[a.uid] = x.password; });
    });
    return {key, expires, view: id};
  }
  return async function handle(req, res) { // the address still begins with /demo
    const reply = (status, v) => { res.writeHead(status, {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}); res.end(JSON.stringify(v)); }, from = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || req.socket?.remoteAddress || '-';
    if (req.url === '/demo/__smss/demo:start') { if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) return reply(400, {error: {code: 'invalid-argument', message: 'POST JSON expected'}}); req.resume(); try { return reply(200, await start(from)); } catch (e) { if (e?.name !== 'FirebaseError') throw e; return reply(429, {error: {code: e.code, message: e.message}}); } }
    const key = req.headers['x-smss-demo'], view = req.headers['x-smss-demo-view'], looks = key === undefined && /^[0-9a-f]{32}$/.test(view ?? ''); if (looks && (req.headers.authorization !== undefined || !['/demo/__smss/get', '/demo/__smss/batch'].includes(req.url))) return reply(403, {error: {code: 'permission-denied', message: 'Only the published result'}});
    const id = looks ? view : /^[\w-]{43}$/.test(key ?? '') ? idOf(key) : null; if (!id || !await store.active(id)) return reply(401, {error: {code: 'demo/ended', message: 'Demo ended'}});
    req.url = req.url.slice(DEMO.length - 1); return here.run(id, () => service(req, res));
  };
}
export const demoSchema = 'create table if not exists smss_demo(id text primary key, expires bigint not null)';
export function pgDemoStore(pool) {
  const end = id => [`trials/${id}/`, `trials/${id}0`]; // "0" is the character after "/"
  return {
    async open(id, expires) { await pool.query('insert into smss_demo values($1, $2)', [id, expires]); }, async count() { return Number((await pool.query('select count(*) n from smss_demo')).rows[0].n); },
    async active(id) { return (await pool.query('select 1 from smss_demo where id = $1 and expires > $2', [id, Date.now()])).rowCount === 1; },
    async size(id) { const r = (await pool.query('select count(*) n, coalesce(sum(pg_column_size(data)), 0) b from smss_records where path >= $1 and path < $2', end(id))).rows[0]; return {records: Number(r.n), bytes: Number(r.b)}; },
    async clean(t = Date.now()) { // a minute after the end, so a save still on its way is removed too
      const gone = (await pool.query('select id from smss_demo where expires <= $1', [t - 60000])).rows.map(r => r.id);
      for (const id of gone) { await pool.query('delete from smss_records where path >= $1 and path < $2', end(id)); await pool.query('delete from smss_accounts where uid like $1', [id + ':%']); await pool.query('delete from smss_sessions where uid like $1', [id + ':%']); await pool.query('delete from smss_demo where id = $1', [id]); } return gone.length;
    },
  };
}
// Runs in every demo page before anything else: separate storage on the device, the key, the login and the strip on top.
export const demoScript = `(()=>{const L=${JSON.stringify(LOGIN)},P='demo:',S=Storage.prototype,D=Object.getOwnPropertyDescriptor(S,'length'),G=S.getItem,W=S.setItem,R=S.removeItem,K=S.key,own=s=>{const o=[];for(let i=0,n=D.get.call(s);i<n;i++){const k=K.call(s,i);if(k.startsWith(P))o.push(k.slice(P.length))}return o};
S.getItem=function(k){return G.call(this,P+k)};S.setItem=function(k,v){W.call(this,P+k,v)};S.removeItem=function(k){R.call(this,P+k)};S.key=function(i){return own(this)[i]??null};S.clear=function(){for(const k of own(this))R.call(this,P+k)};Object.defineProperty(S,'length',{configurable:true,get(){return own(this).length}});
try{Object.defineProperty(navigator,'serviceWorker',{value:undefined,configurable:true})}catch{}
const drop=()=>{localStorage.clear();sessionStorage.clear()},begin=()=>{drop();window.top.location.replace('/demo/start')};let live=null;try{live=JSON.parse(localStorage.getItem('open'))}catch{}
if(/^\\/demo\\/result\\//.test(location.pathname)&&new URLSearchParams(location.search).get('view')){const strip=t=>{const b=document.getElementById('demoStrip')||document.createElement('div');b.id='demoStrip';b.innerHTML='<b>Free Demo</b><span></span>';b.lastChild.textContent=t;document.body.prepend(b)};window.__smssDemoEnded=()=>strip('यो Demo को २४ घण्टा सकियो, नतिजा हटिसक्यो।');addEventListener('DOMContentLoaded',()=>strip('बनावटी नतिजा · 24 घण्टामा आफैं हट्छ'));return}
window.__smssDemoEnded=begin;if(!(live&&live.expires>Date.now()+60000)){document.documentElement.style.visibility='hidden';begin();return}
if(window.top!==window)return;const home=/^\\/demo\\/(index\\.html)?$/.test(location.pathname),role=()=>sessionStorage.getItem('role')||'school_admin',go=r=>{const o=localStorage.getItem('open');drop();localStorage.setItem('open',o);sessionStorage.setItem('role',r);location.assign('/demo/')};
addEventListener('DOMContentLoaded',()=>{const b=document.createElement('div');b.id='demoStrip';b.innerHTML='<b>Free Demo</b><span>बनावटी data · 24 घण्टामा आफैं हट्छ</span><select aria-label="Demo role"><option value="school_admin">School Admin</option><option value="teacher">Teacher</option><option value="viewer">Viewer</option></select><button type="button">Start Again</button><a href="/school-registration">School Registration</a><a href="/">Exit</a>';document.body.prepend(b);const s=b.querySelector('select');s.value=role();s.onchange=()=>go(s.value);b.querySelector('button').onclick=()=>{if(confirm('Demo सुरुदेखि चलाउने हो? यसमा राखेको data हट्छ।'))begin()};
if(!home)return;const $=i=>document.getElementById(i);let n=0;const w=setInterval(()=>{if(document.body.classList.contains('verified-school')||n++>150)return clearInterval(w);const l=$('dashboardLogin');if(!l||l.disabled||/connecting|wait/i.test(l.textContent))return;clearInterval(w);$('dashboardSchool').value=L.school;$('dashboardEmail').value=L.emails[role()];$('dashboardPassword').value=L.password;$('dashboardLoginForm').requestSubmit()},100);
let typed=false;$('dashboardLoginForm').addEventListener('input',()=>{typed=true});setInterval(()=>{if(document.body.classList.contains('verified-school')){typed=false;return}const e=$('dashboardEmail'),p=$('dashboardPassword');if(typed||p.value||e.value&&!Object.values(L.emails).includes(e.value))return;$('dashboardSchool').value=L.school;e.value=e.value||L.emails[role()];p.value=L.password},500)})})();`;
export const START_PAGE = `<!doctype html><html lang="ne"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>Free Demo | SMSS Exam Portal</title><style>body{font:17px/1.6 system-ui,sans-serif;background:#eaf2ff;color:#17223b;margin:0;padding:18vh 20px;text-align:center}h1{font-size:22px}a{color:#1b4fbf}</style></head><body><main><h1>Demo विद्यालय तयार हुँदैछ…</h1><p id="m" role="status">केही सेकेन्ड पर्खनुहोस्।</p><p><a href="/">Login page मा जानुहोस्</a></p></main><script>
fetch('/demo/__smss/demo:start',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(async r=>{const v=await r.json();if(!r.ok)throw r.status;for(const s of [localStorage,sessionStorage])for(const k of Object.keys(s))if(k.startsWith('demo:'))s.removeItem(k);localStorage.setItem('demo:open',JSON.stringify(v));location.replace('/demo/')}).catch(s=>{document.querySelector('h1').textContent='Demo खुलेन';document.getElementById('m').textContent=s===429?'अहिले धेरै जनाले Demo चलाइरहेका छन्। केही समयपछि प्रयास गर्नुहोस्।':'Internet जाँचेर फेरि खोल्नुहोस्।'});
</script></body></html>`;
export const demoStyle = '#demoStrip{position:relative;z-index:50;display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:8px 12px;background:#7a3e00;color:#fff;font:14px/1.4 system-ui,sans-serif}#demoStrip a{color:#fff;padding:8px 2px}@media(max-width:700px){#demoStrip select{font-size:16px!important}}#demoStrip select,#demoStrip button{font:inherit;min-height:40px;padding:4px 10px;border-radius:8px;border:1px solid #fff;background:#fff;color:#3b1e00}#tryFreeDemo,#registerSchool,.super-login,#installBanner,a[href="./admin.html"]{display:none!important}@media print{#demoStrip{display:none}}';
