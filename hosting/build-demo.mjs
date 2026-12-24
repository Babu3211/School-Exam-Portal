// The invented school every "Try Free Demo" visitor starts with. Marks are saved by V47's own save function under V47's own Rules, so they look like real use.
import {readFileSync} from 'node:fs'; import {Readable} from 'node:stream';
import {createBackend, memoryStorage} from './backend.mjs'; import {createAccounts, memoryAccounts} from './accounts.mjs'; import {createService} from './service.mjs'; import {encode, FirebaseError} from './values.mjs'; import {setTransport} from './transport.mjs';
import * as a from './app-client.mjs'; import * as u from './auth-client.mjs'; import * as f from './firestore-client.mjs'; import {newSchool} from './schools.mjs'; import {LOGIN} from './demo.mjs';
import {buildDisplayRosterCandidate} from '../v47/display-roster-candidate.mjs'; import {iemisEntrySchema} from '../v47/iemis-entry.js'; import {saveTeacherMarksToMainLedger} from '../v47/teacher-direct-main-ledger-save.mjs';
const FIRST = ['Aarav', 'Bipana', 'Chetan', 'Dikshya', 'Eshan', 'Garima', 'Hemanta', 'Ishika', 'Jeevan', 'Kabita', 'Laxman', 'Manisha', 'Nabin', 'Ojaswi', 'Prakriti', 'Rohan', 'Sabina', 'Tilak'], LAST = ['Namuna', 'Udaharan', 'Pariksha', 'Abhyas'];
const LOWER = ['Nepali', 'English', 'Mathematics', 'Hamro Serophero'], MIDDLE = ['Nepali', 'English', 'Mathematics', 'Science and Technology'], UPPER = [...MIDDLE, 'Social Studies'], CLASSES = {1: LOWER, 2: LOWER, 3: LOWER, 4: MIDDLE, 5: MIDDLE, 6: UPPER, 7: UPPER, 8: UPPER, 9: UPPER, 10: UPPER}, TERMS = {'1st': 'first', '2nd': 'second', '3rd': 'third', final: 'annual'};
export async function buildDemoSchool() {
  const storage = memoryStorage(), backend = createBackend({rules: readFileSync(new URL('../v47/firestore.rules', import.meta.url), 'utf8'), storage}), accounts = createAccounts({store: memoryAccounts()}), service = createService({backend, accounts}), boss = {unrestricted: true, auth: null};
  setTransport((name, body, token) => new Promise((done, bad) => { const req = Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]), {method: 'POST', url: '/__smss/' + name, headers: {'content-type': 'application/json', ...(token ? {authorization: 'Bearer ' + token} : {})}}); let status; void service(req, {headersSent: false, writeHead(s) { status = s; }, end(b) { const v = JSON.parse(b); status === 200 ? done(v) : bad(new FirebaseError(v.error.code, v.error.message)); }}); }));
  const sid = LOGIN.school, base = 'schools/' + sid, put = (path, data) => backend.commit(boss, [{op: 'set', path, data: encode(data), expect: null}]);
  await backend.commit(boss, newSchool({sid, name: 'Namuna Secondary School (Demo)', profile: {nameEnglish: 'Namuna Secondary School (Demo)', nameNepali: 'नमुना माध्यमिक विद्यालय (Demo)', addressEnglish: 'Namuna Municipality-1, Nepal', addressNepali: 'नमुना नगरपालिका-१, नेपाल'}}));
  const people = [['demo_admin', 'school_admin', 'Demo Admin'], ['demo_teacher', 'teacher', 'Demo Teacher'], ['demo_viewer', 'viewer', 'Demo Viewer']];
  for (const [uid, role, displayName] of people) { await accounts.create({uid, email: LOGIN.emails[role], password: LOGIN.password, displayName}); await put(`${base}/members/${uid}`, {uid, schoolId: sid, role, active: true}); }
  for (const [id, name, nameEn] of [['demo_staff_1', 'नमुना शिक्षक', 'Demo Teacher'], ['demo_staff_2', 'नमुना कर्मचारी', 'Demo Staff']]) await put(`${base}/staff/${id}`, {schoolId: sid, name, nameEn});
  for (const term of ['1st', '2nd', 'final']) await put(`${base}/exams/${term}`, {schoolId: sid, term});
  const auth = u.getAuth(a.initializeApp({}, 'demo-template')), db = f.getFirestore(auth.app); await u.signInWithEmailAndPassword(auth, LOGIN.emails.teacher, LOGIN.password); let marks = 0;
  for (const [c, subjects] of Object.entries(CLASSES)) {
    const students = FIRST.map((n, i) => ({id: `demo_c${c}_${String(i + 1).padStart(2, '0')}`, schoolId: sid, class: c, active: true, rollNo: String(i + 1), name: `${n} ${LAST[(i + Number(c)) % 4]}`, nameEnglish: `${n} ${LAST[(i + Number(c)) % 4]}`, gender: i % 2 ? 'Female' : 'Male'}));
    for (const {id, ...rest} of students) await put(`${base}/students/${id}`, rest); await put(`${base}/class_roster_manifests/${c}`, buildDisplayRosterCandidate({schoolId: sid, classId: c, students}));
    for (const [j, name] of subjects.entries()) {
      const id = `demo_c${c}_s${j}`, fields = term => iemisEntrySchema(c, term, name).filter(x => !x.readonly).map(x => ({key: x.key, name: x.name, fullMarks: Number(c) <= 5 ? {count: 10, obtained: 40}[x.key] : x.max})), components = fields('first');
      await put(`${base}/subjects/${id}`, {schoolId: sid, class: c, name, creditHour: 5, active: true}); await put(`${base}/teacher_assignments/${[sid, 'demo_teacher', c, id].join(':')}`, {schoolId: sid, uid: 'demo_teacher', classId: c, subjectId: id, active: true});
      for (const [examId, term] of Object.entries(TERMS)) await put(`${base}/mark_settings/${c}_${id}_${examId}`, {id: `${c}_${id}_${examId}`, schoolId: sid, classId: c, subjectId: id, examId, active: true, components: fields(term)}); // every term is ready for the visitor's own marks
      if (c === '8' && j === 3) continue; // one subject left for the visitor to enter
      const drafts = students.map((s, i) => ({studentId: s.id, values: Object.fromEntries(components.map((k, n) => [k.key, k.key === 'count' ? k.fullMarks : Math.round(k.fullMarks * (.5 + ((i * 7 + j * 11 + n * 5) % 48) / 100))]))}));
      await saveTeacherMarksToMainLedger({db, api: f, auth, actor: {uid: 'demo_teacher', schoolId: sid, role: 'teacher', active: true}, schoolId: sid, classId: c, subjectId: id, examId: '1st', loadedContext: {rosterVersion: 1, components}, drafts, expectedSaveRevision: 0}); marks++;
    }
  }
  return {records: [...storage.docs].map(([path, d]) => ({path, data: encode(d.data)})), accounts: people.map(([uid, role, displayName]) => ({uid, email: LOGIN.emails[role], displayName})), marks};
}
if (process.argv[1]?.endsWith('build-demo.mjs')) { const d = await buildDemoSchool(), n = {}; for (const r of d.records) { const k = r.path.split('/')[2] ?? 'school'; n[k] = (n[k] ?? 0) + 1; } console.log(d.records.length, 'records', JSON.stringify(n), (JSON.stringify(d).length / 1e6).toFixed(2), 'MB'); process.exit(); }
