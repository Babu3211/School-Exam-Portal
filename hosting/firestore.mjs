// Browser side: the same functions V47 screens already call from Firebase's Firestore SDK.
import {Timestamp, Bytes, FirebaseError, fail, isMap, has, put, encode, decode, equal} from './values.mjs';
export {Timestamp, Bytes, FirebaseError as FirestoreError};
const CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
function autoId() { let s = ''; while (s.length < 20) for (const b of crypto.getRandomValues(new Uint8Array(40))) if (b < 248 && s.length < 20) s += CHARS[b % 62]; return s; }
export class Firestore { constructor(send, app = null) { this.send = send; this.app = app; this.type = 'firestore'; this._databaseId = Object.freeze({projectId: app?.options?.projectId, database: '(default)'}); } }
export class DocumentReference {
  constructor(db, path) { this.firestore = db; this.path = path; this.type = 'document'; }
  get id() { return this.path.slice(this.path.lastIndexOf('/') + 1); }
  get parent() { return new CollectionReference(this.firestore, this.path.slice(0, this.path.lastIndexOf('/'))); }
}
export class Query { constructor(db, spec) { this.firestore = db; this.spec = spec; this.type = 'query'; } }
export class CollectionReference extends Query {
  constructor(db, path) { super(db, {collection: path, filters: [], orders: []}); this.path = path; this.type = 'collection'; }
  get id() { return this.path.slice(this.path.lastIndexOf('/') + 1); }
  get parent() { const i = this.path.lastIndexOf('/'); return i < 0 ? null : new DocumentReference(this.firestore, this.path.slice(0, i)); }
}
function pathOf(base, parts, odd) {
  if (parts.some(p => typeof p !== 'string' || !p || p.includes('//'))) throw fail('invalid-argument', 'Invalid path segment');
  const s = [...(base ? [base] : []), ...parts].join('/').split('/').filter(Boolean);
  if (!s.length || s.length % 2 !== (odd ? 1 : 0)) throw fail('invalid-argument', odd ? 'Invalid collection reference' : 'Invalid document reference'); return s.join('/');
}
export function doc(parent, ...parts) {
  if (parent instanceof Firestore) return new DocumentReference(parent, pathOf('', parts, false));
  if (parent instanceof CollectionReference) return new DocumentReference(parent.firestore, pathOf(parent.path, parts.length ? parts : [autoId()], false));
  if (parent instanceof DocumentReference) return new DocumentReference(parent.firestore, pathOf(parent.path, parts, false));
  throw fail('invalid-argument', 'Expected a database, collection or document');
}
export function collection(parent, ...parts) {
  if (parent instanceof Firestore) return new CollectionReference(parent, pathOf('', parts, true));
  if (parent instanceof DocumentReference || parent instanceof CollectionReference) return new CollectionReference(parent.firestore, pathOf(parent.path, parts, true));
  throw fail('invalid-argument', 'Expected a database, collection or document');
}
export class FieldPath { constructor(...names) { if (!names.length || names.some(n => typeof n !== 'string' || !n)) throw fail('invalid-argument', 'Invalid field path'); this.names = names; } }
const ID = new FieldPath('__name__'); export const documentId = () => ID;
function fieldOf(f) { if (f instanceof FieldPath) return f === ID || (f.names.length === 1 && f.names[0] === '__name__') ? null : f.names; if (typeof f !== 'string' || !f || /^\.|\.$|\.\.|[~*/[\]]/.test(f)) throw fail('invalid-argument', 'Invalid field path ' + f); return f === '__name__' ? null : f.split('.'); }

class FieldValue { constructor(kind, value) { this.kind = kind; this.value = value; } }
export const serverTimestamp = () => new FieldValue('time'), deleteField = () => new FieldValue('delete'), increment = n => new FieldValue('increment', n), arrayUnion = (...v) => new FieldValue('union', v), arrayRemove = (...v) => new FieldValue('remove', v);
function clean(v, path, found, inArray = false) {
  if (v === undefined) throw fail('invalid-argument', `Unsupported field value: undefined (found in field ${path.join('.')})`);
  if (v instanceof FieldValue) { if (inArray || !found) throw fail('invalid-argument', 'Field values are not allowed here'); found.push({field: path, kind: v.kind, value: v.value}); return undefined; }
  if (v instanceof Date) return Timestamp.fromDate(v);
  if (Array.isArray(v)) { if (inArray === 'array') throw fail('invalid-argument', 'Nested arrays are not supported'); return Array.from(v, (x, i) => clean(x, [...path, String(i)], found, 'array')); }
  if (isMap(v)) { const o = {}; for (const k of Object.keys(v)) { if (!k) throw fail('invalid-argument', 'Document fields must not be empty'); const x = clean(v[k], [...path, k], found, inArray ? 'map' : false); if (x !== undefined) put(o, k, x); } return o; }
  if (['string', 'boolean', 'number'].includes(typeof v) || v === null || v instanceof Timestamp || v instanceof Bytes) return v;
  throw fail('invalid-argument', `Unsupported field value: a custom object (found in field ${path.join('.')})`);
}
const leaves = (v, path = []) => isMap(v) && (Object.keys(v).length || !path.length) ? Object.keys(v).flatMap(k => leaves(v[k], [...path, k])) : [path];
const wire = t => t.map(x => ({field: x.field, kind: x.kind, ...(x.kind === 'time' ? {} : {value: encode(x.kind === 'increment' ? x.value : x.value.map(v => clean(v, x.field, null, 'array')))})}));
function setWrite(ref, data, options = {}) {
  if (!isMap(data)) throw fail('invalid-argument', 'Data must be a plain object'); const t = [], d = clean(data, [], t), removed = t.filter(x => x.kind === 'delete'), rest = t.filter(x => x.kind !== 'delete');
  const merge = options.merge || options.mergeFields; if (removed.length && !merge) throw fail('invalid-argument', 'deleteField() needs updateDoc() or merge');
  const skip = new Set(rest.map(x => JSON.stringify(x.field)));
  const mask = options.mergeFields ? options.mergeFields.map(fieldOf).filter(f => !skip.has(JSON.stringify(f))) : options.merge ? [...leaves(d).filter(f => f.length), ...removed.map(x => x.field)] : null;
  return {op: 'set', path: ref.path, data: encode(d), ...(mask ? {mask} : {}), transforms: wire(rest)};
}
function updateWrite(ref, first, rest) {
  const pairs = []; if (typeof first === 'string' || first instanceof FieldPath) { const all = [first, ...rest]; if (all.length % 2) throw fail('invalid-argument', 'Field and value pairs expected'); for (let i = 0; i < all.length; i += 2) pairs.push([all[i], all[i + 1]]); } else { if (!isMap(first)) throw fail('invalid-argument', 'Data must be a plain object'); pairs.push(...Object.entries(first)); }
  const t = [], data = {}, mask = [];
  for (const [f, v] of pairs) { const path = fieldOf(f); if (!path) throw fail('invalid-argument', 'Invalid field'); const x = clean(v, path, t); if (x === undefined) { if (v.kind === 'delete') mask.push(path); continue; } mask.push(path); let o = data; path.forEach((k, i) => { if (i === path.length - 1) put(o, k, x); else { if (!has(o, k)) put(o, k, {}); o = o[k]; } }); }
  if (t.some(x => x.kind === 'delete' && !pairs.some(([, v]) => v instanceof FieldValue && v.kind === 'delete' && equal(x.field, fieldOf(pairs.find(p => p[1] === v)[0]))))) throw fail('invalid-argument', 'deleteField() is allowed only at the top level of an update');
  return {op: 'update', path: ref.path, data: encode(data), mask, transforms: wire(t.filter(x => x.kind !== 'delete')), expect: 'exists'};
}
const METADATA = Object.freeze({fromCache: false, hasPendingWrites: false, isEqual: () => true});
export class DocumentSnapshot {
  constructor(ref, raw) { this.ref = ref; this.id = ref.id; this.metadata = METADATA; this.version_ = raw.version; this.raw_ = raw.data; }
  exists() { return this.raw_ !== undefined; }
  data() { return this.exists() ? decode(this.raw_) : undefined; }
  get(f) { let v = this.data(); const p = fieldOf(f); if (!p) return this.id; for (const k of p) { if (!isMap(v) || !has(v, k)) return undefined; v = v[k]; } return v; }
}
export class QueryDocumentSnapshot extends DocumentSnapshot {}
export class QuerySnapshot { constructor(query, docs) { this.query = query; this.docs = docs; this.size = docs.length; this.empty = !docs.length; this.metadata = METADATA; } forEach(f, self) { this.docs.forEach(d => f.call(self, d)); } docChanges() { return this.docs.map((d, i) => ({type: 'added', doc: d, oldIndex: -1, newIndex: i})); } }
export async function getDoc(ref) { const [r] = await ref.firestore.send('get', {paths: [ref.path]}); return new DocumentSnapshot(ref, r); }
export const getDocFromServer = getDoc;
export async function getDocs(q) { const r = await q.firestore.send('query', {query: q.spec}); return new QuerySnapshot(q, r.docs.map(d => new QueryDocumentSnapshot(new DocumentReference(q.firestore, d.path), d))); }
export const getDocsFromServer = getDocs;
export async function getCountFromServer(q) { const r = await q.firestore.send('count', {query: q.spec}); return {query: q, data: () => ({count: r.count})}; }

const constraint = f => ({apply: f});
export function query(q, ...parts) { let spec = {...q.spec}; for (const p of parts) { if (typeof p?.apply !== 'function') throw fail('invalid-argument', 'Invalid query part'); spec = p.apply(spec); } return new Query(q.firestore, spec); }
export function where(f, op, value) { const name = fieldOf(f); return constraint(s => { let v = clean2(value); if (name === null) { const id = x => x instanceof DocumentReference ? x.id : x; v = Array.isArray(value) ? value.map(id) : id(value); if ([v].flat().some(x => typeof x !== 'string' || !x)) throw fail('invalid-argument', 'Invalid document ID'); } return {...s, filters: [...s.filters, {field: name, op, value: encode(v)}]}; }); }
const clean2 = v => clean(v, ['value'], null, false);
export const orderBy = (f, dir = 'asc') => { const name = fieldOf(f); if (!['asc', 'desc'].includes(dir)) throw fail('invalid-argument', 'Invalid direction'); return constraint(s => ({...s, orders: [...s.orders, {field: name, down: dir === 'desc'}]})); };
const limiter = last => n => { if (!Number.isInteger(n) || n < 1) throw fail('invalid-argument', 'Invalid limit'); return constraint(s => ({...s, limit: n, last})); };
export const limit = limiter(false), limitToLast = limiter(true);
const cursor = (side, inclusive) => (...values) => constraint(s => {
  if (values[0] instanceof DocumentSnapshot) {
    const d = values[0]; if (!d.exists()) throw fail('invalid-argument', "Can't use a document that doesn't exist"); const orders = [...s.orders];
    for (const f of s.filters) if (['<', '<=', '>', '>=', '!=', 'not-in'].includes(f.op) && !orders.some(o => JSON.stringify(o.field) === JSON.stringify(f.field))) orders.push({field: f.field, down: orders.at(-1)?.down ?? false});
    if (!orders.some(o => o.field === null)) orders.push({field: null, down: orders.at(-1)?.down ?? false});
    return {...s, orders, [side]: {inclusive, values: encode(orders.map(o => o.field === null ? d.id : d.get(new FieldPath(...o.field))))}};
  }
  return {...s, [side]: {inclusive, values: encode(values.map(clean2))}};
});
export const startAt = cursor('start', true), startAfter = cursor('start', false), endAt = cursor('end', true), endBefore = cursor('end', false);

const commit = (db, writes) => db.send('commit', {writes}).then(() => undefined);
export async function setDoc(ref, data, options) { return commit(ref.firestore, [setWrite(ref, data, options)]); }
export async function updateDoc(ref, data, ...rest) { return commit(ref.firestore, [updateWrite(ref, data, rest)]); }
export async function deleteDoc(ref) { return commit(ref.firestore, [{op: 'delete', path: ref.path}]); }
export async function addDoc(coll, data) { const ref = doc(coll); await commit(ref.firestore, [{...setWrite(ref, data), expect: '0'}]); return ref; }
export class WriteBatch {
  constructor(db) { this.db = db; this.writes = []; this.done = false; }
  add(w) { if (this.done) throw fail('failed-precondition', 'A write batch can no longer be used after commit() has been called.'); this.writes.push(w); return this; }
  set(r, d, o) { return this.add(setWrite(r, d, o)); } update(r, d, ...x) { return this.add(updateWrite(r, d, x)); } delete(r) { return this.add({op: 'delete', path: r.path}); }
  async commit() { this.add; if (this.done) this.add(); this.done = true; if (this.writes.length) await commit(this.db, this.writes); }
}
export const writeBatch = db => new WriteBatch(db);
class Transaction {
  constructor(db) { this.db = db; this.seen = new Map(); this.writes = []; this.written = new Set(); }
  async get(ref) {
    if (this.writes.length) throw fail('invalid-argument', 'Firestore transactions require all reads to be executed before all writes.');
    const [r] = await this.db.send('get', {paths: [ref.path]}, true); if (this.seen.has(ref.path) && this.seen.get(ref.path) !== r.version) throw fail('aborted', 'Document version changed between two reads.');
    this.seen.set(ref.path, r.version); return new DocumentSnapshot(ref, r);
  }
  add(ref, w, mustExist) { const v = this.written.has(ref.path) ? undefined : this.seen.get(ref.path); if (mustExist && v === '0') throw fail('invalid-argument', "Document doesn't exist"); this.writes.push(v === undefined ? w : {...w, expect: v}); this.written.add(ref.path); return this; }
  set(r, d, o) { return this.add(r, setWrite(r, d, o)); } update(r, d, ...x) { return this.add(r, updateWrite(r, d, x), true); } delete(r) { return this.add(r, {op: 'delete', path: r.path}); }
}
export async function runTransaction(db, work, {maxAttempts = 5} = {}) {
  for (let attempt = 1; ; attempt++) try {
    const tx = new Transaction(db), result = await work(tx);
    const writes = [...tx.writes, ...[...tx.seen].filter(([p]) => !tx.written.has(p)).map(([path, expect]) => ({op: 'verify', path, expect}))];
    if (writes.length) await commit(db, writes); return result;
  } catch (e) { if (attempt >= maxAttempts || !(e instanceof FirebaseError) || !['aborted', 'failed-precondition', 'already-exists', 'unavailable'].includes(e.code)) throw e; await new Promise(r => setTimeout(r, Math.random() * 100 * 2 ** attempt)); }
}
