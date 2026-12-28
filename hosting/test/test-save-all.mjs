// "Save all subjects" in Marks Entry, several subjects at the same time: every mark must land under its own student, subject
// and term, also when the connection breaks in the middle or two people save at once. Invented data only, in the free demo.
// node hosting/test/test-save-all.mjs <packed folder> ; SMSS_TEST_DB as in test-trial.mjs, database smss_save_all is made here.
import assert from 'node:assert/strict'; import {spawn, execSync} from 'node:child_process'; import {writeFileSync} from 'node:fs'; import {createRequire} from 'node:module'; import {resolve} from 'node:path';
import {saveSideBySide, saveStages} from '../../v47/subjects-side-by-side.mjs';
const need = (name, ...places) => { for (const p of places) try { return createRequire(p + '/x.js')(name); } catch {} throw Error('missing ' + name); }, npm = execSync('npm root -g').toString().trim(), {chromium} = need('playwright', process.cwd(), npm, '/opt/npm-tools/node_modules'), pg = need('pg', process.cwd(), npm, '/opt/npm-tools/node_modules');

// --- the group save by itself
{ const wait = ms => new Promise(r => setTimeout(r, ms)); let now = 0, most = 0; const seen = [];
  const all = await saveSideBySide([1, 2, 3, 4, 5, 6, 7, 8, 9], async x => { most = Math.max(most, ++now); await wait(5 * (x % 3)); seen.push(x); now--; }, {width: 4});
  assert.deepEqual([all.done, all.failed, most, seen.length], [[1, 2, 3, 4, 5, 6, 7, 8, 9], [], 4, 9]);
  const begun = [], broken = await saveSideBySide(['a', 'b', 'c', 'd', 'e'], async x => { begun.push(x); await wait(x === 'b' ? 5 : 20); if (x === 'b') throw Error('no'); }, {width: 3});
  assert.deepEqual([begun, broken.done, broken.failed.map(f => f.item)], [['a', 'b', 'c'], ['a', 'c'], ['b']], 'no new subject after a failure; those under way are finished');
  const left = []; const gone = await saveSideBySide(['a', 'b'], async x => left.push(x), {width: 1, check: () => { throw Error('left the page'); }}); assert.deepEqual([left, gone.done, gone.failed.length], [[], [], 1]);
  assert.deepEqual(saveStages(['Nepali', 'o1', 'English', 'o2', 'o3'], x => x[0] === 'o'), [['Nepali', 'English'], ['o1'], ['o2', 'o3']]); assert.deepEqual(saveStages(['Nepali'], () => false), [['Nepali']]); }

const dir = resolve(process.argv[2]), server = {host: '127.0.0.1', port: 5432, user: 'postgres', password: 'postgres', ...JSON.parse(process.env.SMSS_TEST_DB || '{}')}, PORT = 4752, O = 'http://localhost:' + PORT;
const root = new pg.Pool({...server, database: 'postgres'}); for (const d of ['smss_save_all', 'smss_save_all_demo']) { await root.query(`drop database if exists ${d} with (force)`); await root.query('create database ' + d); }
const db = new pg.Pool({...server, database: 'smss_save_all_demo'});
writeFileSync(dir + '/config.json', JSON.stringify({db: {...server, database: 'smss_save_all'}, inventedData: {super: 'super-pass-1', admin: 'admin-pass-1', teacher: 'teacher-pass-1', viewer: 'viewer-pass-1'}})); writeFileSync(dir + '/demo.json', JSON.stringify({db: {...server, database: 'smss_save_all_demo'}}));
const app = spawn('node', [dir + '/app.js'], {env: {...process.env, PORT}, stdio: 'inherit'}); let browser;
try {
  for (let i = 0; i < 40; i++) { if ((await fetch(O + '/health').catch(() => null))?.ok) break; await new Promise(r => setTimeout(r, 250)); }
  browser = await chromium.launch(); const context = await browser.newContext({viewport: {width: 1280, height: 900}}), errors = [], record = path => path.replace(/^trials\/[^/]+\/schools\/[^/]+\//, '');
  const page = async () => { const p = await context.newPage(); p.setDefaultTimeout(20000); p.on('pageerror', e => errors.push(e.message)); p.on('dialog', d => d.accept()); await p.goto(O + '/demo/'); await p.waitForFunction(() => document.body?.classList.contains('verified-school') && !document.getElementById('dashboardMetricCards').hidden); return p; };
  const records = async like => new Map((await db.query('select path, data from smss_records where path like $1', ['trials/%/schools/%/' + like])).rows.map(r => [record(r.path), r.data]));
  const open = async (p, cls, term) => { await p.evaluate(() => document.querySelector('#verifiedSidebar a[href="./marks-entry.html"]').click()); const m = p.locator('#nativeMarksEntry'); await m.locator('#schoolClass').selectOption('1'); await m.locator('#schoolClass').selectOption(cls); await m.locator('#term').selectOption(term); await m.locator('#v46GridLoad:enabled').click(); await m.locator('#v46GridBody input[data-grid-key]').first().waitFor(); await m.locator('[data-grid-all-subjects]').check(); return m; };
  // A different mark in every box, typed by the person `who`; answers what each subject must hold: subject name -> student name -> marks.
  const type = (m, who, onlyEmpty = false) => m.locator('#v46GridBody').evaluate((body, {who, onlyEmpty}) => {
    const subject = {}, want = {}, change = e => { e.dispatchEvent(new Event('input', {bubbles: true})); e.dispatchEvent(new Event('change', {bubbles: true})); };
    for (const b of body.querySelectorAll('[data-grid-subject]')) subject[b.dataset.gridSubject] = b.parentElement.textContent.trim();
    const wrong = []; for (const e of body.querySelectorAll('input[data-grid-key]')) { if (e.disabled) continue;
      const {gridSi: i, gridSj: j, gridKey: k} = e.dataset, name = e.closest('tr').cells[2].textContent.trim(), max = Number(e.max), v = String(((Number(i) * 7 + Number(j) * 5 + k.length * 3 + who * 2) % (max * 2 + 1)) / 2);
      if (onlyEmpty && e.value !== '') { if (Number(e.value) !== Number(v)) wrong.push([name, subject[j], k, e.value, v]); } else if (e.value !== v) { e.value = v; change(e); }
      ((want[subject[j]] ??= {})[name] ??= {})[k] = Number(v); }
    return {want, wrong}; }, {who, onlyEmpty});
  const names = async cls => { const s = new Map(), t = new Map(); for (const [p, d] of await records('students/%')) if (d.class === cls) s.set(p.split('/')[1], d.name); for (const [p, d] of await records('subjects/%')) if (d.class === cls) t.set(p.split('/')[1], d.name); return {students: s, subjects: t}; };
  // what the Main Ledger holds now, in the same shape
  const ledger = async (cls, term) => { const {students, subjects} = await names(cls), out = {}; for (const [p, d] of await records(`spark\\_reviewed\\_class\\_saves/${cls}\\_%\\_${term}`)) { assert.equal(p, `spark_reviewed_class_saves/${cls}_${d.subjectId}_${term}`); assert.deepEqual([d.classId, d.examId, d.draft.subjectId, d.draft.examId, d.draft.classId], [cls, term, d.subjectId, term, cls]); out[subjects.get(d.subjectId)] = {revision: d.saveRevision, marks: Object.fromEntries(d.draft.entries.map(e => [students.get(e.studentId), e.values]))}; } return out; };
  const sorted = o => o && typeof o === 'object' ? Object.fromEntries(Object.entries(o).sort(([a], [b]) => a < b ? -1 : 1).map(([k, v]) => [k, sorted(v)])) : o;
  const same = (saved, want, about) => assert.deepEqual(sorted(saved), sorted(want), about), end = async m => { const s = m.locator('#v46GridStatus').filter({hasText: /विषय सुरक्षित भयो|मा रोकियो/}); await s.waitFor(); return s.innerText(); };
  // the subjects a stopped Save names as saved: "… (A, B)। C मा रोकियो"
  const listed = (said, want) => { const part = /सुरक्षित भयो \((.*)\)। /.exec(said)?.[1]; return part ? Object.keys(want).filter(n => (', ' + part + ', ').includes(', ' + n + ', ')) : []; };
  const save = m => m.locator('#v46GridSaveAll:enabled').click();

  const p = await page();
  // 1. Class 9 has whole-class subjects, subjects of a stream and Optional I/II: all of them together, nothing else is touched
  { const all = async () => new Map([...await records('%')].filter(([k]) => !/^(class_mark_drafts|class_mark_draft_reviews|spark_reviewed_class_saves)\/9_.*_2nd/.test(k) && !/^(elective_roster_manifests\/9_|audit)/.test(k)).map(([k, d]) => [k, JSON.stringify(d)]));
    const m = await open(p, '9', '2nd'), {want} = await type(m, 1), before = await all(), subjects = Object.keys(want).length; assert.ok(subjects >= 12);
    await save(m); assert.match(await end(m), new RegExp(`^${subjects} विषय सुरक्षित भयो`)); const now = await ledger('9', '2nd');
    same(Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.marks])), want, 'every mark under its own student and subject'); for (const v of Object.values(now)) assert.equal(v.revision, 1); assert.deepEqual([...await all()], [...before], 'no other class, term or record changed');
    console.log(`PASS ${subjects} subjects of Class 9 saved together: every mark in its place, First Term and the other classes untouched`); }
  // 2. The connection breaks for two subjects: once before the server hears it, once after the server saved but the answer is lost
  { const m = await open(p, '10', '2nd'), {want} = await type(m, 2), {subjects} = await names('10'), idOf = n => [...subjects].find(([, x]) => x === n)[0], total = Object.keys(want).length, lost = idOf('English'), cut = idOf('Social Studies'); let hits = 0;
    await p.route('**/__smss/commit', async r => { const b = r.request().postData(); const is = id => b.includes(`"set","path":"schools/`) && new RegExp(`"op":"set","path":"schools/[^/]+/spark_reviewed_class_saves/10_${id}_2nd"`).test(b); if (is(cut)) { hits++; return r.abort(); } if (is(lost)) { hits++; await r.fetch(); return r.abort(); } return r.continue(); });
    await save(m); const said = await end(m), stopped = /(?:। |^)([^।]*) मा रोकियो/.exec(said)[1]; assert.ok(hits >= 1); assert.ok(/English|Social Studies/.test(stopped), said);
    const named = listed(said, want), half = await ledger('10', '2nd'), all = want;
    for (const n of named) same(half[n].marks, want[n], n + ' was named as saved'); for (const [n, v] of Object.entries(half)) same(v.marks, all[n], n + ' is whole or absent, never half'); assert.equal(half['Social Studies'], undefined); assert.ok(Object.keys(half).length < total);
    await p.unroute('**/__smss/commit'); const again = await open(p, '10', '2nd'), typed = await type(again, 2, true); assert.deepEqual(typed.wrong, [], 'what comes back after reload is what was typed');
    await save(again); assert.match(await end(again), /^\d+ विषय सुरक्षित भयो/); const now = await ledger('10', '2nd'); same(Object.fromEntries(Object.entries(now).map(([k, v]) => [k, v.marks])), all, 'the rest saved after opening again'); for (const [n, v] of Object.entries(now)) assert.equal(v.revision, 1, n + ' was not saved twice');
    console.log(`PASS broken connection: stopped at ${stopped}, ${named.length} named as saved, the rest saved after opening the class again, none twice or half`); }
  // 3. Two windows save other marks for the same class at the same moment: each subject belongs wholly to the one that was told "saved"
  { const q = await page(), ms = [await open(p, '8', '2nd'), await open(q, '8', '2nd')], wants = [(await type(ms[0], 3)).want, (await type(ms[1], 4)).want]; await Promise.all(ms.map(save)); const said = await Promise.all(ms.map(end)), now = await ledger('8', '2nd');
    const told = said.map((s, i) => /मा रोकियो/.test(s) ? listed(s, wants[i]) : Object.keys(wants[i])); assert.deepEqual(told[0].filter(n => told[1].includes(n)), [], 'never both told'); for (const i of [0, 1]) for (const n of told[i]) same(now[n].marks, wants[i][n], n);
    for (const [n, v] of Object.entries(now)) assert.ok([0, 1].some(i => { try { same(v.marks, wants[i][n]); return true; } catch { return false; } }), n + ' is not a mixture'); assert.ok(said.some(s => /मा रोकियो/.test(s)));
    console.log(`PASS two people at once: ${told.map(t => t.length).join(' and ')} subjects told as saved, none mixed`); }
  assert.deepEqual(errors, []);
} finally { await browser?.close(); app.kill(); }
process.exit();
