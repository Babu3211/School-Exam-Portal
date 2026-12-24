// Stands in for firebase-firestore.js and firebase-firestore-lite.js.
import {Firestore} from './firestore.mjs'; import {part, getApp, parts} from './app-client.mjs'; import {call} from './transport.mjs';
export * from './firestore.mjs';
// While a page opens, V47 asks for the same record many times within a second or two (each cost a trip to the server).
// Identical reads share one answer for a few seconds. Any save, login or logout empties it, and transactions never use it,
// so saving still always compares with the newest record. Every tap, key or choice by the user also starts afresh:
// only repeats caused by one and the same action are shared.
const SHARE_MS = 4000;
export function sharedReads(send, now = () => performance.now(), events = globalThis.document ? globalThis : null) {
  let kept = new Map(), epoch = 0; const empty = () => { kept = new Map(); epoch++; };
  for (const e of ['pointerdown', 'click', 'input', 'change', 'submit', 'keydown', 'popstate', 'hashchange', 'pageshow', 'visibilitychange']) events?.addEventListener?.(e, empty, {capture: true, passive: true});
  return async (op, body, fresh, token) => {
    if (op === 'commit') { empty(); try { return await send(op, body, token); } finally { empty(); } }
    if (fresh) return send(op, body, token);
    const key = JSON.stringify([token ?? null, op, body]), old = kept.get(key); if (old && now() - old.at < SHARE_MS) return old.answer;
    const mine = {at: Infinity}, at = epoch, answer = send(op, body, token); mine.answer = answer; mine.at = now(); kept.set(key, mine); if (kept.size > 400) kept.delete(kept.keys().next().value);
    answer.then(() => { if (at === epoch) mine.at = now(); }, () => { if (kept.get(key) === mine) kept.delete(key); }); return answer;
  };
}
export function getFirestore(app = getApp()) {
  return part(app, 'firestore', () => { const send = sharedReads(call); return new Firestore(async (op, body, fresh) => { const auth = parts.get(app)?.auth; if (auth) await auth.ready; return send(op, body, fresh === true, auth?.currentUser?.token_); }, app); });
}
export const initializeFirestore = app => getFirestore(app);
export async function terminate() {}
