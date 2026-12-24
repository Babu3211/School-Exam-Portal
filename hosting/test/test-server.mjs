// The packed program itself, two copies at once, on PostgreSQL. Invented data only.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import {writeFileSync} from 'node:fs';
import {FirebaseError} from '../values.mjs'; import {setTransport} from '../transport.mjs'; import * as a from '../app-client.mjs'; import * as u from '../auth-client.mjs'; import * as f from '../firestore-client.mjs';
const dir = process.argv[2], pw = {super: 'super-pass-1', admin: 'admin-pass-1', teacher: 'teacher-pass-1', viewer: 'viewer-pass-1'};
writeFileSync(dir + '/config.json', JSON.stringify({db: {host: '127.0.0.1', user: 'postgres', password: 'postgres', database: 'postgres'}, inventedData: pw}));
const run = port => spawn('node', [dir + '/app.js'], {env: {...process.env, PORT: port}, stdio: 'inherit'}), apps = [run(3201), run(3202)]; let turn = 0;
const base = () => 'http://127.0.0.1:' + (3201 + turn++ % 2);
setTransport(async (name, body, token) => { const r = await fetch(base() + '/__smss/' + name, {method: 'POST', headers: {'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body)}), v = await r.json(); if (r.ok) return v; throw new FirebaseError(v.error.code, v.error.message); });
const enter = async (name, password) => { const app = a.initializeApp({}, name); await u.signInWithEmailAndPassword(u.getAuth(app), name + '@example.invalid', password); return f.getFirestore(app); };
const refused = p => assert.rejects(p, e => e.code === 'permission-denied');
try {
  await new Promise(r => setTimeout(r, 2500)); for (let i = 0; i < 2; i++) assert.equal((await (await fetch(base() + '/health')).json()).ok, true);
  for (const [p, s] of [['/', 200], ['/result', 200], ['/result/999990001', 200], ['/admin.html', 200], ['/__sdk/firebase-auth.js', 200], ['/config.json', 404], ['/site.json.gz', 404], ['/firestore.rules', 404], ['/../config.json', 404], ['/__proto__', 404]]) assert.equal((await fetch(base() + p)).status, s, p);
  const A = 'schools/999990001', B = 'schools/999990002', admin = await enter('admin.a', pw.admin), teacher = await enter('teacher.a', pw.teacher), viewer = await enter('viewer.a', pw.viewer), boss = await enter('super', pw.super), other = await enter('admin.b', pw.admin), nobody = f.getFirestore(a.initializeApp({}, 'nobody'));
  const names = db => f.getDocs(f.query(f.collection(db, A + '/students'), f.where('class', '==', '8'), f.limit(100)));
  for (const db of [admin, teacher, viewer, boss]) assert.equal((await names(db)).size, 40);
  await refused(names(other)); await refused(names(nobody)); await refused(f.getDoc(f.doc(admin, B))); await refused(f.setDoc(f.doc(admin, 'v47_super_admins/trial_admin_a'), {active: true}));
  await refused(f.updateDoc(f.doc(viewer, A + '/members/trial_viewer_a'), {role: 'school_admin'})); await refused(f.updateDoc(f.doc(teacher, A + '/members/trial_teacher_a'), {role: 'school_admin'})); await refused(f.getDoc(f.doc(boss, 'smss_trial/seeded')));
  assert.equal((await f.getDocs(f.query(f.collection(boss, 'schools'), f.limit(10)))).size, 2); await refused(f.getDocs(f.query(f.collection(admin, 'schools'), f.limit(10))));
  await assert.rejects(enter('admin.x', pw.admin), e => e.code === 'auth/invalid-credential');
  // backup and restore drill through the running program
  const {readdirSync} = await import('node:fs'), wait = async f => { for (let i = 0; i < 40; i++) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 500)); } throw Error('timed out'); };
  const first = await wait(() => readdirSync(dir + '/backups').find(n => n.endsWith('.gz'))); assert.equal((await fetch(base() + '/backups/' + first)).status, 404); await u.createUserWithEmailAndPassword(u.getAuth(a.initializeApp({}, 'drill')), 'drill@example.invalid', 'drill-pass');
  writeFileSync(dir + '/maintenance-request.json', JSON.stringify({do: 'restore', file: first})); apps.splice(0).forEach(x => x.kill()); apps.push(run(3201), run(3202)); await new Promise(r => setTimeout(r, 1500));
  await wait(async () => { for (const p of [3201, 3202]) if ((await (await fetch(`http://127.0.0.1:${p}/health`)).json()).restored?.file === first) return true; }); await assert.rejects(enter('drill', 'drill-pass'), e => e.code === 'auth/invalid-credential'); assert.equal((await names(await enter('teacher.a', pw.teacher))).size, 40);
  console.log('PASS packed server: automatic backup, restore drill; pages, pages, private files hidden, Super Admin / School Admin / Teacher / Viewer / no login, second school isolated');
} finally { apps.forEach(x => x.kill()); }
