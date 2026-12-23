// The database service: every read and write passes the Rules file first.
// Storage is replaceable (memory for tests, PostgreSQL on the hosting).
import {Timestamp, isMap, has, put, compare, compareText, equal, sameKind, encode, decode, fail} from './values.mjs';
import {parseRules, decide, NeedDocument, PartialMap} from './rules.mjs';

export function splitPath(path, kind) {
  const p = typeof path === 'string' ? path.split('/') : [];
  if (!p.length || p.length > 100 || path.length > 6144 || p.some(x => !x || x === '.' || x === '..' || /^__.*__$/.test(x) || x.length > 1500) || p.length % 2 !== (kind === 'collection' ? 1 : 0)) throw fail('invalid-argument', 'Invalid path');
  return p;
}
const denied = () => fail('permission-denied', 'Missing or insufficient permissions.');
const at = (data, field) => { let v = data; for (const k of field) { if (!isMap(v) || !has(v, k)) return undefined; v = v[k]; } return v; };
const field = f => { if (!Array.isArray(f) || !f.length || f.length > 100 || f.some(k => typeof k !== 'string' || !k)) throw fail('invalid-argument', 'Invalid field'); return f; };
const copy = v => Array.isArray(v) ? v.map(copy) : isMap(v) ? Object.keys(v).reduce((o, k) => put(o, k, copy(v[k])), {}) : v;
function setAt(data, path, value) { let v = data; path.forEach((k, i) => { if (i === path.length - 1) { if (value === undefined) delete v[k]; else put(v, k, value); } else { if (!has(v, k) || !isMap(v[k])) { if (value === undefined) { v = {}; return; } put(v, k, {}); } v = v[k]; } }); }

function applyWrite(w, before, time) {
  if (w.op === 'delete') return null;
  let data;
  if (w.op === 'set' && !w.mask) data = copy(w.data);
  else { data = copy(before ?? {}); for (const f of w.mask) setAt(data, f, copy(at(w.data, f))); }
  for (const t of w.transforms ?? []) {
    const old = at(data, t.field), list = Array.isArray(old) ? old : [];
    let v;
    if (t.kind === 'time') v = time;
    else if (t.kind === 'increment') v = typeof old === 'number' ? old + t.value : t.value;
    else if (t.kind === 'union') { v = [...list]; for (const x of t.value) if (!v.some(y => equal(x, y))) v.push(x); }
    else v = list.filter(y => !t.value.some(x => equal(x, y)));
    setAt(data, t.field, v);
  }
  if (JSON.stringify(encode(data)).length > 1500000) throw fail('invalid-argument', 'Document too large');
  return data;
}
function readWrite(w) {
  if (!isMap(w) || !['set', 'update', 'delete', 'verify'].includes(w.op)) throw fail('invalid-argument', 'Invalid write');
  splitPath(w.path, 'document'); const o = {op: w.op, path: w.path, expect: w.expect ?? null};
  if (o.expect !== null && typeof o.expect !== 'string') throw fail('invalid-argument', 'Invalid precondition');
  if (w.op === 'delete' || w.op === 'verify') { if (w.op === 'verify' && o.expect === null) throw fail('invalid-argument', 'Invalid precondition'); return o; }
  o.data = decode(w.data ?? {}); if (!isMap(o.data)) throw fail('invalid-argument', 'Invalid data');
  if (w.mask || w.op === 'update') { if (!Array.isArray(w.mask) || w.mask.length > 20000) throw fail('invalid-argument', 'Invalid fields'); o.mask = w.mask.map(field); }
  o.transforms = (Array.isArray(w.transforms) ? w.transforms : []).map(t => {
    if (!['time', 'increment', 'union', 'remove'].includes(t?.kind)) throw fail('invalid-argument', 'Invalid transform');
    const value = t.kind === 'time' ? null : decode(t.value);
    if (t.kind === 'increment' ? typeof value !== 'number' : t.kind !== 'time' && !Array.isArray(value)) throw fail('invalid-argument', 'Invalid transform');
    return {field: field(t.field), kind: t.kind, value};
  });
  return o;
}
const OPS = new Set(['==', '!=', '<', '<=', '>', '>=', 'in', 'not-in', 'array-contains', 'array-contains-any']);
function readQuery(q) {
  if (!isMap(q)) throw fail('invalid-argument', 'Invalid query');
  splitPath(q.collection, 'collection');
  const name = f => f === null ? null : field(f); // null means the document's own ID
  const filters = (q.filters ?? []).map(f => { if (!OPS.has(f?.op)) throw fail('invalid-argument', 'Invalid filter'); const value = decode(f.value); if (['in', 'not-in', 'array-contains-any'].includes(f.op) && (!Array.isArray(value) || !value.length || value.length > 30)) throw fail('invalid-argument', 'Invalid filter list'); return {field: name(f.field), op: f.op, value}; });
  const orders = (q.orders ?? []).map(o => ({field: name(o.field), down: o.down === true}));
  // Firestore's own ordering: inequality fields first, document ID last, same direction as the last order.
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  for (const f of filters) if (['<', '<=', '>', '>=', '!=', 'not-in'].includes(f.op) && !orders.some(o => same(o.field, f.field))) orders.push({field: f.field, down: orders.at(-1)?.down ?? false});
  if (!orders.some(o => o.field === null)) orders.push({field: null, down: orders.at(-1)?.down ?? false});
  const cursor = c => { if (!c) return null; const values = decode(c.values); if (!Array.isArray(values) || !values.length || values.length > orders.length) throw fail('invalid-argument', 'Invalid cursor'); return {values, inclusive: c.inclusive === true}; };
  const limit = q.limit ?? null; if (limit !== null && (!Number.isInteger(limit) || limit < 1)) throw fail('invalid-argument', 'Invalid limit');
  if (filters.length > 100 || orders.length > 100) throw fail('invalid-argument', 'Query too large');
  return {collection: q.collection, filters, orders, start: cursor(q.start), end: cursor(q.end), limit, last: q.last === true};
}
// Firestore returns map fields in name order, whatever order they were written in.
const sorted = v => Array.isArray(v) ? v.map(sorted) : isMap(v) ? Object.keys(v).sort(compareText).reduce((o, k) => put(o, k, sorted(v[k])), {}) : v;
const idOf = path => path.slice(path.lastIndexOf('/') + 1);
function matches(f, doc) {
  const v = f.field === null ? idOf(doc.path) : at(doc.data, f.field); if (v === undefined) return false;
  const inOrder = t => sameKind(v, f.value) && !Number.isNaN(v) && t(compare(v, f.value));
  switch (f.op) {
    case '==': return equal(v, f.value); case '!=': return v !== null && !equal(v, f.value);
    case '<': return inOrder(c => c < 0); case '<=': return inOrder(c => c <= 0); case '>': return inOrder(c => c > 0); case '>=': return inOrder(c => c >= 0);
    case 'in': return f.value.some(x => equal(v, x)); case 'not-in': return v !== null && !f.value.some(x => x === null || equal(v, x));
    case 'array-contains': return Array.isArray(v) && v.some(x => equal(x, f.value)); default: return Array.isArray(v) && v.some(x => f.value.some(y => equal(x, y)));
  }
}
export function runQuery(q, docs) {
  const value = (d, o) => o.field === null ? idOf(d.path) : at(d.data, o.field);
  const order = (o, a, b) => (o.field === null ? compareText(a, b) : compare(a, b)) * (o.down ? -1 : 1);
  const toCursor = (d, c) => { for (let i = 0; i < c.values.length; i++) { const r = order(q.orders[i], value(d, q.orders[i]), c.values[i]); if (r) return r; } return 0; };
  let r = docs.filter(d => q.filters.every(f => matches(f, d)) && q.orders.every(o => value(d, o) !== undefined));
  r.sort((a, b) => { for (const o of q.orders) { const c = order(o, value(a, o), value(b, o)); if (c) return c; } return 0; });
  if (q.start) r = r.filter(d => { const c = toCursor(d, q.start); return c > 0 || (c === 0 && q.start.inclusive); });
  if (q.end) r = r.filter(d => { const c = toCursor(d, q.end); return c < 0 || (c === 0 && q.end.inclusive); });
  return q.limit === null ? r : q.last ? r.slice(-q.limit) : r.slice(0, q.limit);
}

// Whole microseconds, never a whole millisecond: a browser clock cannot pass for the server's.
function serverTime(ms) { const t = Timestamp.fromMillis(Math.floor(ms)); return new Timestamp(t.seconds, t.nanoseconds + 1000 * (1 + Math.floor(Math.random() * 999))); }

export function createBackend({rules, storage, now = Date.now, order = sorted}) {
  let root = parseRules(rules);
  async function settle(tx, cache, evaluate) { // fetch what the Rules ask for, then decide again
    for (let round = 0; round < 60; round++) try { return evaluate(); } catch (e) {
      if (!(e instanceof NeedDocument)) throw e;
      cache.set(e.path, (await tx.read([e.path])).get(e.path) ?? null);
    }
    throw denied();
  }
  const lookupIn = cache => p => cache.has(p) ? cache.get(p)?.data ?? null : undefined;

  async function mayGet(tx, cache, user, path, time) {
    if (!cache.has(path)) cache.set(path, (await tx.read([path])).get(path) ?? null);
    return user.unrestricted || settle(tx, cache, () => decide(root, {method: 'get', path: path.split('/'), auth: user.auth, time, resource: cache.get(path)?.data ?? null, lookup: lookupIn(cache)}));
  }
  async function get(user, paths) {
    if (!Array.isArray(paths) || !paths.length || paths.length > 100) throw fail('invalid-argument', 'Invalid read'); paths.forEach(p => splitPath(p, 'document'));
    return storage.transaction(true, async tx => {
      const cache = new Map(await tx.read([...new Set(paths)])), time = Timestamp.fromMillis(now());
      for (const p of paths) if (!cache.has(p)) cache.set(p, null);
      for (const p of paths) if (!await mayGet(tx, cache, user, p, time)) throw denied();
      return paths.map(p => { const d = cache.get(p); return d ? {path: p, data: encode(order(d.data)), version: d.version} : {path: p, version: '0'}; });
    });
  }
  async function query(user, raw, countOnly = false) {
    const q = readQuery(raw);
    return storage.transaction(true, async tx => {
      const cache = new Map(), time = Timestamp.fromMillis(now());
      const allowed = (path, resource, unknownId) => settle(tx, cache, () => decide(root, {method: 'list', path: path.split('/'), auth: user.auth, time, resource, lookup: lookupIn(cache), unknownId, query: {offset: 0, ...(q.limit === null ? {} : {limit: q.limit})}}));
      if (!user.unrestricted) {
        // "Rules are not filters": the query itself must prove it is allowed, whatever is stored.
        let cases = [{known: {}, id: null}];
        for (const f of q.filters) if (['==', 'in'].includes(f.op) && (f.field === null || f.field.length === 1)) {
          const values = f.op === '==' ? [f.value] : f.value;
          cases = cases.flatMap(c => values.map(v => f.field === null ? {...c, id: String(v)} : {...c, known: put({...c.known}, f.field[0], v)}));
          if (cases.length > 100) throw denied();
        }
        for (const c of cases) if (!await allowed(q.collection + '/' + (c.id ?? '-'), new PartialMap(c.known), c.id === null)) throw denied();
      }
      const found = runQuery(q, await tx.list(q.collection, q));
      if (!user.unrestricted) for (const d of found) if (!await allowed(d.path, d.data, false)) throw denied();
      return countOnly ? {count: found.length} : {docs: found.map(d => ({path: d.path, data: encode(order(d.data)), version: d.version}))};
    });
  }
  async function commit(user, raw) {
    if (!Array.isArray(raw) || !raw.length || raw.length > 1000) throw fail('invalid-argument', 'Invalid commit');
    const writes = raw.map(readWrite);
    return storage.transaction(false, async tx => {
      const time = serverTime(now()), before = new Map(await tx.read([...new Set(writes.map(w => w.path))])), after = new Map(), plan = [];
      for (const w of writes) {
        if (!before.has(w.path)) before.set(w.path, null); if (w.op === 'verify') continue;
        const old = after.has(w.path) ? after.get(w.path) : before.get(w.path)?.data ?? null;
        const next = applyWrite(w, old, time); plan.push({w, old, next}); after.set(w.path, next);
      }
      let ok = true;
      if (!user.unrestricted) {
        const look = lookupIn(before), lookup = (p, isAfter) => isAfter && after.has(p) ? after.get(p) : look(p);
        for (const {w, old, next} of plan) {
          const method = w.op === 'delete' ? 'delete' : old === null && w.op === 'set' ? 'create' : 'update';
          if (!await settle(tx, before, () => decide(root, {method, path: w.path.split('/'), auth: user.auth, time, resource: old, after: next, lookup}))) { ok = false; break; }
        }
      }
      const stale = writes.find(w => w.expect !== null && w.expect !== 'exists' && w.expect !== (before.get(w.path)?.version ?? '0'));
      if (stale) { // tell only someone who may read that record that it changed
        if (!ok && !await mayGet(tx, before, user, stale.path, time)) throw denied();
        throw fail('aborted', 'The record changed; try again.');
      }
      if (!ok) throw denied();
      for (const {w, old} of plan) if ((w.op === 'update' || w.expect === 'exists') && old === null) throw fail('not-found', 'No document to update: ' + w.path);
      await tx.write(after); return {time: encode(time)};
    });
  }
  return {get, query, commit, setRules(text) { root = parseRules(text); }};
}

export function memoryStorage() { // for tests: one change at a time
  const docs = new Map(); let version = 0, queue = Promise.resolve();
  const parent = p => p.slice(0, p.lastIndexOf('/'));
  const tx = {
    async read(paths) { return new Map(paths.map(p => [p, docs.get(p) ?? null])); },
    async list(collection) { return [...docs].filter(([p]) => parent(p) === collection).map(([path, d]) => ({path, ...d})); },
    async write(after) { version++; for (const [p, data] of after) if (data === null) docs.delete(p); else docs.set(p, {data, version: String(version)}); },
  };
  return {docs, transaction(_readOnly, work) { const run = queue.then(() => work(tx)); queue = run.catch(() => {}); return run; }};
}
