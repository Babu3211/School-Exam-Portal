// Stands in for firebase-auth.js: the login functions V47 uses, with the same names and error codes.
import {part, getApp} from './app-client.mjs'; import {call} from './transport.mjs'; import {FirebaseError} from './values.mjs';
const error = code => new FirebaseError(code, `Firebase: Error (${code}).`);
export const browserLocalPersistence = Object.freeze({type: 'LOCAL'}), browserSessionPersistence = Object.freeze({type: 'SESSION'}), inMemoryPersistence = Object.freeze({type: 'NONE'}), indexedDBLocalPersistence = browserLocalPersistence;
const area = p => { try { return p.type === 'LOCAL' ? localStorage : p.type === 'SESSION' ? sessionStorage : null; } catch { return null; } };
class User {
  constructor(auth, r) { Object.defineProperty(this, 'token_', {value: r.token, writable: true}); Object.defineProperty(this, 'auth_', {value: auth}); this.uid = r.uid; this.email = r.email ?? null; this.displayName = r.displayName ?? null; this.emailVerified = r.emailVerified === true; this.isAnonymous = false; this.providerId = 'firebase'; }
  async getIdToken() { return this.token_; }
  toJSON() { return {uid: this.uid, email: this.email, displayName: this.displayName, emailVerified: this.emailVerified, token: this.token_}; }
}
class Auth {
  constructor(app) {
    this.app = app; this.name = app.name; this.currentUser = null; this.persistence = browserLocalPersistence; this.watchers = new Set(); this.key = `smss:auth:${app.name}`; this.queue = Promise.resolve();
    this.ready = this.restore(); this.heard = e => { if (e.key === this.key && this.persistence.type === 'LOCAL') this.fromOtherTab(e.newValue); }; globalThis.addEventListener?.('storage', this.heard);
  }
  authStateReady() { return this.ready; }
  onAuthStateChanged(...a) { return onAuthStateChanged(this, ...a); }
  signOut() { return signOut(this); } setPersistence(p) { return setPersistence(this, p); }
  parse(text) { try { const r = JSON.parse(text); return r && typeof r.uid === 'string' && typeof r.token === 'string' ? new User(this, r) : null; } catch { return null; } }
  async restore() {
    for (const p of [browserLocalPersistence, browserSessionPersistence]) {
      const user = this.parse(area(p)?.getItem(this.key) ?? null); if (!user) continue; this.persistence = p;
      // Start with the saved login at once; the server checks it on every request, and here in the background.
      this.currentUser = user;
      call('accounts:lookup', {}, user.token_).then(r => { if (r.uid !== user.uid) throw error('auth/user-token-expired'); }).catch(e => { if (e.code !== 'auth/network-request-failed' && this.currentUser === user) this.change(null); });
      if (this.currentUser) return;
    }
  }
  fromOtherTab(text) { this.change(this.parse(text), false); }
  store() { for (const p of [browserLocalPersistence, browserSessionPersistence]) { const a = area(p); if (!a) continue; if (this.currentUser && p.type === this.persistence.type) a.setItem(this.key, JSON.stringify(this.currentUser)); else a.removeItem(this.key); } }
  change(user, save = true) { const before = this.currentUser?.uid ?? null; this.currentUser = user; if (save) this.store(); if (before !== (user?.uid ?? null)) for (const w of [...this.watchers]) Promise.resolve().then(() => { if (this.watchers.has(w) && this.currentUser === user) w(user); }); }
  close_() { globalThis.removeEventListener?.('storage', this.heard); this.watchers.clear(); }
}
export const getAuth = (app = getApp()) => part(app, 'auth', () => new Auth(app));
export const initializeAuth = (app, o = {}) => { const a = getAuth(app), p = [o.persistence].flat()[0]; if (p) a.ready.then(() => { a.persistence = p; a.store(); }); return a; };
export async function setPersistence(auth, p) { await auth.ready; if (!['LOCAL', 'SESSION', 'NONE'].includes(p?.type)) throw error('auth/invalid-persistence-type'); auth.persistence = p; auth.store(); }
export function onAuthStateChanged(auth, next) {
  const f = typeof next === 'function' ? next : u => next.next?.(u); const w = u => f(u); let on = true;
  auth.ready.then(() => { if (!on) return; auth.watchers.add(w); f(auth.currentUser); }); return () => { on = false; auth.watchers.delete(w); };
}
export const onIdTokenChanged = onAuthStateChanged;
async function enter(auth, name, email, password) {
  await auth.ready; if (typeof email !== 'string' || !/^[^\s@]+@[^\s@]+$/.test(email.trim())) throw error('auth/invalid-email'); if (typeof password !== 'string' || !password) throw error('auth/missing-password');
  let r; try { r = await call(name, {email: email.trim(), password}); } catch (e) { throw /^auth\//.test(e.code) ? error(e.code) : error('auth/network-request-failed'); }
  const user = new User(auth, r); auth.change(user); return {user, providerId: null, operationType: 'signIn'};
}
export const signInWithEmailAndPassword = (auth, email, password) => enter(auth, 'accounts:signInWithPassword', email, password);
export const createUserWithEmailAndPassword = (auth, email, password) => enter(auth, 'accounts:signUp', email, password);
export async function signOut(auth) { await auth.ready; const u = auth.currentUser; auth.change(null); if (u) await call('accounts:signOut', {}, u.token_).catch(() => {}); }
export async function sendPasswordResetEmail(auth, email) { try { await call('accounts:sendOobCode', {email}); } catch (e) { throw /^auth\//.test(e.code) ? error(e.code) : error('auth/network-request-failed'); } }
