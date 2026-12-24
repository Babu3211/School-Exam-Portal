// A school runs for the year it has paid for. When the year ends the school is switched off by itself; a recorded payment switches it on again.
// A school without a plan record (the owner's own) has no end date. No data is ever deleted here.
import {encode, fail} from './values.mjs';
const boss = {unrestricted: true, auth: null}, AT = 'v47_school_plans', DAY = 86400000, latin = s => String(s ?? '').replace(/[०-९]/g, c => c.charCodeAt(0) - 0x966).trim();
export const oneYearAfter = ms => { const d = new Date(ms), day = d.getUTCDate(); d.setUTCFullYear(d.getUTCFullYear() + 1); if (d.getUTCDate() !== day) d.setUTCDate(0); return d.getTime(); };
export function readPayment(b) { // the money must be named; the receipt number is optional
  const amount = latin(b?.amount).replace(/,/g, ''), receipt = typeof b?.receipt === 'string' ? b.receipt.replace(/[\u0000-\u001f\u007f]/g, ' ').trim() : ''; if (!/^\d{1,9}$/.test(amount) || Number(amount) < 1) throw fail('invalid-argument', 'field:amount'); if (receipt.length > 80) throw fail('invalid-argument', 'field:receipt'); return {amount: Number(amount), receipt};
}
export function createPlans({backend, accounts, superAdmin, setup, now = Date.now}) {
  const get = paths => backend.get(boss, paths), all = async (collection, limit) => (await backend.query(boss, {collection, filters: [], orders: [], limit})).docs, idOf = r => r.path.split('/')[1], over = p => Date.parse(p.paidUntil) <= now();
  const show = p => p ? {paidUntil: p.paidUntil, daysLeft: Math.ceil((Date.parse(p.paidUntil) - now()) / DAY), expired: over(p)} : {paidUntil: null, daysLeft: null, expired: false};
  const id = b => { if (!/^\d{5,20}$/.test(b?.iemisCode ?? '')) throw fail('invalid-argument', 'Invalid school'); return b.iemisCode; };
  const paid = (sid, old, payment, by) => { const at = now(), from = old ? Math.max(at, Date.parse(old.paidUntil)) : at, paidUntil = new Date(oneYearAfter(from)).toISOString(); return {schoolId: sid, paidUntil, stopped: false, payments: [...(old?.payments ?? []), {...payment, at: new Date(at).toISOString(), by, paidUntil}].slice(-50)}; };
  let last = 0;
  async function sweep(force = false) { // switches off every school whose year is over, also one switched on by hand without a payment
    if (!force && now() - last < 60000) return 0; last = now(); let n = 0;
    for (const plan of (await all(AT, 1000)).filter(p => over(p.data))) {
      const path = 'schools/' + idOf(plan), [school] = await get([path]); if (school.version === '0' || (school.data.active !== true && plan.data.stopped)) continue;
      await backend.commit(boss, [{op: 'set', path, data: encode({...school.data, active: false}), expect: school.version}, {op: 'set', path: plan.path, data: encode({...plan.data, stopped: true}), expect: plan.version}]).then(() => n++, e => { if (e.code !== 'aborted') throw e; }); // changed meanwhile: next round
    } return n;
  }
  return {sweep, firstYear: (sid, payment, by) => { const data = paid(sid, null, payment, by); return {write: {op: 'set', path: `${AT}/${sid}`, data: encode(data), expect: null}, paidUntil: data.paidUntil}; }, handlers: {
    'school:plans': async ({user}) => {
      await superAdmin(user); await sweep(true); const plans = new Map((await all(AT, 1000)).map(p => [idOf(p), p.data]));
      return {schools: (await all('schools', 1000)).map(s => { const p = plans.get(idOf(s)); return {iemisCode: idOf(s), name: s.data.name ?? '', active: s.data.active === true, ...show(p), lastPayment: p?.payments?.at(-1) ?? null}; }).sort((a, b) => (a.daysLeft ?? 1e9) - (b.daysLeft ?? 1e9) || (a.iemisCode < b.iemisCode ? -1 : 1))};
    },
    'school:renew': async ({user, body}) => {
      const me = await superAdmin(user), sid = id(body), payment = readPayment(body), [school, plan] = await get(['schools/' + sid, `${AT}/${sid}`]); if (school.version === '0') throw fail('not-found', 'No such school');
      const next = paid(sid, plan.version === '0' ? null : plan.data, payment, me.uid), used = school.data.rosterManifestMode !== undefined || (await backend.query(boss, {collection: `schools/${sid}/students`, filters: [], orders: [], limit: 1})).docs.length > 0;
      const [first, ...rest] = setup({sid, name: school.data.name}), missing = used ? [] : await get(rest.map(w => w.path)); // a new school added by hand also gets what it needs to work; one in use is left as it is
      await backend.commit(boss, [{...first, data: {...(used ? {} : first.data), ...encode(school.data), active: true}, expect: school.version}, ...rest.filter((w, i) => missing[i]?.version === '0'), {op: 'set', path: `${AT}/${sid}`, data: encode(next), expect: plan.version}]); return {iemisCode: sid, name: school.data.name, active: true, ...show(next)};
    },
    'school:unlimited': async ({user, body}) => { // no end date, as for the owner's own school
      await superAdmin(user); const sid = id(body), [school, plan] = await get(['schools/' + sid, `${AT}/${sid}`]); if (school.version === '0') throw fail('not-found', 'No such school');
      await backend.commit(boss, [{op: 'set', path: 'schools/' + sid, data: encode({...school.data, active: true}), expect: school.version}, ...(plan.version === '0' ? [] : [{op: 'delete', path: `${AT}/${sid}`, expect: plan.version}])]); return {iemisCode: sid, name: school.data.name, active: true, ...show(null)};
    },
    'school:plan': async ({user, body}) => { // a school's own people, also after the school was switched off
      const a = await user(), sid = id(body); if (!a) throw fail('permission-denied', 'Login required'); const [member, plan] = await get([`schools/${sid}/members/${a.uid}`, `${AT}/${sid}`]); if (member.data?.active !== true) throw fail('permission-denied', 'Not a member'); return show(plan.version === '0' ? null : plan.data);
    },
  }};
}
