// HTTP door for the browser: POST /__smss/<name>. No cookies, so no cross-site form can act for a user.
import {gzip} from 'node:zlib'; import {fail} from './values.mjs'; import {PREFIX} from './transport.mjs';
const STATUS = {'permission-denied': 403, unauthenticated: 401, 'not-found': 404, aborted: 409, 'resource-exhausted': 429, 'auth/too-many-requests': 429};
async function read(req) { let n = 0; const parts = []; for await (const p of req) { n += p.length; if (n > 12000000) throw fail('invalid-argument', 'Request too large'); parts.push(p); } let v; try { v = JSON.parse(Buffer.concat(parts).toString('utf8')); } catch {} if (!v || typeof v !== 'object' || Array.isArray(v)) throw fail('invalid-argument', 'JSON expected'); return v; }
export function createService({backend, accounts, log = () => {}, latestBackup = null, more = {}}) {
  const problem = e => { const known = e?.name === 'FirebaseError'; if (!known) log(e); return known ? {code: e.code, message: e.message} : {code: 'unavailable', message: 'Server unavailable'}; };
  // Several reads in one request: each passes the Rules by itself and is answered by itself. Four at a time, so one person cannot fill the database's connections.
  async function together(user, reads) {
    if (!Array.isArray(reads) || !reads.length || reads.length > 60) throw fail('invalid-argument', 'Invalid batch'); const answers = []; let next = 0;
    const one = async r => { const [op, b] = Array.isArray(r) ? r : []; if (!['get', 'query', 'count'].includes(op) || !b || typeof b !== 'object') throw fail('invalid-argument', 'Only reads travel together'); return op === 'get' ? backend.get(user, b.paths) : backend.query(user, b.query, op === 'count'); };
    await Promise.all(Array.from({length: 4}, async () => { while (next < reads.length) { const i = next++; try { answers[i] = {ok: await one(reads[i])}; } catch (e) { answers[i] = {error: problem(e)}; } } })); return {answers};
  }
  return async function handle(req, res) { // true when the request was ours
    const path = req.url.split('?')[0]; if (!path.startsWith(PREFIX)) return false;
    const reply = (status, v) => { if (res.headersSent) return; const b = JSON.stringify(v), h = {'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}, plain = () => { res.writeHead(status, h); res.end(b); };
      if (b.length < 1000 || !/\bgzip\b/.test(req.headers['accept-encoding'] ?? '')) return plain(); // longer answers travel about ten times smaller
      gzip(b, {level: 5}, (e, z) => { if (res.headersSent || res.destroyed) return; if (e) return plain(); res.writeHead(status, {...h, 'Content-Encoding': 'gzip', Vary: 'Accept-Encoding', 'Content-Length': z.length}); res.end(z); }); };
    try {
      if (req.method !== 'POST' || !/^application\/json\b/.test(req.headers['content-type'] ?? '')) throw fail('invalid-argument', 'POST JSON expected');
      const name = path.slice(PREFIX.length), head = req.headers.authorization, token = head === undefined ? null : /^Bearer (.+)$/.exec(head)?.[1] ?? '', from = String(req.headers['x-forwarded-for'] ?? '').split(',').at(-1).trim() || req.socket?.remoteAddress || '-', b = await read(req);
      const user = async () => { const a = await accounts.user(token); return {auth: a ? {uid: a.uid, token: {sub: a.uid, email: a.email, email_verified: a.emailVerified === true}} : null}; };
      let out;
      if (name === 'get') out = await backend.get(await user(), b.paths);
      else if (name === 'query' || name === 'count') out = await backend.query(await user(), b.query, name === 'count');
      else if (name === 'batch') out = await together(await user(), b.reads);
      else if (name === 'commit') out = await backend.commit(await user(), b.writes);
      else if (name === 'accounts:signInWithPassword') out = await accounts.signIn(b.email, b.password, from);
      else if (name === 'accounts:signUp') out = await accounts.signUp(b.email, b.password, from);
      else if (name === 'accounts:lookup') { const a = await accounts.user(token); if (!a) throw fail('unauthenticated', 'Login required'); out = accounts.view(a); }
      else if (name === 'accounts:signOut') { if (token) await accounts.signOut(token); out = {}; }
      else if (name === 'accounts:sendOobCode') { await accounts.reset(b.email, from); out = {}; }
      else if (name === 'backup:latest') { const a = await accounts.user(token), f = a && latestBackup ? await latestBackup(a.uid) : null; if (!f) throw fail('permission-denied', 'Super Admin only'); res.writeHead(200, {'Content-Type': 'application/octet-stream', 'Content-Length': f.body.length, 'Content-Disposition': `attachment; filename="${f.name}"`, 'X-File-Name': f.name, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff'}); res.end(f.body); return true; }
      else if (name === 'accounts:resetPassword') { await accounts.finishReset(b.code, b.password, from); out = {}; }
      else if (Object.hasOwn(more, name)) out = await more[name]({body: b, from, user: () => accounts.user(token)});
      else throw fail('not-found', 'Unknown request');
      reply(200, out);
    } catch (e) { reply(e?.name === 'FirebaseError' ? STATUS[e.code] ?? 400 : 503, {error: problem(e)}); }
    return true;
  };
}
