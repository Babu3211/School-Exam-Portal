'use strict';
// SMSS hosting test: login, one class of Mark Entry and a result page.
// Invented students only. Not connected to Firebase or the live portal.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const {Pool} = require('pg');
const config = JSON.parse(fs.readFileSync(process.env.SMSS_TEST_CONFIG || path.join(__dirname, 'config.json'), 'utf8'));
const pool = new Pool({...config.db, max: 5, connectionTimeoutMillis: 10000, idleTimeoutMillis: 30000});
pool.on('error', () => {}); // an idle connection dropped by the server is replaced on the next query
const SUBJECTS = ['Nepali', 'English', 'Mathematics', 'Science', 'Social Studies'], STUDENTS = 300, CLASS_SIZE = 40;
const PAGE = fs.readFileSync(path.join(__dirname, 'page.html'), 'utf8');

async function prepare() {
  const c = await pool.connect();
  try {
    await c.query('begin');
    await c.query('select pg_advisory_xact_lock(4747)'); // two app processes may start together
    await c.query(`create table if not exists test_students(id int primary key, name text not null, code text unique not null);
      create table if not exists test_marks(student_id int references test_students, subject text, mark numeric(5,2) not null check(mark between 0 and 100),
      saved_at timestamptz not null default now(), primary key(student_id, subject))`);
    await c.query(`insert into test_students select n, 'नमुना विद्यार्थी ' || n, 'TEST-' || lpad(n::text, 3, '0') from generate_series(1, $1::int) n on conflict do nothing`, [STUDENTS]);
    await c.query(`insert into test_marks(student_id, subject, mark) select s.id, x.subject, 35 + (s.id * 7 + x.n * 11) % 60
      from test_students s cross join unnest($1::text[]) with ordinality x(subject, n) on conflict do nothing`, [SUBJECTS]);
    await c.query('commit');
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
let ready; const whenReady = () => ready ??= prepare().catch(e => { ready = null; throw e; });

const same = (a, b) => { const h = x => crypto.createHash('sha256').update(String(x)).digest(); return crypto.timingSafeEqual(h(a), h(b)); };
const sign = expires => crypto.createHmac('sha256', config.sessionSecret).update(String(expires)).digest('hex');
const signedIn = req => {
  const m = /(?:^|;\s*)smss_test=(\d{13})\.([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || '');
  return !!m && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
};
let failures = [];
const bad = (status, message) => Object.assign(Error(message), {status});
async function body(req) {
  if (!/^application\/json\b/.test(req.headers['content-type'] || '')) throw bad(415, 'JSON मात्र');
  let size = 0; const parts = [];
  for await (const p of req) { size += p.length; if (size > 20000) throw bad(413, 'धेरै ठूलो'); parts.push(p); }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { throw bad(400, 'मिलेन'); }
}
function send(res, status, value, headers = {}) {
  const html = typeof value === 'string';
  res.writeHead(status, {'Content-Type': html ? 'text/html; charset=utf-8' : 'application/json; charset=utf-8', 'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff', 'X-Robots-Tag': 'noindex', 'X-Frame-Options': 'DENY', ...headers});
  res.end(html ? value : JSON.stringify(value));
}
async function route(req, res) {
  const url = new URL(req.url, 'http://test'), key = req.method + ' ' + url.pathname;
  if (key === 'GET /') return send(res, 200, PAGE);
  await whenReady();
  if (key === 'GET /health') { await pool.query('select 1'); return send(res, 200, {ok: true, node: process.version}); }
  if (key === 'GET /api/result') {
    const code = String(url.searchParams.get('code') || '').trim().toUpperCase();
    if (!/^TEST-\d{3}$/.test(code)) throw bad(400, 'Result Code TEST-001 जस्तो हुन्छ');
    const {rows} = await pool.query('select s.name, m.subject, m.mark::float mark from test_students s join test_marks m on m.student_id = s.id where s.code = $1 order by m.subject', [code]);
    if (!rows.length) throw bad(404, 'नतिजा भेटिएन');
    return send(res, 200, {name: rows[0].name, marks: rows.map(({subject, mark}) => ({subject, mark}))});
  }
  if (key === 'POST /api/login') {
    failures = failures.filter(t => t > Date.now() - 600000);
    if (failures.length >= 20) throw bad(429, 'केही बेरपछि प्रयास गर्नुहोस्');
    const b = await body(req);
    if (!same(b?.password ?? '', config.loginPassword)) { failures.push(Date.now()); throw bad(401, 'Password मिलेन'); }
    const expires = Date.now() + 4 * 3600000;
    return send(res, 200, {ok: true}, {'Set-Cookie': `smss_test=${expires}.${sign(expires)}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=14400`});
  }
  if (url.pathname === '/api/marks') {
    if (!signedIn(req)) throw bad(401, 'पहिले login गर्नुहोस्');
    if (req.method === 'GET') {
      const subject = url.searchParams.get('subject');
      if (!SUBJECTS.includes(subject)) throw bad(400, 'विषय मिलेन');
      const {rows} = await pool.query('select s.id, s.name, m.mark::float mark from test_students s left join test_marks m on m.student_id = s.id and m.subject = $1 where s.id <= $2 order by s.id', [subject, CLASS_SIZE]);
      return send(res, 200, {students: rows});
    }
    if (req.method === 'POST') {
      const b = await body(req), marks = b?.marks;
      if (!SUBJECTS.includes(b?.subject) || !Array.isArray(marks) || !marks.length || marks.length > CLASS_SIZE
        || new Set(marks.map(x => x?.id)).size !== marks.length
        || !marks.every(x => Number.isInteger(x?.id) && x.id >= 1 && x.id <= CLASS_SIZE && typeof x.mark === 'number' && x.mark >= 0 && x.mark <= 100)) throw bad(400, 'अङ्क 0 देखि 100 सम्म हुनुपर्छ');
      await pool.query(`insert into test_marks(student_id, subject, mark) select u.id, $1, u.mark from unnest($2::int[], $3::numeric[]) u(id, mark)
        on conflict(student_id, subject) do update set mark = excluded.mark, saved_at = now()`, [b.subject, marks.map(x => x.id), marks.map(x => x.mark)]);
      return send(res, 200, {saved: marks.length});
    }
  }
  throw bad(404, 'भेटिएन');
}
const server = http.createServer((req, res) => route(req, res).catch(e => {
  if (!e.status) console.error('request failed:', e.code || e.name);
  if (!res.headersSent) send(res, e.status || 503, {error: e.status ? e.message : 'अहिले काम भएन, फेरि प्रयास गर्नुहोस्'});
}));
server.listen(process.env.PORT || 3000);
