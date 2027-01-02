// The packed program itself, two copies at once, on PostgreSQL. Invented data only.
import './test-gmail.mjs'; import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import {writeFileSync} from 'node:fs';
import {FirebaseError} from '../values.mjs'; import {setTransport} from '../transport.mjs'; import * as a from '../app-client.mjs'; import * as u from '../auth-client.mjs'; import * as f from '../firestore-client.mjs';
const dir = process.argv[2], pw = {super: 'super-pass-1', admin: 'admin-pass-1', teacher: 'teacher-pass-1', viewer: 'viewer-pass-1'};
writeFileSync(dir + '/fake-sendmail', `#!/bin/sh\n{ echo "ARGS $*"; cat; } > "${process.cwd()}/${dir}/mail.txt"\n`, {mode: 0o755});
writeFileSync(dir + '/config.json', JSON.stringify({db: {host: '127.0.0.1', user: 'postgres', password: 'postgres', database: 'postgres'}, inventedData: pw, mail: {from: 'noreply@example.invalid', publicUrl: 'https://portal.example.invalid', sendmail: dir + '/fake-sendmail'}}));
const run = port => spawn('node', [dir + '/app.js'], {env: {...process.env, PORT: port}, stdio: 'inherit'}), apps = [run(3201), run(3202)]; let turn = 0;
const base = () => 'http://127.0.0.1:' + (3201 + turn++ % 2);
setTransport(async (name, body, token) => { const r = await fetch(base() + '/__smss/' + name, {method: 'POST', headers: {'Content-Type': 'application/json', ...(token ? {Authorization: 'Bearer ' + token} : {})}, body: JSON.stringify(body)}), v = await r.json(); if (r.ok) return v; throw new FirebaseError(v.error.code, v.error.message); });
const enter = async (name, password) => { const app = a.initializeApp({}, name); await u.signInWithEmailAndPassword(u.getAuth(app), name + '@example.invalid', password); return f.getFirestore(app); };
const refused = p => assert.rejects(p, e => e.code === 'permission-denied');
try {
  await new Promise(r => setTimeout(r, 2500)); for (let i = 0; i < 2; i++) assert.equal((await (await fetch(base() + '/health')).json()).ok, true);
  for (const [p, s] of [['/', 200], ['/result', 200], ['/result/999990001', 200], ['/admin.html', 200], ['/__sdk/firebase-auth.js', 200], ['/config.json', 404], ['/site.json.gz', 404], ['/firestore.rules', 404], ['/../config.json', 404], ['/__proto__', 404]]) assert.equal((await fetch(base() + p)).status, s, p);
  { // iOS Safari requests short byte ranges to start native audio playback.
    const {readFileSync}=await import('node:fs');
    const name='/school-bell-voice-period1.wav',expected=readFileSync('v47/school-bell-voice-period1.wav');
    const health=await (await fetch(base()+'/health')).json();
    for(const path of [name,'/v/'+health.build+name]){
      const whole=await fetch(base()+path);
      assert.equal(whole.status,200);assert.equal(whole.headers.get('content-type'),'audio/wav');assert.equal(whole.headers.get('accept-ranges'),'bytes');assert.equal(whole.headers.get('content-encoding'),null);assert.deepEqual(Buffer.from(await whole.arrayBuffer()),expected);
      const part=await fetch(base()+path,{headers:{Range:'bytes=0-1'}});
      assert.equal(part.status,206);assert.equal(part.headers.get('content-range'),'bytes 0-1/'+expected.length);assert.deepEqual(Buffer.from(await part.arrayBuffer()),expected.subarray(0,2));
      const suffix=await fetch(base()+path,{headers:{Range:'bytes=-16'}});
      assert.equal(suffix.status,206);assert.deepEqual(Buffer.from(await suffix.arrayBuffer()),expected.subarray(-16));
      const invalid=await fetch(base()+path,{headers:{Range:'bytes='+expected.length+'-'}});
      assert.equal(invalid.status,416);assert.equal(invalid.headers.get('content-range'),'bytes */'+expected.length);
      const head=await fetch(base()+path,{method:'HEAD'});assert.equal(Number(head.headers.get('content-length')),expected.length);
    }
    const pack=await (await fetch(base()+'/school-bell-voice-pack.txt')).json();assert.equal(pack.version,2);assert.equal(pack.ringCount,5);assert.equal(Object.keys(pack.files).length,18);
  }
  const A = 'schools/999990001', B = 'schools/999990002', admin = await enter('admin.a', pw.admin), teacher = await enter('teacher.a', pw.teacher), viewer = await enter('viewer.a', pw.viewer), boss = await enter('super', pw.super), other = await enter('admin.b', pw.admin), nobody = f.getFirestore(a.initializeApp({}, 'nobody'));
  const names = db => f.getDocs(f.query(f.collection(db, A + '/students'), f.where('class', '==', '8'), f.limit(100)));
  for (const db of [admin, teacher, viewer, boss]) assert.equal((await names(db)).size, 40);
  await refused(names(other)); await refused(names(nobody)); await refused(f.getDoc(f.doc(admin, B))); await refused(f.setDoc(f.doc(admin, 'v47_super_admins/trial_admin_a'), {active: true}));
  await refused(f.updateDoc(f.doc(viewer, A + '/members/trial_viewer_a'), {role: 'school_admin'})); await refused(f.updateDoc(f.doc(teacher, A + '/members/trial_teacher_a'), {role: 'school_admin'})); await refused(f.getDoc(f.doc(boss, 'smss_trial/seeded')));
  assert.equal((await f.getDocs(f.query(f.collection(boss, 'schools'), f.limit(10)))).size, 2); await refused(f.getDocs(f.query(f.collection(admin, 'schools'), f.limit(10))));
  { // several reads in one request: every one passes the Rules by itself; long answers and files travel compressed
    const token = u.getAuth(admin.app).currentUser.token_, ask = async (reads, t) => fetch(base() + '/__smss/batch', {method: 'POST', headers: {'Content-Type': 'application/json', ...(t ? {Authorization: 'Bearer ' + t} : {})}, body: JSON.stringify({reads})}), list = c => ['query', {query: {collection: c + '/students', filters: [{field: ['class'], op: '==', value: '8'}], orders: [], limit: 100}}], r = await ask([['get', {paths: [A]}], ['get', {paths: [B]}], list(A), list(B), ['commit', {writes: []}]], token), {answers} = await r.json();
    assert.equal(r.headers.get('content-encoding'), 'gzip'); assert.equal(answers[0].ok[0].path, A); assert.equal(answers[2].ok.docs.length, 40); assert.deepEqual([answers[1], answers[3], answers[4]].map(x => x.error.code), ['permission-denied', 'permission-denied', 'invalid-argument']);
    assert.ok((await (await ask([['get', {paths: [A]}], list(A)])).json()).answers.every(x => x.error.code === 'permission-denied')); assert.equal((await ask([], token)).status, 400); assert.equal((await ask(Array(61).fill(['get', {paths: [A]}]), token)).status, 400);
    for (const e of ['br', 'gzip', 'identity']) { const f = await fetch(base() + '/dashboard-layout.css', {headers: {'Accept-Encoding': e}}); assert.equal(f.headers.get('content-encoding'), e === 'identity' ? null : e); assert.match(await f.text(), /menu-icons\.webp/); }
  }
  await assert.rejects(enter('admin.x', pw.admin), e => e.code === 'auth/invalid-credential');
  // forgotten password, through the login screen's own function
  { const {readFileSync, existsSync, rmSync} = await import('node:fs'), app = a.initializeApp({}, 'forgot'); await u.sendPasswordResetEmail(u.getAuth(app), 'nobody@example.invalid'); await new Promise(r => setTimeout(r, 500)); assert.equal(existsSync(dir + '/mail.txt'), false);
    await u.sendPasswordResetEmail(u.getAuth(app), 'viewer.b@example.invalid'); await new Promise(r => setTimeout(r, 800)); const mail = readFileSync(dir + '/mail.txt', 'utf8'), [body, pretty] = [...mail.matchAll(/Content-Transfer-Encoding: base64\n\n([\s\S]*?)\n--smss-/g)].map(m => Buffer.from(m[1], 'base64').toString()), head = mail.split('\n\n')[0], said = n => Buffer.concat([...new RegExp(`^${n}: ((?:.|\\n )*)`, 'm').exec(head)[1].matchAll(/=\?UTF-8\?B\?(.*?)\?=/g)].map(m => Buffer.from(m[1], 'base64'))).toString(), code = /https:\/\/portal\.example\.invalid\/reset-password#([\w-]{43})/.exec(body)[1]; assert.match(mail, /^ARGS .*-- viewer\.b@example\.invalid/); { const line = 'Smart Management System for School'; assert.equal(said('From'), 'SMSS Exam Portal – ' + line); for (const x of [body, pretty]) assert.ok(x.includes('SMSS Exam Portal') && x.includes(line)); assert.ok(pretty.includes(`href="https://portal.example.invalid/reset-password#${code}"`)); assert.ok(mail.split('\n').slice(1).every(l => l.length <= 78 || /^Message-ID|^Content-Type/.test(l))); assert.match(head, /Message-ID: <\w+@example\.invalid>/); } assert.equal((await fetch(base() + '/reset-password')).status, 200);
    const old = await enter('viewer.b', pw.viewer), finish = (c, password) => fetch(base() + '/__smss/accounts:resetPassword', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({code: c, password})}); assert.equal((await finish(code, '123')).status, 400); assert.equal((await finish('x'.repeat(43), 'new-password')).status, 400); assert.equal((await finish(code, 'new-password')).status, 200); assert.equal((await finish(code, 'again-pass')).status, 400);
    await assert.rejects(f.getDoc(f.doc(old, B)), e => e.code === 'unauthenticated'); const w = p => fetch(base() + '/__smss/accounts:signInWithPassword', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: 'viewer.b@example.invalid', password: p})}); assert.equal((await w(pw.viewer)).status, 400); assert.equal((await w('new-password')).status, 200); }
  { const t = async n => (await (await fetch(base() + '/__smss/accounts:signInWithPassword', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({email: n + '@example.invalid', password: pw[n.split('.')[0]]})})).json()).token, take = async n => fetch(base() + '/__smss/backup:latest', {method: 'POST', headers: {'Content-Type': 'application/json', ...(n ? {Authorization: 'Bearer ' + await t(n)} : {})}, body: '{}'}); await new Promise(r => setTimeout(r, 1000));
    assert.equal((await take('super')).status, 200); assert.deepEqual([...Buffer.from(await (await take('super')).arrayBuffer()).subarray(0, 2)], [0x1f, 0x8b]); for (const n of ['admin.a', 'teacher.a', null]) assert.equal((await take(n)).status, 403); assert.equal((await fetch(base() + '/backup-download')).status, 200); }
  // backup and restore drill through the running program
  const {readdirSync} = await import('node:fs'), wait = async f => { for (let i = 0; i < 40; i++) { const v = await f(); if (v) return v; await new Promise(r => setTimeout(r, 500)); } throw Error('timed out'); };
  const first = await wait(() => readdirSync(dir + '/backups').find(n => n.endsWith('.gz'))); assert.equal((await fetch(base() + '/backups/' + first)).status, 404); await u.createUserWithEmailAndPassword(u.getAuth(a.initializeApp({}, 'drill')), 'drill@example.invalid', 'drill-pass');
  writeFileSync(dir + '/maintenance-request.json', JSON.stringify({do: 'restore', file: first})); apps.splice(0).forEach(x => x.kill()); apps.push(run(3201), run(3202)); await new Promise(r => setTimeout(r, 1500));
  await wait(async () => { for (const p of [3201, 3202]) if ((await (await fetch(`http://127.0.0.1:${p}/health`)).json()).restored?.file === first) return true; }); await assert.rejects(enter('drill', 'drill-pass'), e => e.code === 'auth/invalid-credential'); assert.equal((await names(await enter('teacher.a', pw.teacher))).size, 40);
  console.log('PASS packed server: forgotten password, automatic backup, restore drill; pages, pages, private files hidden, Super Admin / School Admin / Teacher / Viewer / no login, second school isolated');
} finally { apps.forEach(x => x.kill()); }

