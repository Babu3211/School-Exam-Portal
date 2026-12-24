// Live V47 -> an EMPTY PostgreSQL database, then every record is read back and compared with what Firebase sent.
// Read-only towards Firebase. Logs are public: counts only.
import {recordData, account} from './convert.mjs'; import {decode, Timestamp, Bytes, isMap} from '../values.mjs';
export function back(v) { // the reverse direction, written separately, so a conversion mistake cannot hide itself
  if (v === null) return 'null'; if (typeof v === 'boolean') return 'b' + v; if (typeof v === 'string') return 's' + JSON.stringify(v); if (typeof v === 'number') return 'n' + (Object.is(v, -0) ? '-0' : v);
  if (v instanceof Timestamp) return `t${v.seconds}.${String(v.nanoseconds).padStart(9, '0')}`; if (v instanceof Bytes) return 'y' + Buffer.from(v.toUint8Array()).toString('base64'); if (Array.isArray(v)) return '[' + v.map(back).join() + ']';
  if (isMap(v)) return '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + back(v[k])).join() + '}'; throw Error('kind');
}
export function raw(v) {
  if ('nullValue' in v) return 'null'; if ('booleanValue' in v) return 'b' + v.booleanValue; if ('stringValue' in v) return 's' + JSON.stringify(v.stringValue); if ('integerValue' in v) return 'n' + BigInt(v.integerValue); if ('doubleValue' in v) return 'n' + (Object.is(Number(v.doubleValue), -0) ? '-0' : Number(v.doubleValue));
  if ('timestampValue' in v) { const [a, f = ''] = v.timestampValue.slice(0, -1).split('.'); return `t${Date.parse(a + 'Z') / 1000}.${f.padEnd(9, '0')}`; } if ('bytesValue' in v) return 'y' + Buffer.from(v.bytesValue, 'base64').toString('base64'); if ('arrayValue' in v) return '[' + (v.arrayValue.values ?? []).map(raw).join() + ']';
  if ('mapValue' in v) { const f = v.mapValue.fields ?? {}; return '{' + Object.keys(f).sort().map(k => JSON.stringify(k) + ':' + raw(f[k])).join() + '}'; } throw Error('kind');
}
export async function move({firebase, pool, storage, accountStore}) {
  if ((await pool.query('select (select count(*) from smss_records) + (select count(*) from smss_accounts) n')).rows[0].n !== '0') throw Error('The target database is not empty');
  const sent = new Map(), seen = {}; let batch = new Map(); const flush = async () => { if (batch.size) await storage.transaction(false, tx => tx.write(batch)); batch = new Map(); };
  for await (const d of firebase.records()) { const path = d.name.slice(firebase.docs.length + 1); if (sent.has(path)) throw Error('A record arrived twice'); batch.set(path, decode(recordData(d, seen))); sent.set(path, raw({mapValue: {fields: d.fields ?? {}}})); if (batch.size >= 100) await flush(); } await flush();
  const people = []; for await (const u of firebase.accounts()) { const a = account(u); if (!await accountStore.addAccount(a)) throw Error('Two accounts share an email'); people.push(a); }
  let same = 0; const paths = [...sent.keys()]; for (let i = 0; i < paths.length; i += 200) { const part = paths.slice(i, i + 200), got = await storage.transaction(true, tx => tx.read(part)); for (const p of part) if (got.get(p) && back(got.get(p).data) === sent.get(p)) same++; }
  let accountsSame = 0; for (const a of people) { const b = await accountStore.byUid(a.uid); if (b && b.email === a.email && b.disabled === a.disabled && b.password?.hash === a.password?.hash && b.password?.salt === a.password?.salt) accountsSame++; }
  // every active member and Super Admin must still have a login with the same ID
  const ids = new Set(people.map(a => a.uid)), members = paths.filter(p => /^schools\/[^/]+\/members\/[^/]+$/.test(p) || /^v47_super_admins\/[^/]+$/.test(p)), orphans = members.filter(p => !ids.has(p.split('/').at(-1))).length;
  const stored = Number((await pool.query('select count(*) n from smss_records')).rows[0].n); return {sent: sent.size, stored, same, accounts: people.length, accountsSame, withPassword: people.filter(a => a.password).length, members: members.length, orphans, notes: seen};
}
