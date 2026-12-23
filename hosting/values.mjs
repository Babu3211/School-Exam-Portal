// Values shared by the browser client, the server and the Rules engine.
export class Timestamp {
  constructor(seconds, nanoseconds) {
    if (!Number.isInteger(seconds) || !Number.isInteger(nanoseconds) || nanoseconds < 0 || nanoseconds > 999999999 || Math.abs(seconds) > 253402300799) throw fail('invalid-argument', 'Invalid timestamp');
    this.seconds = seconds; this.nanoseconds = nanoseconds;
  }
  static fromMillis(ms) { const s = Math.floor(ms / 1000); return new Timestamp(s, Math.floor((ms - s * 1000) * 1000) * 1000); }
  static fromDate(d) { return Timestamp.fromMillis(d.getTime()); }
  static now() { return Timestamp.fromMillis(Date.now()); }
  toMillis() { return this.seconds * 1000 + this.nanoseconds / 1e6; }
  toDate() { return new Date(this.toMillis()); }
  isEqual(o) { return o instanceof Timestamp && o.seconds === this.seconds && o.nanoseconds === this.nanoseconds; }
  valueOf() { return String(this.seconds + 62135596800).padStart(12, '0') + '.' + String(this.nanoseconds).padStart(9, '0'); }
  toJSON() { return {seconds: this.seconds, nanoseconds: this.nanoseconds}; }
}
export class Bytes {
  constructor(u8) { this.bytes_ = u8; }
  static fromUint8Array(u) { return new Bytes(Uint8Array.from(u)); }
  static fromBase64String(s) { try { return new Bytes(Uint8Array.from(atob(s), c => c.charCodeAt(0))); } catch { throw fail('invalid-argument', 'Invalid base64'); } }
  toUint8Array() { return Uint8Array.from(this.bytes_); }
  toBase64() { let s = ''; for (let i = 0; i < this.bytes_.length; i += 8192) s += String.fromCharCode(...this.bytes_.subarray(i, i + 8192)); return btoa(s); }
  isEqual(o) { return o instanceof Bytes && o.bytes_.length === this.bytes_.length && o.bytes_.every((b, i) => b === this.bytes_[i]); }
}
export class FirebaseError extends Error {
  constructor(code, message) { super(message); this.name = 'FirebaseError'; this.code = code; }
}
export const fail = (code, message) => new FirebaseError(code, message);
export const isMap = v => v !== null && typeof v === 'object' && [Object.prototype, null].includes(Object.getPrototypeOf(v));
// A plain-object write to "__proto__" changes the prototype, so own keys are always defined.
export const put = (o, k, v) => { Object.defineProperty(o, k, {value: v, enumerable: true, configurable: true, writable: true}); return o; };
export const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

export function compareText(a, b) { // UTF-8 byte order, as Firestore sorts
  const n = Math.min(a.length, b.length);
  for (let i = 0; i < n; i++) { let x = a.charCodeAt(i), y = b.charCodeAt(i); if (x !== y) { if (x >= 0xd800 && y >= 0xd800) { x += x >= 0xe000 ? -0x800 : 0x2000; y += y >= 0xe000 ? -0x800 : 0x2000; } return x - y; } }
  return a.length - b.length;
}
const rank = v => v === null ? 0 : typeof v === 'boolean' ? 1 : typeof v === 'number' ? 2 : v instanceof Timestamp ? 3 : typeof v === 'string' ? 4 : v instanceof Bytes ? 5 : Array.isArray(v) ? 8 : isMap(v) ? 9 : 10;
export const sameKind = (a, b) => rank(a) === rank(b);
export function compare(a, b) {
  const r = rank(a) - rank(b); if (r) return r;
  switch (rank(a)) {
    case 0: return 0;
    case 1: return a - b;
    case 2: return Number.isNaN(a) ? (Number.isNaN(b) ? 0 : -1) : Number.isNaN(b) ? 1 : a < b ? -1 : a > b ? 1 : 0;
    case 3: return a.seconds - b.seconds || a.nanoseconds - b.nanoseconds;
    case 4: return compareText(a, b);
    case 5: { const n = Math.min(a.bytes_.length, b.bytes_.length); for (let i = 0; i < n; i++) if (a.bytes_[i] !== b.bytes_[i]) return a.bytes_[i] - b.bytes_[i]; return a.bytes_.length - b.bytes_.length; }
    case 8: { for (let i = 0; i < Math.min(a.length, b.length); i++) { const c = compare(a[i], b[i]); if (c) return c; } return a.length - b.length; }
    case 9: { const x = Object.keys(a).sort(compareText), y = Object.keys(b).sort(compareText); for (let i = 0; i < Math.min(x.length, y.length); i++) { const c = compareText(x[i], y[i]) || compare(a[x[i]], b[y[i]]); if (c) return c; } return x.length - y.length; }
  }
  throw fail('invalid-argument', 'Unsupported value');
}
export const equal = (a, b) => sameKind(a, b) && rank(a) < 10 && compare(a, b) === 0;

// JSON with the few types JSON lacks. "@" marks one; a real map using "@" is wrapped.
export function encode(v, depth = 0) {
  if (depth > 20) throw fail('invalid-argument', 'Data nested too deeply');
  if (v === null || typeof v === 'boolean' || typeof v === 'string') return v;
  if (typeof v === 'number') return Number.isFinite(v) && !Object.is(v, -0) ? v : {'@': 'n', v: Object.is(v, -0) ? '-0' : String(v)};
  if (v instanceof Timestamp) return {'@': 't', v: [v.seconds, v.nanoseconds]};
  if (v instanceof Bytes) return {'@': 'b', v: v.toBase64()};
  if (Array.isArray(v)) return Array.from(v, x => encode(x, depth + 1));
  if (!isMap(v)) throw fail('invalid-argument', 'Unsupported field value');
  const o = {}; for (const k of Object.keys(v)) put(o, k, encode(v[k], depth + 1));
  return has(o, '@') ? {'@': 'm', v: o} : o;
}
export function decode(v, depth = 0) {
  if (depth > 42) throw fail('invalid-argument', 'Data nested too deeply');
  if (v === null || ['boolean', 'string', 'number'].includes(typeof v)) return v;
  if (Array.isArray(v)) return v.map(x => decode(x, depth + 1));
  if (typeof v !== 'object') throw fail('invalid-argument', 'Unsupported field value');
  if (has(v, '@')) {
    if (v['@'] === 't' && Array.isArray(v.v) && v.v.length === 2) return new Timestamp(v.v[0], v.v[1]);
    if (v['@'] === 'b' && typeof v.v === 'string') return Bytes.fromBase64String(v.v);
    if (v['@'] === 'n' && ['NaN', 'Infinity', '-Infinity', '-0'].includes(v.v)) return Number(v.v);
    if (v['@'] !== 'm' || !isMap(v.v)) throw fail('invalid-argument', 'Unsupported field value');
    v = v.v;
  }
  const o = {}; for (const k of Object.keys(v)) put(o, k, decode(v[k], depth + 1)); return o;
}
