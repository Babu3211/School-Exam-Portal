// Firebase's REST form -> the same stored form the new server writes. Anything it cannot carry exactly stops the move.
// Pure conversion: no network and no credentials here.
import {encode, Timestamp, Bytes, put} from '../values.mjs';
export function fromFirestore(v, seen = {}) {
  const [kind] = Object.keys(v), x = v[kind], note = k => { seen[k] = (seen[k] ?? 0) + 1; };
  switch (kind) {
    case 'nullValue': return null; case 'booleanValue': case 'stringValue': return x;
    case 'integerValue': { const n = Number(x); if (!Number.isSafeInteger(n)) throw Error('A whole number is too large to move exactly'); return n; }
    case 'doubleValue': { const n = Number(x); if (Number.isInteger(n)) note('whole numbers stored as decimals'); return n; }
    case 'timestampValue': { const m = /^(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d)(?:\.(\d{1,9}))?Z$/.exec(x); if (!m) throw Error('Unreadable time'); return new Timestamp(Date.parse(m[1] + 'Z') / 1000, Number((m[2] ?? '').padEnd(9, '0'))); }
    case 'bytesValue': return Bytes.fromBase64String(x);
    case 'arrayValue': return (x.values ?? []).map(y => fromFirestore(y, seen));
    case 'mapValue': return fields(x.fields, seen);
  }
  throw Error('Unsupported kind of value: ' + kind);
}
export const fields = (f, seen) => Object.keys(f ?? {}).sort().reduce((o, k) => put(o, k, fromFirestore(f[k], seen)), {});
export const recordData = (doc, seen) => encode(fields(doc.fields, seen));
export function account(u) {
  if (!u.email) throw Error('An account has no email'); const other = (u.providerUserInfo ?? []).filter(p => p.providerId !== 'password');
  return {uid: u.localId, email: u.email.toLowerCase(), displayName: u.displayName ?? null, disabled: u.disabled === true, emailVerified: u.emailVerified === true, password: u.passwordHash && u.salt ? {kind: 'firebase', hash: Buffer.from(u.passwordHash, 'base64').toString('base64'), salt: Buffer.from(u.salt, 'base64').toString('base64')} : null, ...(other.length ? {otherLogin: true} : {})};
}
