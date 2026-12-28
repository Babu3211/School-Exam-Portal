// Daily backup, proved by loading it back, and an all-or-nothing restore.
// Files stay in a private folder outside the website. They hold all records and password hashes: treat them like the database.
import {createReadStream, createWriteStream} from 'node:fs'; import {mkdir, readdir, rename, unlink, readFile, stat} from 'node:fs/promises'; import {join} from 'node:path'; import {createGzip, createGunzip} from 'node:zlib'; import {createInterface} from 'node:readline'; import {once} from 'node:events'; import {createHash} from 'node:crypto';
const NAME = /^smss-(\d{4})(\d\d)(\d\d)-(\d{6})\.jsonl\.gz$/, LOCK = 47470002;
async function* rows(c, suffix = '') { // fixed order and PostgreSQL's own JSON text, so equal data gives equal lines
  for (let last = ''; ;) { const {rows: r} = await c.query(`select path, data::text d, version::text v from smss_records${suffix} where path > $1 collate "C" order by path collate "C" limit 500`, [last]); for (const x of r) yield JSON.stringify(['r', x.path, x.d, x.v]); if (r.length < 500) break; last = r.at(-1).path; }
  for (let last = ''; ;) { const {rows: r} = await c.query(`select uid, account::text a from smss_accounts${suffix} where uid > $1 collate "C" order by uid collate "C" limit 500`, [last]); for (const x of r) yield JSON.stringify(['a', x.uid, x.a]); if (r.length < 500) break; last = r.at(-1).uid; }
}
async function inTransaction(pool, mode, work) { const c = await pool.connect(); let broken; try { await c.query('begin' + mode); await c.query('set local statement_timeout = 0'); const r = await work(c); await c.query('commit'); return r; } catch (e) { await c.query('rollback').catch(x => { broken = x; }); throw e; } finally { c.release(broken); } }
const summary = () => { const h = createHash('sha256'), s = {records: 0, accounts: 0}; return {add(line) { h.update(line + '\n'); s[line.startsWith('["r"') ? 'records' : 'accounts']++; }, end: () => ({...s, sha256: h.digest('hex')})}; };
async function* lines(file) { // yields data lines, then checks the closing summary: a cut or altered file is refused
  const source = createReadStream(file), zip = source.pipe(createGunzip()); source.on('error', e => zip.destroy(e)); const sum = summary(); let head = false, foot = null;
  for await (const line of createInterface({input: zip, crlfDelay: Infinity})) { if (foot) throw Error('Backup damaged'); const v = JSON.parse(line); if (!head) { if (v.smssBackup !== 1) throw Error('Not a SMSS backup'); head = true; } else if (Array.isArray(v)) { sum.add(line); yield v; } else foot = v; }
  const got = sum.end(); if (!foot || foot.sha256 !== got.sha256 || foot.records !== got.records || foot.accounts !== got.accounts) throw Error('Backup damaged');
}
export const readBackup = lines;
async function load(c, file, suffix) {
  let r = [], a = []; const flush = async () => {
    if (r.length) await c.query(`insert into smss_records${suffix}(path, parent, data, version) select p, left(p, length(p) - position('/' in reverse(p))), d::jsonb, v::bigint from unnest($1::text[], $2::text[], $3::text[]) u(p, d, v)`, [r.map(x => x[1]), r.map(x => x[2]), r.map(x => x[3])]);
    if (a.length) await c.query(`insert into smss_accounts${suffix}(uid, email, account) select u, d::jsonb ->> 'email', d::jsonb from unnest($1::text[], $2::text[]) x(u, d)`, [a.map(x => x[1]), a.map(x => x[2])]); r = []; a = []; };
  for await (const v of lines(file)) { (v[0] === 'r' ? r : a).push(v); if (r.length + a.length >= 500) await flush(); } await flush();
}
const digest = async (c, suffix) => { const s = summary(); for await (const l of rows(c, suffix)) s.add(l); return s.end(); };
export const verifyBackup = (pool, file) => inTransaction(pool, '', async c => {
  await c.query('create temp table smss_records_check(like smss_records including all) on commit drop'); await c.query('create temp table smss_accounts_check(like smss_accounts including all) on commit drop');
  await load(c, file, '_check'); const s = await digest(c, '_check'), want = createHash('sha256'); for await (const v of lines(file)) want.update(JSON.stringify(v) + '\n'); if (want.digest('hex') !== s.sha256) throw Error('Backup did not load back identically'); return s;
});
export async function createBackup(pool, dir, now = new Date(), keepAlso = null) {
  await mkdir(dir, {recursive: true, mode: 0o700}); const have = new Set(await readdir(dir)); while (have.has(`smss-${now.toISOString().replace(/\D/g, '').replace(/^(\d{8})(\d{6}).*/, '$1-$2')}.jsonl.gz`)) now = new Date(now.getTime() + 1000); // never replace an earlier backup
  const t = now.toISOString().replace(/\D/g, ''), name = `smss-${t.slice(0, 8)}-${t.slice(8, 14)}.jsonl.gz`, part = join(dir, name + '.part');
  const made = await inTransaction(pool, ' isolation level repeatable read read only', async c => {
    const zip = createGzip(), out = zip.pipe(createWriteStream(part, {mode: 0o600})), done = once(out, 'finish'), sum = summary(); done.catch(() => {}); zip.on('error', () => {});
    const put = async s => { if (!zip.write(s + '\n')) await once(zip, 'drain'); };
    await put(JSON.stringify({smssBackup: 1, at: now.toISOString()})); for await (const l of rows(c)) { sum.add(l); await put(l); } const s = sum.end(); await put(JSON.stringify(s)); zip.end(); await done; return s;
  });
  await verifyBackup(pool, part); await rename(part, join(dir, name)); await prune(dir, [name, keepAlso]); return {name, ...made};
}
export async function listBackups(dir) { return (await readdir(dir).catch(() => [])).filter(n => NAME.test(n)).sort(); }
async function prune(dir, always) { // newest 3 always, one a day for 14 days, one a month for 12 months
  const all = (await listBackups(dir)).reverse(), days = new Set(), months = new Set(), keep = new Set([...all.slice(0, 3), ...always]);
  for (const n of all) { const [, y, m, d] = NAME.exec(n); if (days.size < 14 && !days.has(y + m + d)) { days.add(y + m + d); keep.add(n); } if (months.size < 12 && !months.has(y + m)) { months.add(y + m); keep.add(n); } }
  for (const n of all) if (!keep.has(n)) await unlink(join(dir, n)); for (const n of await readdir(dir)) if (n.endsWith('.part') && Date.now() - (await stat(join(dir, n))).mtimeMs > 86400000) await unlink(join(dir, n));
}
export async function restoreBackup(pool, dir, name) { // takes a fresh backup first; then everything changes together or nothing does
  if (!NAME.test(name)) throw Error('Unknown backup name'); const file = join(dir, name), wanted = await verifyBackup(pool, file), before = await createBackup(pool, dir, new Date(), name);
  await inTransaction(pool, '', async c => {
    await c.query('lock table smss_records, smss_accounts, smss_sessions in access exclusive mode'); await c.query('delete from smss_records'); await c.query('delete from smss_accounts'); await c.query('delete from smss_sessions');
    await load(c, file, ''); if ((await digest(c, '')).sha256 !== wanted.sha256) throw Error('Restore check failed'); await c.query(`select setval('smss_version', greatest((select last_value from smss_version), (select coalesce(max(version), 1) from smss_records)))`);
  }); return {...wanted, savedBefore: before.name};
}
// Runs inside the website program: at start and every 10 minutes it looks whether a backup is due. One process at a time.
export function startBackups({pool, dir, home, log}) {
  const state = {last: null, restored: null}; let busy = false;
  async function look() {
    if (busy) return; busy = true; let c;
    try {
      c = await pool.connect(); const got = (await c.query('select pg_try_advisory_lock($1) ok', [LOCK])).rows[0].ok;
      if (got) try {
        const request = join(home, 'maintenance-request.json'); let r = null; try { r = JSON.parse(await readFile(request, 'utf8')); } catch {}
        if (r) await unlink(request); // taken once, whatever happens next
        if (r?.do === 'restore') { const x = await restoreBackup(pool, dir, String(r.file)); state.restored = {file: r.file, records: x.records, accounts: x.accounts}; }
        const newest = (await listBackups(dir)).at(-1), at = newest && Date.parse(NAME.exec(newest).slice(1, 4).join('-') + 'T' + NAME.exec(newest)[4].replace(/(..)(..)(..)/, '$1:$2:$3Z'));
        if (r?.do === 'backup' || !at || Date.now() - at > 23.5 * 3600000) await createBackup(pool, dir);
      } finally { await c.query('select pg_advisory_unlock($1)', [LOCK]); }
      state.last = (await listBackups(dir)).at(-1) ?? null;
    } catch (e) { log(e); } finally { c?.release(); busy = false; }
  }
  setTimeout(look, 1500).unref(); setInterval(look, 600000).unref(); return state;
}
