// PostgreSQL storage. A save is one SERIALIZABLE transaction: two people saving at once cannot overwrite silently.
import {encode, decode, fail} from './values.mjs';
export const SCHEMA = `
create table if not exists smss_records(path text collate "C" primary key, parent text collate "C" not null, data jsonb not null, version bigint not null);
create index if not exists smss_records_parent on smss_records(parent, path);
create sequence if not exists smss_version;
create table if not exists smss_accounts(uid text primary key, email text unique not null, account jsonb not null);
create table if not exists smss_sessions(id text primary key, uid text not null, expires bigint not null);
create index if not exists smss_sessions_expires on smss_sessions(expires);`;
export async function prepareDatabase(pool) { const c = await pool.connect(); try { await c.query('begin'); await c.query('select pg_advisory_xact_lock(47470001)'); await c.query(SCHEMA); await c.query('commit'); } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); } }
const parent = p => p.slice(0, p.lastIndexOf('/')), text = data => { const s = JSON.stringify(encode(data)); if (/(^|[^\\])(\\\\)*\\u0000/.test(s)) throw fail('invalid-argument', 'Text contains an unsupported character'); return s; };
const row = r => ({path: r.path, data: decode(r.data), version: String(r.version)});
export function pgStorage(pool) {
  function session(c) {
    return {
      async read(paths) { const {rows} = await c.query({name: 'smss-read', text: 'select path, data, version from smss_records where path = any($1::text[])', values: [paths]}); const m = new Map(paths.map(p => [p, null])); for (const r of rows) m.set(r.path, row(r)); return m; },
      async list(collection, q) { // plain "field == value" filters run in the database; the caller still checks every filter
        const same = {}; for (const f of q?.filters ?? []) if (f.op === '==' && f.field?.length === 1 && f.field[0] !== '@' && ['string', 'boolean'].includes(typeof f.value) && !(typeof f.value === 'string' && f.value.includes('\0')) && !Object.hasOwn(same, f.field[0])) Object.defineProperty(same, f.field[0], {value: f.value, enumerable: true, configurable: true});
        const {rows} = await c.query({name: 'smss-list', text: `select path, data, version from smss_records where parent = $1 and (case when data ? '@' then true else data @> $2::jsonb end)`, values: [collection, JSON.stringify(same)]}); return rows.map(row); },
      async write(after) {
        const gone = [], keep = []; for (const [p, d] of after) if (d === null) gone.push(p); else keep.push([p, text(d)]);
        if (gone.length) await c.query('delete from smss_records where path = any($1::text[])', [gone]);
        if (keep.length) await c.query(`insert into smss_records(path, parent, data, version) select p, x, d::jsonb, v.n from unnest($1::text[], $2::text[], $3::text[]) u(p, x, d), (select nextval('smss_version') n) v on conflict(path) do update set data = excluded.data, version = excluded.version`, [keep.map(k => k[0]), keep.map(k => parent(k[0])), keep.map(k => k[1])]);
      },
    };
  }
  return {async transaction(readOnly, work) {
    for (let attempt = 1; ; attempt++) {
      let c; try { c = await pool.connect(); } catch { throw fail('unavailable', 'Database unavailable'); }
      let broken;
      try { await c.query(readOnly ? 'begin isolation level repeatable read read only' : 'begin isolation level serializable'); const r = await work(session(c)); await c.query('commit'); return r; }
      catch (e) { await c.query('rollback').catch(x => { broken = x; }); if (!['40001', '40P01'].includes(e.code)) throw e; if (attempt >= 8) throw fail('aborted', 'Too much contention on these records. Please try again.'); }
      finally { c.release(broken); }
      await new Promise(r => setTimeout(r, Math.random() * 20 * 2 ** attempt));
    }
  }};
}
export function pgAccounts(pool) {
  const one = async (sql, v) => (await pool.query(sql, v)).rows[0]?.account ?? null;
  return {
    async addAccount(a) { return (await pool.query('insert into smss_accounts(uid, email, account) values($1, $2, $3::jsonb) on conflict do nothing', [a.uid, a.email, JSON.stringify(a)])).rowCount === 1; },
    byEmail: e => one('select account from smss_accounts where email = $1', [e]), byUid: u => one('select account from smss_accounts where uid = $1', [u]),
    async addSession(s) { await pool.query('delete from smss_sessions where expires < $1', [Date.now()]); await pool.query('insert into smss_sessions values($1, $2, $3)', [s.id, s.uid, s.expires]); },
    async session(id) { const r = (await pool.query('select uid, expires from smss_sessions where id = $1', [id])).rows[0]; return r ? {uid: r.uid, expires: Number(r.expires)} : null; }, async endSession(id) { await pool.query('delete from smss_sessions where id = $1', [id]); },
    async takeSession(id) { return (await pool.query('delete from smss_sessions where id = $1', [id])).rowCount === 1; }, async setPassword(u, p) { await pool.query(`update smss_accounts set account = jsonb_set(account, '{password}', $2::jsonb) where uid = $1`, [u, JSON.stringify(p)]); }, async endAll(u) { await pool.query('delete from smss_sessions where uid = $1', [u]); },
  };
}
