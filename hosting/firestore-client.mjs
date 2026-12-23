// Stands in for firebase-firestore.js and firebase-firestore-lite.js.
import {Firestore} from './firestore.mjs'; import {part, getApp, parts} from './app-client.mjs'; import {call} from './transport.mjs';
export * from './firestore.mjs';
export function getFirestore(app = getApp()) {
  return part(app, 'firestore', () => new Firestore(async (op, body) => { const auth = parts.get(app)?.auth; if (auth) await auth.ready; return call(op, body, auth?.currentUser?.token_); }, app));
}
export const initializeFirestore = app => getFirestore(app);
export async function terminate() {}
