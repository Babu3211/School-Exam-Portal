// Runs a Firestore Rules file as it is: the same file Firebase uses decides here too.
// Anything not understood stops loading; any doubt while deciding means "denied".
import {Timestamp, Bytes, isMap, has, compare, compareText} from './values.mjs';
export class RuleError extends Error {}
export class NeedDocument extends Error { constructor(path, after) { super('need'); this.path = path; this.after = after; } }
const no = m => { throw new RuleError(m); };
class RuleSet { constructor(items) { this.items = []; for (const x of items) if (!this.has(x)) this.items.push(x); } has(x) { return this.items.some(y => eq(x, y)); } }
class RulePath { constructor(parts) { this.parts = parts; } }
class Duration { constructor(ms) { this.ms = ms; } }
class Diff { constructor(a, b) { this.a = a; this.b = b; } }
class Resource { constructor(path, data) { this.path = path; this.data = data; } }
// For a list query only the fields fixed by its "==" filters are known; touching another is undecidable.
export class PartialMap { constructor(known) { this.known = known; } }
export const UNKNOWN = Symbol('unknown');

/* ---------- parser ---------- */
export function parseRules(source) {
  let i = 0; const s = source;
  const bad = m => { throw new SyntaxError(`Rules line ${s.slice(0, i).split('\n').length}: ${m}`); };
  const ws = () => { for (;;) { while (/\s/.test(s[i] ?? '')) i++; if (s.startsWith('//', i)) { while (i < s.length && s[i] !== '\n') i++; } else if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); if (e < 0) bad('comment'); i = e + 2; } else return; } };
  const at = t => { ws(); return s.startsWith(t, i); };
  const take = t => { if (!at(t)) return false; i += t.length; return true; };
  const need = t => { if (!take(t)) bad(`expected ${t}`); };
  const peekWord = () => { ws(); return /^[A-Za-z_][A-Za-z0-9_]*/.exec(s.slice(i, i + 200))?.[0] ?? ''; };
  const word = () => { const w = peekWord(); if (!w) bad('expected a name'); i += w.length; return w; };
  const keyword = k => { if (peekWord() !== k) return false; i += k.length; return true; };
  function string() {
    const q = s[i++]; let o = '';
    for (;;) {
      if (i >= s.length || s[i] === '\n') bad('string'); const c = s[i++]; if (c === q) return o;
      if (c !== '\\') { o += c; continue; }
      const e = s[i++], simple = {n: '\n', r: '\r', t: '\t', '\\': '\\', "'": "'", '"': '"', '`': '`', '?': '?', b: '\b', f: '\f', v: '\v', a: '\x07'};
      if (has(simple, e)) o += simple[e];
      else if (e === 'u' || e === 'x') { const n = e === 'u' ? 4 : 2, h = s.slice(i, i + n); if (!new RegExp(`^[0-9a-fA-F]{${n}}$`).test(h)) bad('escape'); o += String.fromCharCode(parseInt(h, 16)); i += n; } else bad('escape \\' + e);
    }
  }
  function path() {
    const parts = [];
    while (s[i] === '/') {
      i++;
      if (s.startsWith('$(', i)) { i += 2; parts.push(expr()); need(')'); }
      else { const m = /^[A-Za-z0-9_.()-]*?(?=[/),;\s\]}]|$)/.exec(s.slice(i, i + 200))?.[0]; if (!m) bad('path'); i += m.length; parts.push({k: 'lit', v: m}); }
    }
    return {k: 'path', parts};
  }
  function primary() {
    ws(); const c = s[i];
    if (c === "'" || c === '"') return {k: 'lit', v: string()};
    if (/[0-9]/.test(c)) { const m = /^\d+(\.\d+)?/.exec(s.slice(i, i + 40))[0]; i += m.length; return {k: 'lit', v: Number(m)}; }
    if (c === '/') return path();
    if (take('(')) { const e = expr(); need(')'); return e; }
    if (take('[')) { const items = []; while (!at(']')) { items.push(expr()); if (!take(',')) break; } need(']'); return {k: 'list', items}; }
    if (take('{')) { const items = []; while (!at('}')) { const key = expr(); need(':'); items.push([key, expr()]); if (!take(',')) break; } need('}'); return {k: 'map', items}; }
    const w = word(); if (w === 'true' || w === 'false') return {k: 'lit', v: w === 'true'}; if (w === 'null') return {k: 'lit', v: null};
    return at('(') ? {k: 'call', name: w, args: args()} : {k: 'var', name: w};
  }
  function args() { need('('); const a = []; while (!at(')')) { a.push(expr()); if (!take(',')) break; } need(')'); return a; }
  function postfix() {
    let e = primary();
    for (;;) {
      if (take('.')) { const n = word(); e = at('(') ? {k: 'method', on: e, name: n, args: args()} : {k: 'field', on: e, name: n}; }
      else if (take('[')) { const a = expr(); if (take(':')) { const b = expr(); need(']'); e = {k: 'slice', on: e, a, b}; } else { need(']'); e = {k: 'index', on: e, a}; } }
      else return e;
    }
  }
  function unary() { ws(); if (s[i] === '!' && s[i + 1] !== '=') { i++; return {k: 'not', e: unary()}; } if (s[i] === '-') { i++; return {k: 'neg', e: unary()}; } return postfix(); }
  const chain = (next, ops) => () => { let l = next(); for (;;) { ws(); const op = ops.find(o => /[a-z]/.test(o) ? peekWord() === o : s.startsWith(o, i)); if (!op) return l; i += op.length; l = op === 'is' ? {k: 'is', e: l, type: word()} : {k: 'bin', op, l, r: next()}; } };
  const mul = chain(unary, ['*', '/', '%']), add = chain(mul, ['+', '-']), rel = chain(add, ['==', '!=', '<=', '>=', '<', '>', 'in', 'is']), and = chain(rel, ['&&']), or = chain(and, ['||']);
  function expr() { const c = or(); if (!take('?')) return c; const a = expr(); need(':'); return {k: 'if', c, a, b: expr()}; }
  function fn() { const name = word(); need('('); const params = []; while (!at(')')) { params.push(word()); if (!take(',')) break; } need(')'); need('{'); const lets = []; while (keyword('let')) { const n = word(); need('='); lets.push([n, expr()]); need(';'); } if (!keyword('return')) bad('expected return'); const body = expr(); take(';'); need('}'); return {name, params, lets, body}; }
  function pattern() {
    ws(); const parts = [];
    while (s[i] === '/') { i++; if (s[i] === '{') { i++; const n = word(); const rest = take('=**'); need('}'); parts.push({v: n, rest}); } else { const m = /^[^/\s{}]+/.exec(s.slice(i, i + 200))?.[0]; if (!m) bad('match path'); i += m.length; parts.push({lit: m}); } }
    if (!parts.length || parts.some((p, n) => p.rest && n < parts.length - 1)) bad('match path'); return parts;
  }
  const METHODS = {read: ['get', 'list'], write: ['create', 'update', 'delete']}, SINGLE = ['get', 'list', 'create', 'update', 'delete'];
  function block() {
    need('{'); const b = {fns: Object.create(null), allows: [], matches: []};
    while (!take('}')) {
      const w = word();
      if (w === 'function') { const f = fn(); if (b.fns[f.name]) bad('duplicate function ' + f.name); b.fns[f.name] = f; }
      else if (w === 'match') { const p = pattern(); b.matches.push({pattern: p, ...block()}); }
      else if (w === 'allow') { const m = []; do { const n = word(); if (!METHODS[n] && !SINGLE.includes(n)) bad('allow ' + n); m.push(...(METHODS[n] ?? [n])); } while (take(',')); let e = {k: 'lit', v: true}; if (take(':')) { if (!keyword('if')) bad('expected if'); e = expr(); } take(';'); b.allows.push({methods: new Set(m), e}); }
      else bad('unexpected ' + w);
    }
    return b;
  }
  if (keyword('rules_version')) { need('='); ws(); if (string() !== '2') bad('version 2 only'); take(';'); } else bad('version 2 only');
  if (!keyword('service')) bad('service'); if (word() !== 'cloud' || !take('.') || word() !== 'firestore') bad('service');
  const root = block(); ws(); if (i !== s.length) bad('extra text');
  check(root, []); return root;
}
const FUNCTIONS = {get: 1, exists: 1, getAfter: 1, existsAfter: 1, string: 1, int: 1, float: 1}, GLOBALS = new Set(['request', 'resource', 'duration']);
// Every name and function must resolve when the file loads, not on some later request.
function check(b, scopes) {
  const vars = (b.pattern ?? []).filter(p => p.v).map(p => p.v), here = [...scopes, {vars: new Set(vars), fns: b.fns}];
  const walk = (e, locals) => {
    if (!e || typeof e !== 'object') return; const go = x => walk(x, locals);
    if (e.k === 'var' && !locals.has(e.name) && !GLOBALS.has(e.name) && !here.some(s => s.vars.has(e.name))) throw new SyntaxError('Rules: unknown name ' + e.name);
    if (e.k === 'call') { const f = here.findLast(s => s.fns[e.name])?.fns[e.name]; if ((f ? f.params.length : FUNCTIONS[e.name]) !== e.args.length) throw new SyntaxError('Rules: unknown function ' + e.name); e.args.forEach(go); return; }
    if (e.k === 'method') { if (!(e.on.k === 'var' && e.on.name === 'duration') && !METHOD_NAMES.has(e.name)) throw new SyntaxError('Rules: unknown method ' + e.name); if (e.on.k !== 'var' || e.on.name !== 'duration') go(e.on); e.args.forEach(go); return; }
    if (e.k === 'is' && !TYPES[e.type]) throw new SyntaxError('Rules: unknown type ' + e.type);
    if (e.k === 'map') { e.items.flat().forEach(go); return; }
    for (const v of Object.values(e)) if (Array.isArray(v)) v.forEach(go); else if (v && typeof v === 'object') go(v);
  };
  for (const f of Object.values(b.fns)) { const l = new Set(f.params); for (const [n, e] of f.lets) { walk(e, l); l.add(n); } walk(f.body, l); }
  for (const a of b.allows) walk(a.e, new Set());
  for (const m of b.matches) check(m, here);
}

/* ---------- values ---------- */
function eq(a, b) {
  if (a === UNKNOWN || b === UNKNOWN || a instanceof PartialMap || b instanceof PartialMap) no('undecidable');
  if (a === null || b === null) return a === b;
  if (Array.isArray(a)) return Array.isArray(b) && a.length === b.length && a.every((x, i) => eq(x, b[i]));
  if (a instanceof RuleSet) return b instanceof RuleSet && a.items.length === b.items.length && a.items.every(x => b.has(x));
  if (isMap(a)) { if (!isMap(b)) return false; const k = Object.keys(a); return k.length === Object.keys(b).length && k.every(x => has(b, x) && eq(a[x], b[x])); }
  if (a instanceof Timestamp || a instanceof Bytes) return a.isEqual(b);
  if (a instanceof RulePath) return b instanceof RulePath && a.parts.join('/') === b.parts.join('/');
  if (a instanceof Duration) return b instanceof Duration && a.ms === b.ms;
  return typeof a === typeof b && a === b;
}
const TYPES = {
  bool: v => typeof v === 'boolean', string: v => typeof v === 'string', number: v => typeof v === 'number', int: v => Number.isInteger(v) && !Object.is(v, -0), float: v => typeof v === 'number' && !(Number.isInteger(v) && !Object.is(v, -0)),
  list: v => Array.isArray(v), map: v => isMap(v) || v instanceof PartialMap, set: v => v instanceof RuleSet, bytes: v => v instanceof Bytes, timestamp: v => v instanceof Timestamp, duration: v => v instanceof Duration, path: v => v instanceof RulePath, null: v => v === null,
};
const known = v => v === UNKNOWN ? no('undecidable') : v;
const items = v => Array.isArray(v) ? v : v instanceof RuleSet ? v.items : no('expected a list');
const contains = (l, x) => l.some(y => eq(x, y));
const size = v => typeof v === 'string' ? [...v].length : Array.isArray(v) ? v.length : v instanceof RuleSet ? v.items.length : v instanceof Bytes ? v.bytes_.length : isMap(v) ? Object.keys(v).length : no('size');
const text = v => typeof v === 'string' ? v : no('expected text');
function member(v, k) {
  if (v instanceof PartialMap) return has(v.known, k) ? v.known[k] : no('undecidable');
  if (isMap(v)) return has(v, k) ? v[k] : no('no field ' + k);
  return no('no field ' + k);
}
const patterns = new Map();
function regex(p) { // Rules use RE2: whole-text match, ASCII \s, and "." excludes only a newline
  if (patterns.has(p)) return patterns.get(p);
  let o = '', inClass = false;
  for (let i = 0; i < p.length; i++) {
    const c = p[i];
    if (c === '\\') { const n = p[++i]; o += n === 's' ? (inClass ? '\\t\\n\\f\\r ' : '[\\t\\n\\f\\r ]') : n === 'S' && !inClass ? '[^\\t\\n\\f\\r ]' : /[dDwWbB.*+?^$()[\]{}|/\\tnrf]/.test(n) || (n === '-' && inClass) ? '\\' + n : no('regex escape \\' + n); }
    else if (inClass) { if (c === ']') inClass = false; o += c; }
    else if (c === '[') { inClass = true; o += c; if (p[i + 1] === '^') o += p[++i]; }
    else if (c === '(' && p[i + 1] === '?' && p[i + 2] !== ':') no('regex group');
    else o += c === '.' ? '[^\\n]' : c;
  }
  let r; try { r = new RegExp(`^(?:${o})$`, 'u'); } catch { no('regex'); } patterns.set(p, r); return r;
}
const keysOf = d => { if (!isMap(d.a) || !isMap(d.b)) no('undecidable'); const a = Object.keys(d.a), b = Object.keys(d.b); return {added: a.filter(k => !has(d.b, k)), removed: b.filter(k => !has(d.a, k)), changed: a.filter(k => has(d.b, k) && !eq(d.a[k], d.b[k])), same: a.filter(k => has(d.b, k) && eq(d.a[k], d.b[k]))}; };
const METHOD_TABLE = {
  size: (v) => size(v),
  get: (v, k, d) => { if (Array.isArray(k)) { let x = v; for (const p of k) { if (!(isMap(x) || x instanceof PartialMap)) return d; x = METHOD_TABLE.get(x, p, UNSET); if (x === UNSET) return d; } return x; } if (v instanceof PartialMap) return member(v, text(k)); return isMap(v) ? (has(v, text(k)) ? v[k] : d) : no('get'); },
  keys: v => isMap(v) ? new RuleSet(Object.keys(v)) : no('keys'), values: v => isMap(v) ? Object.values(v) : no('values'),
  diff: (a, b) => a instanceof RuleSet ? no('diff') : new Diff(a, b),
  affectedKeys: d => { const k = keysOf(d); return new RuleSet([...k.added, ...k.removed, ...k.changed]); }, addedKeys: d => new RuleSet(keysOf(d).added), removedKeys: d => new RuleSet(keysOf(d).removed), changedKeys: d => new RuleSet(keysOf(d).changed), unchangedKeys: d => new RuleSet(keysOf(d).same),
  hasOnly: (v, l) => { const b = items(l); return items(v).every(x => contains(b, x)); }, hasAll: (v, l) => { const a = items(v); return items(l).every(x => contains(a, x)); }, hasAny: (v, l) => { const b = items(l); return items(v).some(x => contains(b, x)); },
  toSet: v => new RuleSet(items(v)), removeAll: (v, l) => { const b = items(l); return Array.isArray(v) ? v.filter(x => !contains(b, x)) : no('removeAll'); }, concat: (v, l) => Array.isArray(v) && Array.isArray(l) ? [...v, ...l] : no('concat'), join: (v, s) => Array.isArray(v) ? v.map(text).join(text(s)) : no('join'),
  difference: (a, b) => a instanceof RuleSet && b instanceof RuleSet ? new RuleSet(a.items.filter(x => !b.has(x))) : no('set'), union: (a, b) => a instanceof RuleSet && b instanceof RuleSet ? new RuleSet([...a.items, ...b.items]) : no('set'), intersection: (a, b) => a instanceof RuleSet && b instanceof RuleSet ? new RuleSet(a.items.filter(x => b.has(x))) : no('set'),
  matches: (v, p) => regex(text(p)).test(text(v)), lower: v => text(v).toLowerCase(), upper: v => text(v).toUpperCase(), trim: v => text(v).trim(),
  toMillis: v => v instanceof Timestamp ? Math.floor(v.toMillis()) : no('toMillis'),
};
const UNSET = Symbol('unset'), METHOD_NAMES = new Set(Object.keys(METHOD_TABLE));
const ARITY = {get: 2, size: 0, keys: 0, values: 0, lower: 0, upper: 0, trim: 0, toSet: 0, toMillis: 0, affectedKeys: 0, addedKeys: 0, removedKeys: 0, changedKeys: 0, unchangedKeys: 0};

/* ---------- decisions ---------- */
export function decide(root, {method, path, auth, time, resource, after, lookup, unknownId = false, query = null}) {
  const parts = ['databases', '(default)', 'documents', ...path];
  const wrap = (p, d) => d === null || d === undefined ? null : new Resource(p, d);
  const request = {auth: auth ? {uid: auth.uid, token: auth.token ?? {}} : null, method, time, path: new RulePath(parts), resource: wrap(parts, after), ...(query ? {query} : {})};
  const base = {request, resource: wrap(parts, resource), duration: null};
  let steps = 0;
  const boolean = v => typeof v === 'boolean' ? v : no('expected true or false');
  const docPath = v => { if (!(v instanceof RulePath) || v.parts.slice(0, 3).join('/') !== 'databases/(default)/documents' || (v.parts.length - 3) % 2 || v.parts.length < 5) no('document path'); return v.parts.slice(3).join('/'); };
  const read = (v, isAfter) => { const p = docPath(v), d = lookup(p, isAfter); if (d === undefined) throw new NeedDocument(p, isAfter); return wrap(v.parts, d); };
  const BUILTIN = {get: v => read(v, false), exists: v => read(v, false) !== null, getAfter: v => read(v, true), existsAfter: v => read(v, true) !== null,
    string: v => typeof v === 'string' ? v : typeof v === 'number' || typeof v === 'boolean' || v === null ? String(v) : no('string'), int: v => { const n = typeof v === 'number' ? Math.trunc(v) : /^-?\d+$/.test(text(v)) ? Number(v) : no('int'); return n; }, float: v => { const n = Number(typeof v === 'number' ? v : text(v)); return Number.isNaN(n) ? no('float') : n; }};
  function ev(e, env) {
    if (++steps > 200000) no('too complex');
    switch (e.k) {
      case 'lit': return e.v;
      case 'var': { for (let s = env; s; s = s.up) if (has(s.vars, e.name)) return known(s.vars[e.name]); return no('unknown name'); }
      case 'list': return e.items.map(x => ev(x, env));
      case 'map': { const o = {}; for (const [k, v] of e.items) Object.defineProperty(o, text(ev(k, env)), {value: ev(v, env), enumerable: true, configurable: true, writable: true}); return o; }
      case 'path': return new RulePath(e.parts.flatMap(p => { const v = ev(p, env); if (v instanceof RulePath) return v.parts; const t = typeof v === 'number' ? String(v) : text(v); if (!t || t.includes('/')) no('path part'); return [t]; }));
      case 'not': return !boolean(ev(e.e, env));
      case 'neg': { const v = ev(e.e, env); return typeof v === 'number' ? 0 - v : no('number'); }
      case 'if': return ev(boolean(ev(e.c, env)) ? e.a : e.b, env);
      case 'is': return TYPES[e.type](ev(e.e, env));
      case 'field': { const v = ev(e.on, env); if (v instanceof Resource) return e.name === 'data' ? v.data : e.name === 'id' ? (unknownId && v === base.resource ? no('undecidable') : v.path.at(-1)) : e.name === '__name__' && !unknownId ? new RulePath(v.path) : no('resource field'); return member(v, e.name); }
      case 'index': { const v = ev(e.on, env), k = ev(e.a, env); if (Array.isArray(v)) return Number.isInteger(k) && k >= 0 && k < v.length ? v[k] : no('index'); if (v instanceof RulePath) return Number.isInteger(k) && k >= 0 && k < v.parts.length ? v.parts[k] : no('index'); return member(v, text(k)); }
      case 'slice': { const v = ev(e.on, env), a = ev(e.a, env), b = ev(e.b, env); return (Array.isArray(v) || typeof v === 'string') && Number.isInteger(a) && Number.isInteger(b) && a >= 0 && a <= b && b <= v.length ? v.slice(a, b) : no('slice'); }
      case 'method': {
        if (e.on.k === 'var' && e.on.name === 'duration') { const [n, u] = e.args.map(a => ev(a, env)), ms = {w: 604800000, d: 86400000, h: 3600000, m: 60000, s: 1000, ms: 1}; return e.name === 'value' && Number.isInteger(n) && has(ms, u) ? new Duration(n * ms[u]) : no('duration'); }
        const v = ev(e.on, env); if (e.args.length !== (ARITY[e.name] ?? 1)) no('arguments'); if (v === null) no('null');
        if (v instanceof Diff !== /Keys$/.test(e.name)) no(e.name);
        return METHOD_TABLE[e.name](v, ...e.args.map(a => ev(a, env)));
      }
      case 'call': {
        for (let s = env; s; s = s.up) if (s.fns?.[e.name]) {
          const f = s.fns[e.name], vars = Object.create(null); if ((env.depth ?? 0) > 20) no('call depth');
          e.args.forEach((a, i) => { vars[f.params[i]] = ev(a, env); }); const inner = {vars, up: s, depth: (env.depth ?? 0) + 1};
          for (const [n, x] of f.lets) vars[n] = ev(x, inner); return ev(f.body, inner);
        }
        return BUILTIN[e.name](ev(e.args[0], env));
      }
      case 'bin': return binary(e, env);
    }
    return no('expression');
  }
  function binary(e, env) {
    if (e.op === '&&' || e.op === '||') { // one side failing does not matter when the other settles it
      const settles = e.op === '||'; let error;
      for (const side of [e.l, e.r]) try { if (boolean(ev(side, env)) === settles) return settles; } catch (x) { if (!(x instanceof RuleError)) throw x; error ??= x; }
      if (error) throw error; return !settles;
    }
    const a = ev(e.l, env), b = ev(e.r, env);
    if (e.op === '==') return eq(a, b); if (e.op === '!=') return !eq(a, b);
    if (e.op === 'in') return b instanceof PartialMap ? (has(b.known, text(a)) ? true : no('undecidable')) : isMap(b) ? typeof a === 'string' && has(b, a) : contains(items(b), a);
    if (['<', '<=', '>', '>='].includes(e.op)) {
      let c; if (typeof a === 'number' && typeof b === 'number') { if (Number.isNaN(a) || Number.isNaN(b)) return false; c = a - b; if (Number.isNaN(c)) c = 0; } else if (typeof a === 'string' && typeof b === 'string') c = compareText(a, b); else if (a instanceof Timestamp && b instanceof Timestamp) c = compare(a, b); else if (a instanceof Duration && b instanceof Duration) c = a.ms - b.ms; else no('cannot compare');
      return e.op === '<' ? c < 0 : e.op === '<=' ? c <= 0 : e.op === '>' ? c > 0 : c >= 0;
    }
    if (typeof a === 'number' && typeof b === 'number') {
      if (e.op === '+') return a + b; if (e.op === '-') return a - b; if (e.op === '*') return a * b; if (b === 0) no('division'); if (e.op === '%') return a % b;
      return Number.isInteger(a) && Number.isInteger(b) ? Math.trunc(a / b) : a / b;
    }
    if (e.op === '+') { if (typeof a === 'string' && typeof b === 'string') return a + b; if (Array.isArray(a) && Array.isArray(b)) return [...a, ...b]; }
    const shift = (t, ms) => Timestamp.fromMillis(t.toMillis() + ms);
    if (a instanceof Timestamp && b instanceof Duration && '+-'.includes(e.op)) return shift(a, e.op === '+' ? b.ms : -b.ms); if (a instanceof Duration && b instanceof Timestamp && e.op === '+') return shift(b, a.ms); if (a instanceof Timestamp && b instanceof Timestamp && e.op === '-') return new Duration(a.toMillis() - b.toMillis());
    return no('operator ' + e.op);
  }
  function visit(b, from, env) {
    const scope = {vars: Object.create(null), fns: b.fns, up: env}; let i = from;
    for (const p of b.pattern ?? []) {
      if (p.rest) { scope.vars[p.v] = new RulePath(parts.slice(i)); i = parts.length; }
      else { if (i >= parts.length || (p.lit !== undefined && p.lit !== parts[i])) return false; if (p.v) scope.vars[p.v] = unknownId && i === parts.length - 1 ? UNKNOWN : parts[i]; i++; }
    }
    if (i === parts.length) for (const a of b.allows) if (a.methods.has(method)) try { if (ev(a.e, scope) === true) return true; } catch (x) { if (!(x instanceof RuleError)) throw x; }
    return b.matches.some(m => visit(m, i, scope));
  }
  return visit(root, 0, {vars: Object.assign(Object.create(null), base), up: null});
}
