// Email and password accounts, including passwords brought over from Firebase unchanged.
import crypto from 'node:crypto'; import {promisify} from 'node:util'; import {fail} from './values.mjs';
const scrypt = promisify(crypto.scrypt), hash = t => crypto.createHash('sha256').update(t).digest('hex');
const same = (a, b) => a.length === b.length && crypto.timingSafeEqual(a, b);
async function makeHash(password) { const salt = crypto.randomBytes(16); return {kind: 'scrypt', salt: salt.toString('base64'), hash: (await scrypt(password, salt, 64, {N: 16384, r: 8, p: 1})).toString('base64')}; }
// Firebase's published method: scrypt gives a key, which encrypts the project's signer key.
export async function firebaseHash(password, salt, p) {
  const key = await scrypt(password, Buffer.concat([Buffer.from(salt, 'base64'), Buffer.from(p.saltSeparator, 'base64')]), 32, {N: 2 ** p.memCost, r: p.rounds, p: 1, maxmem: 256 * 2 ** p.memCost * p.rounds});
  const c = crypto.createCipheriv('aes-256-ctr', key, Buffer.alloc(16)); return Buffer.concat([c.update(Buffer.from(p.signerKey, 'base64')), c.final()]);
}
export function createAccounts({store, firebaseHashParameters = null, now = Date.now, sendReset = null, days = 30}) {
  const DUMMY = makeHash(crypto.randomBytes(12).toString('hex')), tries = new Map();
  const email = v => { const e = typeof v === 'string' ? v.trim().toLowerCase() : ''; if (e.length > 254 || !/^[^\s@]+@[^\s@]+$/.test(e)) throw fail('auth/invalid-email', 'Invalid email'); return e; };
  function limit(key, max, add) { const t = now(), list = (tries.get(key) ?? []).filter(x => x > t - 900000); if (add) list.push(t); if (list.length) tries.set(key, list); else tries.delete(key); if (tries.size > 20000) tries.clear(); return list.length > max; }
  async function check(password, h) {
    if (h?.kind === 'scrypt') return same(await scrypt(password, Buffer.from(h.salt, 'base64'), 64, {N: 16384, r: 8, p: 1}), Buffer.from(h.hash, 'base64'));
    if (h?.kind === 'firebase' && firebaseHashParameters) return same(await firebaseHash(password, h.salt, firebaseHashParameters), Buffer.from(h.hash, 'base64'));
    return false;
  }
  const view = a => ({uid: a.uid, email: a.email, displayName: a.displayName ?? null, emailVerified: a.emailVerified === true});
  async function open(a) { const token = crypto.randomBytes(32).toString('base64url'); await store.addSession({id: hash(token), uid: a.uid, expires: now() + days * 86400000}); return {...view(a), token}; }
  async function create({uid = crypto.randomBytes(21).toString('base64url').replace(/[-_]/g, 'x'), email: e, password, displayName = null, passwordHash = null, disabled = false, emailVerified = false}) {
    if (!passwordHash && (typeof password !== 'string' || password.length < 6 || password.length > 4096)) throw fail('auth/weak-password', 'Password should be at least 6 characters');
    const a = {uid, email: email(e), displayName, disabled, emailVerified, password: passwordHash ?? await makeHash(password)};
    if (!await store.addAccount(a)) throw fail('auth/email-already-in-use', 'Email already in use'); return a;
  }
  return {
    create, view, byEmail: e => store.byEmail(email(e)), byUid: u => store.byUid(u),
    async signIn(e, password, from) {
      const who = email(e); if (typeof password !== 'string' || !password || password.length > 4096) throw fail('auth/missing-password', 'Password required');
      if (limit(`${who}|${from}`, 9, false) || limit(who, 49, false) || limit('ip|' + from, 199, false)) throw fail('auth/too-many-requests', 'Too many attempts');
      const a = await store.byEmail(who), ok = await check(password, a?.password ?? await DUMMY);
      if (!a || !ok) { limit(`${who}|${from}`, 9, true); limit(who, 49, true); limit('ip|' + from, 199, true); throw fail('auth/invalid-credential', 'Wrong email or password'); }
      if (a.disabled) throw fail('auth/user-disabled', 'Account disabled'); return open(a);
    },
    async signUp(e, password, from) { if (limit('new|' + from, 199, true)) throw fail('auth/too-many-requests', 'Too many attempts'); return open(await create({email: e, password})); },
    async user(token) { // null for no login; an unknown or ended login is an error, never "anonymous"
      if (token === null) return null; const s = /^[\w-]{43}$/.test(token) ? await store.session(hash(token)) : null, a = s && s.expires > now() ? await store.byUid(s.uid) : null;
      if (!a || a.disabled) throw fail('unauthenticated', 'Login ended'); return a;
    },
    async signOut(token) { await store.endSession(hash(token)); },
    async reset(e, from) { const who = email(e); if (limit('reset|' + from, 9, true) || limit('reset|' + who, 2, true)) throw fail('auth/too-many-requests', 'Too many attempts'); if (!sendReset) throw fail('auth/operation-not-allowed', 'Password reset email is not set up'); const a = await store.byEmail(who); if (!a || a.disabled) return; // the caller is never told whether the account exists
      const code = crypto.randomBytes(32).toString('base64url'); await store.addSession({id: 'reset:' + hash(code), uid: a.uid, expires: now() + 3600000}); await sendReset(a.email, code, a.uid); },
    async invite(uid) { const code = crypto.randomBytes(32).toString('base64url'); await store.addSession({id: 'reset:' + hash(code), uid, expires: now() + 7 * 86400000}); return code; }, // first password of an approved school's Admin
    async finishReset(code, password, from) {
      if (limit('finish|' + from, 29, true)) throw fail('auth/too-many-requests', 'Too many attempts'); if (typeof password !== 'string' || password.length < 6 || password.length > 4096) throw fail('auth/weak-password', 'Password should be at least 6 characters');
      const id = 'reset:' + hash(String(code)), s = /^[\w-]{43}$/.test(String(code)) ? await store.session(id) : null, a = s && s.expires > now() ? await store.byUid(s.uid) : null; if (!a || a.disabled) throw fail('auth/invalid-action-code', 'Link expired or already used');
      if (!await store.takeSession(id)) throw fail('auth/invalid-action-code', 'Link expired or already used'); await store.setPassword(a.uid, await makeHash(password)); await store.endAll(a.uid); // every old login and link ends
    },
  };
}
export function memoryAccounts() {
  const all = new Map(), sessions = new Map(); const find = e => [...all.values()].find(a => a.email === e) ?? null;
  return {async addAccount(a) { if (all.has(a.uid) || find(a.email)) return false; all.set(a.uid, a); return true; }, async byEmail(e) { return find(e); }, async byUid(u) { return all.get(u) ?? null; }, async addSession(s) { sessions.set(s.id, s); }, async session(id) { return sessions.get(id) ?? null; }, async endSession(id) { sessions.delete(id); }, async takeSession(id) { return sessions.delete(id); }, async setPassword(u, p) { all.set(u, {...all.get(u), password: p}); }, async endAll(u) { for (const [k, x] of sessions) if (x.uid === u) sessions.delete(k); }};
}
