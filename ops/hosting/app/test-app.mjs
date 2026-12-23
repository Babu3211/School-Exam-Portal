// Runs the bundled app against a throwaway PostgreSQL on the GitHub runner.
import assert from 'node:assert/strict'; import {spawn} from 'node:child_process'; import fs from 'node:fs';
const dir = process.argv[2], db = {host: '127.0.0.1', port: 5432, user: 'postgres', password: 'postgres', database: 'postgres'};
fs.writeFileSync('/tmp/smss-config.json', JSON.stringify({db, sessionSecret: 'test-only', loginPassword: 'right'}));
const start = port => spawn('node', [dir + '/app.js'], {env: {...process.env, PORT: port, SMSS_TEST_CONFIG: '/tmp/smss-config.json'}, stdio: 'inherit'});
const apps = [start(3101), start(3102)], u = 'http://127.0.0.1:3101';
const get = (p, h = {}) => fetch(u + p, {headers: h}), post = (p, b, h = {}) => fetch(u + p, {method: 'POST', headers: {'Content-Type': 'application/json', ...h}, body: JSON.stringify(b)});
try {
  await new Promise(r => setTimeout(r, 1500));
  const both = await Promise.all([fetch('http://127.0.0.1:3101/health'), fetch('http://127.0.0.1:3102/health')]); assert.deepEqual(both.map(r => r.status), [200, 200]);
  assert.match(await (await get('/')).text(), /नक्कली/);
  const r = await (await get('/api/result?code=test-001')).json(); assert.equal(r.marks.length, 5);
  assert.equal((await get('/api/result?code=TEST-999')).status, 404); assert.equal((await get("/api/result?code='")).status, 400);
  assert.equal((await get('/api/marks?subject=Nepali')).status, 401); assert.equal((await post('/api/marks', {subject: 'Nepali', marks: [{id: 1, mark: 5}]})).status, 401);
  assert.equal((await post('/api/login', {password: 'wrong'})).status, 401);
  const login = await post('/api/login', {password: 'right'}), cookie = {cookie: login.headers.get('set-cookie').split(';')[0]};
  assert.equal((await (await get('/api/marks?subject=Nepali', cookie)).json()).students.length, 40);
  for (const marks of [[{id: 1, mark: 101}], [{id: 41, mark: 5}], [{id: 1, mark: 5}, {id: 1, mark: 6}], [{id: 1, mark: null}], [null], []]) assert.equal((await post('/api/marks', {subject: 'Nepali', marks}, cookie)).status, 400);
  assert.equal((await post('/api/marks', {subject: 'Nepali', marks: [{id: 1, mark: 77.5}]}, cookie)).status, 200);
  assert.equal((await (await get('/api/result?code=TEST-001')).json()).marks.find(m => m.subject === 'Nepali').mark, 77.5);
  assert.equal((await get('/api/marks?subject=Nepali', {cookie: cookie.cookie.slice(0, -1) + (cookie.cookie.endsWith('0') ? '1' : '0')})).status, 401);
  const burst = await Promise.all(Array.from({length: 300}, (_, i) => get('/api/result?code=TEST-' + String(i + 1).padStart(3, '0')))); assert.ok(burst.every(x => x.status === 200));
  console.log('PASS test app: login, Mark Entry, result, refusals, 300 results together on the runner');
} finally { apps.forEach(a => a.kill()); }
