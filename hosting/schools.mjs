// New schools: the public request, the Super Admin's list, and approval that really opens the school.
import crypto from 'node:crypto'; import {encode, fail} from './values.mjs'; import {REGISTER_FIELDS} from './register-page.mjs'; import {createPlans, readPayment} from './plans.mjs';
const boss = {unrestricted: true, auth: null}, AT = 'v47_school_applications', CLASSES = ['ECD', 'LKG', 'UKG', '1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11', '12'];
// Everything a school needs before its Admin can add students and save marks. V47's own Rules let nobody add these later.
export function newSchool({sid, name, profile = {}}) {
  const base = 'schools/' + sid, set = (path, data) => ({op: 'set', path, data: encode(data), expect: '0'});
  return [set(base, {id: sid, iemisCode: sid, name, active: true, rosterManifestMode: 'ready', academicWriteFrozen: false, sparkReviewedClassSavesEnabled: true, sparkAssignedTeacherInternalSaveEnabled: true, onlineResultPublishingEnabled: true}),
    set(base + '/school_settings/profile', {schoolId: sid, ...profile}), ...CLASSES.map(classId => set(`${base}/class_roster_manifests/${classId}`, {schoolId: sid, classId, version: 1, ids: [], names: {}}))];
}
export function readApplication(input) {
  const d = {}, text = (key, max) => { const v = typeof input?.[key] === 'string' ? input[key].normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : ''; if (v.length > max) throw fail('invalid-argument', 'field:' + key); return v; };
  for (const [key, , max, need, , both] of REGISTER_FIELDS) { d[key] = text(key, max); if (both) d[key + 'En'] = text(key + 'En', max); if (need && !d[key] && !d[key + 'En']) throw fail('invalid-argument', 'field:' + key); } // one language is enough, but for the school's name see below
  d.iemisCode = d.iemisCode.replace(/[०-९]/g, c => c.charCodeAt(0) - 0x966); d.email = d.email.toLowerCase();
  if (!/^\d{5,20}$/.test(d.iemisCode)) throw fail('invalid-argument', 'field:iemisCode'); for (const key of ['schoolName', 'schoolNameEn']) if (d[key].length < 3) throw fail('invalid-argument', 'field:' + key);
  if (!/^[^\s@<>,;:"\\]+@[^\s@<>,;:"\\]+\.[^\s@<>,;:"\\]+$/.test(d.email)) throw fail('invalid-argument', 'field:email'); if (d.mobile.replace(/[^\d०-९]/g, '').length < 7) throw fail('invalid-argument', 'field:mobile'); return d;
}
export function createSchools({backend, accounts, sendWelcome = null, publicUrl = '', now = Date.now}) {
  const tries = new Map(), nepali = s => /[\u0900-\u097f]/.test(s);
  const busy = from => { const t = now(), l = (tries.get(from) ?? []).filter(x => x > t - 3600000); l.push(t); if (tries.size > 5000) tries.clear(); tries.set(from, l); return l.length > 10; };
  const read = async p => (await backend.get(boss, [p]))[0], all = async status => (await backend.query(boss, {collection: AT, filters: [{field: ['status'], op: '==', value: encode(status)}], orders: [], limit: 300})).docs;
  const superAdmin = async user => { const a = await user(); if (!a || (await read('v47_super_admins/' + a.uid)).data?.active !== true) throw fail('permission-denied', 'Super Admin only'); return a; };
  const code = b => { if (!/^\d{5,20}$/.test(b?.iemisCode ?? '')) throw fail('invalid-argument', 'Invalid school'); return b.iemisCode; };
  // An account that never had a password gets a link to set one; an existing person keeps theirs.
  async function welcome(d, account, paidUntil = null) { const link = account.password?.kind === 'none' ? `${publicUrl}/reset-password#${await accounts.invite(account.uid)}` : null; if (sendWelcome) await sendWelcome(d.email, {school: d.schoolName, iemis: d.iemisCode, link, paidUntil}); return {status: 'approved', iemisCode: d.iemisCode, schoolName: d.schoolName, email: d.email, link, paidUntil}; }
  const plans = createPlans({backend, accounts, superAdmin, setup: newSchool, now});
  return {sweep: plans.sweep, handlers: {...plans.handlers,
    'school:apply': async ({body, from}) => {
      if (busy(from)) throw fail('resource-exhausted', 'Too many requests'); const d = readApplication(body), path = `${AT}/${d.iemisCode}`, [school, old] = await backend.get(boss, ['schools/' + d.iemisCode, path]);
      if (school.version !== '0') throw fail('already-exists', 'school'); if (old.version !== '0' && old.data.status !== 'rejected') throw fail('already-exists', 'application'); if ((await all('pending')).length >= 300) throw fail('resource-exhausted', 'Too many waiting');
      await backend.commit(boss, [{op: 'set', path, data: encode({...d, status: 'pending', submittedAt: new Date(now()).toISOString()}), expect: old.version}]); return {status: 'pending'};
    },
    'school:applications': async ({user}) => {
      await superAdmin(user); const plain = r => ({...r.data}), waiting = (await all('pending')).map(plain).sort((a, b) => a.submittedAt < b.submittedAt ? -1 : 1), done = (await all('approved')).map(plain), invited = [];
      for (const d of done) if ((await accounts.byEmail(d.email))?.password?.kind === 'none') invited.push(d); return {pending: waiting, invited};
    },
    'school:decide': async ({user, body}) => {
      const me = await superAdmin(user), sid = code(body), path = `${AT}/${sid}`, rec = await read(path); if (rec.version === '0') throw fail('not-found', 'No such application'); const d = rec.data;
      if (body.decision === 'link') { const a = d.status === 'approved' ? await accounts.byEmail(d.email) : null; if (a?.password?.kind !== 'none') throw fail('failed-precondition', 'Password already set'); return welcome(d, a); }
      if (d.status !== 'pending') throw fail('failed-precondition', 'Already decided'); const stamp = {decidedBy: me.uid, decidedAt: new Date(now()).toISOString()}, mark = status => ({op: 'set', path, data: encode({...d, status, ...stamp}), expect: rec.version});
      if (body.decision === 'reject') { await backend.commit(boss, [mark('rejected')]); return {status: 'rejected'}; } if (body.decision !== 'approve') throw fail('invalid-argument', 'Unknown decision');
      const plan = plans.firstYear(sid, readPayment(body), me.uid); // only after the money has come
      let a = await accounts.byEmail(d.email); if (a?.disabled) throw fail('failed-precondition', 'Account disabled'); a ??= await accounts.create({email: d.email, displayName: d.headTeacherEn || d.headTeacher || null, passwordHash: {kind: 'none'}}).catch(async e => { const other = await accounts.byEmail(d.email); if (!other) throw e; return other; });
      // Each language goes to its own place, also when somebody used the other box. Older requests have one box only.
      const pick = (key, ne) => [d[key], d[key + 'En']].find(v => v && nepali(v) === ne) ?? '', profile = {}, digits = ne => String(d.ward).replace(/[0-9०-९]/g, c => { const n = c.charCodeAt(0) >= 0x966 ? c.charCodeAt(0) - 0x966 : Number(c); return ne ? String.fromCharCode(0x966 + n) : n; });
      for (const [lang, ne] of [['Nepali', true], ['English', false]]) { const n = pick('schoolName', ne), local = pick('localLevel', ne), district = pick('district', ne); if (n) profile['name' + lang] = n; if (local && district) profile['address' + lang] = `${local}-${digits(ne)}, ${district}`; }
      await backend.commit(boss, [mark('approved'), plan.write, ...newSchool({sid, name: d.schoolName, profile}), {op: 'set', path: `schools/${sid}/members/${a.uid}`, data: encode({uid: a.uid, schoolId: sid, role: 'school_admin', active: true}), expect: '0'}]);
      return welcome(d, a, plan.paidUntil);
    },
  }};
}
export const randomKey = () => crypto.randomBytes(32).toString('base64url');
