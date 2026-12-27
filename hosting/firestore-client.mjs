// Stands in for firebase-firestore.js and firebase-firestore-lite.js.
import {Firestore} from './firestore.mjs'; import {part, getApp, parts} from './app-client.mjs'; import {call} from './transport.mjs'; import {FirebaseError} from './values.mjs';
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
// Reads asked for at the same moment travel together in one request (a page opens with 10 to 60 of them). The server still
// checks each one by itself and answers each one by itself; a refused read does not touch the others. Saves always go alone,
// and so do lists without a small limit, so that a long list does not hold back short answers.
const TOGETHER = 60;
export function togetherReads(send, soon = globalThis.document && globalThis.MessageChannel ? (() => { const c = new MessageChannel(), due = []; c.port1.onmessage = () => due.shift()?.(); return f => { due.push(f); c.port2.postMessage(0); }; })() : f => setTimeout(f, 0)) {
  let waiting = [];
  const go = () => {
    const all = waiting; waiting = [];
    for (const token of new Set(all.map(w => w.token))) { const mine = all.filter(w => w.token === token); for (let i = 0; i < mine.length; i += TOGETHER) void trip(mine.slice(i, i + TOGETHER), token); }
  };
  const alone = w => { send(w.op, w.body, w.token).then(w.resolve, w.reject); };
  async function trip(list, token) {
    if (list.length === 1) return alone(list[0]);
    let r; try { r = await send('batch', {reads: list.map(w => [w.op, w.body])}, token); } catch (e) { if (e?.code === 'not-found') return list.forEach(alone); return list.forEach(w => w.reject(e)); }
    list.forEach((w, i) => { const a = r.answers?.[i]; if (a?.ok) w.resolve(a.ok); else w.reject(new FirebaseError(a?.error?.code ?? 'unavailable', a?.error?.message ?? 'Server unavailable')); });
  }
  return (op, body, token) => {
    if (op === 'commit' || (op === 'query' && !(body?.query?.limit <= 1000))) return send(op, body, token);
    return new Promise((resolve, reject) => { waiting.push({op, body, token, resolve, reject}); if (waiting.length === 1) soon(go); });
  };
}
export function getFirestore(app = getApp()) {
  return part(app, 'firestore', () => { const send = sharedReads(togetherReads(call)); return new Firestore(async (op, body, fresh) => { const auth = parts.get(app)?.auth; if (auth) await auth.ready; return send(op, body, fresh === true, auth?.currentUser?.token_); }, app); });
}
export const initializeFirestore = app => getFirestore(app);
export async function terminate() {}
