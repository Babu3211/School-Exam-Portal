// "Was it ever saved here?": looks for a school's marks in the daily backups that are not in the portal today.
// Answers with class, subject, term and how many students, never a name or a mark. Only reads.
import {join} from 'node:path'; import {fail, decode} from './values.mjs'; import {listBackups, readBackup} from './backup.mjs';
const PLACES = {spark_reviewed_class_saves: 'saved', class_mark_drafts: 'draft', teacher_mark_drafts: 'draft', class_mark_draft_reviews: 'draft', marks: 'earlier'};
const when = name => name.replace(/^smss-(\d{4})(\d\d)(\d\d)-(\d\d)(\d\d).*/, '$1-$2-$3T$4:$5:00Z');
// One record as {kind, class, subject id, term, student ids}, or null when it holds no marks.
function marksIn(place, d) {
  const m = place === 'spark_reviewed_class_saves' || place === 'class_mark_draft_reviews' ? d.draft : d; if (!m) return null;
  if (place === 'marks') return {kind: PLACES[place], cls: String(d.class ?? d.className ?? ''), subjectId: d.subjectId ?? null, subject: d.subject ?? null, term: String(d.term ?? d.termKey ?? ''), ids: [d.studentId]};
  const ids = Array.isArray(m.entries) ? m.entries.map(e => e.studentId) : Object.keys(m.entries ?? {}); return ids.length ? {kind: PLACES[place], cls: String(m.classId ?? ''), subjectId: m.subjectId ?? null, subject: null, term: String(m.examId ?? ''), ids} : null;
}
export function collector(sid) {
  const root = `schools/${sid}/`, names = new Map(), found = new Map();
  return {names, found, add(path, text) {
    if (!path.startsWith(root)) return; const place = path.slice(root.length).split('/')[0]; if (place !== 'subjects' && !Object.hasOwn(PLACES, place)) return;
    const d = decode(JSON.parse(text)); if (place === 'subjects') { names.set(path.slice(root.length + 9), d.name); return; }
    const m = marksIn(place, d); if (!m) return; const key = [m.cls, m.subjectId ?? m.subject, m.term].join('\n'), g = found.get(key) ?? {...m, ids: new Set(), kinds: new Set()}; for (const x of m.ids) g.ids.add(x); g.kinds.add(m.kind); found.set(key, g);
  }};
}
export function createBackupMarks({backend, pool, dir}) {
  let running = false;
  return {'marks:backups': async ({user, body}) => {
    const a = await user(), sid = String(body.iemisCode ?? ''); if (!a || !/^\d{9}$/.test(sid)) throw fail('permission-denied', 'Login required');
    const [m] = await backend.get({unrestricted: true, auth: null}, [`schools/${sid}/members/${a.uid}`]); if (m.data?.active !== true || m.data.role !== 'school_admin') throw fail('permission-denied', 'School Admin only');
    if (running) throw fail('resource-exhausted', 'Another search is running'); running = true;
    try {
      const now = collector(sid); for (const r of (await pool.query('select path, data::text d from smss_records where path like $1', [`schools/${sid}/%`])).rows) now.add(r.path, r.d);
      const files = await listBackups(dir), lost = new Map();
      for (const f of files) {
        const then = collector(sid); for await (const v of readBackup(join(dir, f))) if (v[0] === 'r') then.add(v[1], v[2]);
        for (const [key, g] of then.found) {
          const here = now.found.get(key), gone = [...g.ids].filter(x => !here?.ids.has(x)).length; if (!gone) continue;
          const x = lost.get(key) ?? {classId: g.cls, subject: then.names.get(g.subjectId) ?? now.names.get(g.subjectId) ?? g.subject ?? '—', term: g.term, students: 0, first: when(f)}; x.students = Math.max(x.students, gone); x.last = when(f); x.kind = g.kinds.has('saved') ? 'saved' : [...g.kinds][0]; lost.set(key, x);
        }
      }
      return {backups: files.map(when), lost: [...lost.values()]};
    } finally { running = false; }
  }};
}
