import {readFileSync} from 'node:fs';
import {createBackend, memoryStorage} from '../backend.mjs'; import {Firestore, doc, collection, query, where, limit, orderBy, getDoc, getDocs, setDoc, updateDoc, deleteDoc, writeBatch, runTransaction} from '../firestore.mjs';
// Only the older chained style some tests use (db.doc(..).get()), on top of the same functions.
const flat = d => ({id: d.id, ref: wrapRef(d.ref), exists: d.exists(), data: () => d.data(), get: f => d.get(f)}); // here "exists" is a property
const wrapRef = r => Object.assign(r, {get: async () => flat(await getDoc(r)), set: (d, o) => setDoc(r, d, o), update: (...a) => updateDoc(r, ...a), delete: () => deleteDoc(r), collection: p => wrapQuery(collection(r, p))});
const wrapQuery = q => Object.assign(q, {get: async () => { const r = await getDocs(q); return {docs: r.docs.map(flat), size: r.size, empty: r.empty, forEach: f => r.docs.map(flat).forEach(f)}; }, where: (...a) => wrapQuery(query(q, where(...a))), limit: n => wrapQuery(query(q, limit(n))), orderBy: (...a) => wrapQuery(query(q, orderBy(...a))), ...(q.type === 'collection' ? {doc: (...a) => wrapRef(doc(q, ...a))} : {})});
function database(backend, user, projectId) {
  const db = new Firestore(async (op, b) => { const p = JSON.parse(JSON.stringify(b)); const r = op === 'get' ? await backend.get(user, p.paths) : op === 'commit' ? await backend.commit(user, p.writes) : await backend.query(user, p.query, op === 'count'); return JSON.parse(JSON.stringify(r)); }, {options: {projectId}});
  return Object.assign(db, {doc: p => wrapRef(doc(db, p)), collection: p => wrapQuery(collection(db, p)), batch: () => writeBatch(db), runTransaction: f => runTransaction(db, tx => f({get: async r => flat(await tx.get(r)), set: (...a) => tx.set(...a), update: (...a) => tx.update(...a), delete: r => tx.delete(r)}))});
}
export async function initializeTestEnvironment({projectId, firestore}) {
  firestore = {...firestore, rules: firestore.rules ?? readFileSync(new URL('../../v47/firestore.rules', import.meta.url), 'utf8')};
  let storage = memoryStorage(); const make = () => createBackend({rules: firestore.rules, storage, order: v => v}) /* some tests compare field order with their own fixture */; let backend = make();
  const live = {get: (...a) => backend.get(...a), query: (...a) => backend.query(...a), commit: (...a) => backend.commit(...a)}, context = user => ({firestore: () => database(live, user, projectId)});
  return {projectId, authenticatedContext: (uid, token) => context({auth: {uid, token: {sub: uid, ...token}}}), unauthenticatedContext: () => context({auth: null}),
    async withSecurityRulesDisabled(f) { await f(context({unrestricted: true, auth: null})); }, async clearFirestore() { storage = memoryStorage(); backend = make(); }, async cleanup() {}};
}
export async function assertFails(p) { let v; try { v = await p; } catch (e) { if (e?.code === 'permission-denied' || /permission.denied/i.test(e?.message ?? '')) return e; throw e; } throw Error('Expected request to fail, but it succeeded.'); }
export const assertSucceeds = p => p;
