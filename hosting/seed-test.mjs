// Invented schools, people and marks for the hosting trial. Runs once; never touches existing records.
import {encode} from './values.mjs';
const admin = {unrestricted: true, auth: null};
export async function seedInventedSchools({backend, accounts, passwords}) {
  const [flag] = await backend.get(admin, ['smss_trial/seeded']); if (flag.version !== '0') return;
  const writes = [], put = (path, data) => writes.push({op: 'set', path, data: encode(data), expect: '0'});
  const user = async (name, password) => { const email = name + '@example.invalid', uid = 'trial_' + name.replace(/\W/g, '_'); if (!await accounts.byUid(uid)) await accounts.create({uid, email, password}); return uid; };
  put('v47_super_admins/' + await user('super', passwords.super), {active: true});
  const NAMES = ['Aasha', 'Bikash', 'Chandra', 'Deepa', 'Elina', 'Firoj', 'Gita', 'Hari', 'Ishwor', 'Jamuna'], LAST = ['Namuna', 'Pariksha', 'Udaharan', 'Nakkali'];
  for (const [sid, key, title] of [['999990001', 'a', 'Namuna School A (Trial)'], ['999990002', 'b', 'Namuna School B (Trial)']]) {
    const base = 'schools/' + sid; put(base, {id: sid, iemisCode: sid, name: title, active: true});
    for (const [role, name] of [['school_admin', 'admin'], ['teacher', 'teacher'], ['viewer', 'viewer']]) { const uid = await user(`${name}.${key}`, passwords[name]); put(`${base}/members/${uid}`, {uid, schoolId: sid, role, active: true}); }
    put(`${base}/subjects/trial_math`, {schoolId: sid, class: '8', name: 'Mathematics', creditHour: 5, active: true});
    for (let i = 1; i <= 40; i++) put(`${base}/students/trial_${String(i).padStart(2, '0')}`, {schoolId: sid, class: '8', name: `${NAMES[i % 10]} ${LAST[i % 4]} ${i}`, rollNo: String(i), active: true});
  }
  put('smss_trial/seeded', {at: new Date().toISOString()}); await backend.commit(admin, writes).catch(e => { if (e.code !== 'aborted') throw e; }); // another process finished first
}
