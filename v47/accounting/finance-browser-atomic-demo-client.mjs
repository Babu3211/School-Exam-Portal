// Demo-only transport, no production ledger authority.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
const project='demo-smss-v47-accounting',fy='2083/84';
const fail=()=>{throw Error('परीक्षण भौचर वा लेखा अवस्था मिलेन।');};
const school=x=>typeof x==='string'&&/^\d{9}$/.test(x);
const mid=x=>typeof x==='string'&&/^2083-84-[A-Za-z0-9_-]{1,128}-(0[1-9]|1[0-2])(?:-r[1-3])?$/.test(x);
const base=x=>x.replace(/-r[1-3]$/,'');
const money=x=>Number.isSafeInteger(x)&&x>=0&&x<=100000000000000;
const keys=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
const canonical=x=>x&&typeof x==='object'?Array.isArray(x)?x.map(canonical):Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
const slots=type=>PAYROLL_COMPONENTS.filter(x=>x.type===type&&x.id!=='grade').map(x=>x.id);
const groups=[['earnings',['basePlusGrade',...slots('earning')],'earnings',true],['employerExpense',slots('employerContribution'),'employer',true],['employeeLiability',slots('deduction'),'deductions',false],['employerLiability',slots('employerContribution'),'employer',false]];
const stateCollection='accounting_salary_multi_demo_state',salaryCollection='accounting_salary_multi_demo_vouchers',fundCollection='accounting_salary_multi_demo_settlements';
function scoped(x,s,m,u){return x?.schoolId===s&&x.fiscalYear===fy&&x.monthId===m&&x.approverUid===u.uid&&typeof x.makerUid==='string'&&x.makerUid!==u.uid;}
export function createAtomicDemoClient({db,api,verifiedSession}){
 if(db?.app?.options?.projectId!==project||db?._databaseId?.projectId!==project||typeof verifiedSession!=='function'||typeof api?.writeBatch!=='function')fail();
 const path=(s,c,k)=>api.doc(db,'schools/'+s+'/'+c+'/'+k);
 async function check(s,uid){
  const u=await verifiedSession();if(!school(s)||u?.schoolId!==s||u.role!=='approver'||typeof u.uid!=='string'||!u.uid||(uid&&u.uid!==uid))fail();return u;
 }
 async function get(p){const snap=await api.getDocFromServer(p);if(!snap.exists())fail();return snap.data();}
 async function state(s,u,maker){
  const out=Object.fromEntries(await Promise.all(groups.map(async ([k,fields,field,expense])=>{
   const v=await get(path(s,stateCollection,k));
   if(v.schema!=='atomic-multi-demo-state-v1'||v.syntheticOnly!==true||v.schoolId!==s||v.fiscalYear!==fy||v.kind!==k||v.status!=='open'||v.approverUid!==u.uid||v.makerUid!==maker||!Number.isSafeInteger(v.revision)||v.revision<0||v.revision>=10000000||!keys(v.amounts,fields)||!Object.values(v.amounts).every(money)||!money(v.bankBalancePaisa)||typeof v.lastDate!=='string'||typeof v.lastVoucherId!=='string'||!keys(v.limits,expense?fields:[])||!Object.values(v.limits).every(money))fail();
   if(expense&&fields.some(f=>v.amounts[f]>v.limits[f]))fail();
   return [k,v];
  })));
  if(Object.values(out).some(x=>x.revision!==out.earnings.revision||x.lastDate!==out.earnings.lastDate||x.lastVoucherId!==out.earnings.lastVoucherId))fail();
  await check(s,u.uid);return out;
 }
 async function commit(s,u,collection,v,states){
  await check(s,u.uid);
  const batch=api.writeBatch(db);
  batch.set(path(s,collection,v.voucherId),{...v,createdAt:api.serverTimestamp()});
  for(const [k,n] of Object.entries(states))batch.set(path(s,stateCollection,k),n);
  // Never automatically retry a stale state. A failed or ambiguous request
  // can only be recovered by reading its immutable voucher explicitly.
  await batch.commit();
  const stored=await get(path(s,collection,v.voucherId)),{createdAt,...rest}=stored;
  await check(s,u.uid);
  if(typeof createdAt?.toMillis!=='function'||!same(rest,v))fail();
  return {voucherId:v.voucherId,stateRevision:v.stateRevision,syntheticOnly:true,postingAuthorized:false,paymentAuthorized:false,remittanceAuthorized:false};
 }
 const advance=(old,v)=>Object.fromEntries(Object.entries(old).map(([k,o])=>[k,{...o,revision:v.stateRevision,lastDate:v.date,lastVoucherId:v.voucherId,amounts:{...o.amounts}}]));
 const date=x=>typeof x==='string'&&/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(x);
 return Object.freeze({
 async readState(s){
  const u=await check(s),first=await get(path(s,stateCollection,'earnings'));
  if(typeof first.makerUid!=='string'||!first.makerUid||first.makerUid===u.uid)fail();
  const current=await state(s,u,first.makerUid);
  const total=values=>Object.values(values).reduce((a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail();return n;},0);
  return {schoolId:s,stateRevision:current.earnings.revision,lastDate:current.earnings.lastDate,bankPaisa:current.earnings.bankBalancePaisa,expensePaisa:total(current.earnings.amounts)+total(current.employerExpense.amounts),liabilityPaisa:total(current.employeeLiability.amounts)+total(current.employerLiability.amounts),syntheticOnly:true,postingAuthorized:false};
 },
 async readVoucher(s,m,fundId=null){
  if(!mid(m)||fundId!==null&&(!FUND_SCHEDULES.some(f=>f.id===fundId)||['loan','other','citLegacy'].includes(fundId)))fail();
  const u=await check(s),vid=base(m)+(fundId===null?'':'-'+fundId);
  const v=await get(path(s,fundId===null?salaryCollection:fundCollection,vid));
  if(!scoped(v,s,m,u)||v.voucherId!==vid||v.syntheticOnly!==true||v.schema!==(fundId===null?'atomic-multi-demo-voucher-v1':'atomic-multi-demo-settlement-v1')||fundId!==null&&v.fundId!==fundId)fail();
  await check(s,u.uid);return v;
 },
 async postSalary(input){
  if(!keys(input,['schoolId','monthId','expectedRevision'])||!mid(input.monthId)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)fail();
  const s=input.schoolId,m=input.monthId,vid=base(m),u=await check(s);
  const [p,b,r]=await Promise.all([get(path(s,'accounting_salary_browser_months',m)),get(path(s,'accounting_salary_browser_bank_evidence',vid)),get(path(s,'accounting_salary_browser_bank_evidence_reviews',vid))]);
  if(![p,b,r].every(x=>scoped(x,s,m,u)&&x.makerUid===p.makerUid)||p.schema!=='browser-salary-month-proposal-v1'||b.schema!=='browser-salary-bank-evidence-v1'||r.schema!=='browser-salary-bank-evidence-review-v1'||b.evidenceId!==vid||r.evidenceId!==vid||r.decision!=='approve'||b.amountPaisa!==p.netPaisa||!date(b.depositDate)||!money(p.netPaisa)||p.netPaisa===0||!money(p.totalCostPaisa)||!money(p.basePlusGradePaisa))fail();
  const old=await state(s,u,p.makerUid);if(old.earnings.revision!==input.expectedRevision||b.depositDate<old.earnings.lastDate)fail();
  const v={schoolId:s,fiscalYear:fy,voucherId:vid,monthId:m,staffId:p.staffId,period:p.period,makerUid:p.makerUid,approverUid:u.uid,earnings:p.earnings,deductions:p.deductions,employer:p.employer,basePlusGradePaisa:p.basePlusGradePaisa,netPaisa:p.netPaisa,totalCostPaisa:p.totalCostPaisa,date:b.depositDate,stateRevision:input.expectedRevision+1,schema:'atomic-multi-demo-voucher-v1',syntheticOnly:true};
  const next=advance(old,v);
  for(const [k,fields,field,expense] of groups)for(const f of fields){
   const delta=f==='basePlusGrade'?v.basePlusGradePaisa:v[field][f]??0,n=old[k].amounts[f]+delta;
   if(!money(delta)||!money(n)||expense&&n>old[k].limits[f])fail();next[k].amounts[f]=n;
  }
  next.earnings.bankBalancePaisa-=v.netPaisa;if(!money(next.earnings.bankBalancePaisa))fail();
  return commit(s,u,salaryCollection,v,next);
 },
 async settleFund(input){
  if(!keys(input,['schoolId','monthId','fundId','expectedRevision'])||!mid(input.monthId)||!Number.isSafeInteger(input.expectedRevision)||input.expectedRevision<0)fail();
  const s=input.schoolId,m=input.monthId,f=FUND_SCHEDULES.find(x=>x.id===input.fundId),vid=base(m);
  if(!f||['loan','other','citLegacy'].includes(f.id)||f.employee.length>1||f.employer.length>1)fail();
  const u=await check(s),eid=vid+'-'+f.id;
  const [p,e,r]=await Promise.all([get(path(s,salaryCollection,vid)),get(path(s,'accounting_salary_browser_fund_evidence',eid)),get(path(s,'accounting_salary_browser_fund_evidence_reviews',eid))]);
  if(![p,e,r].every(x=>scoped(x,s,m,u)&&x.makerUid===p.makerUid)||p.schema!=='atomic-multi-demo-voucher-v1'||p.syntheticOnly!==true||p.voucherId!==vid||e.schema!=='browser-salary-fund-evidence-v1'||r.schema!=='browser-salary-fund-evidence-review-v1'||e.evidenceId!==eid||r.evidenceId!==eid||e.fundId!==f.id||r.fundId!==f.id||r.decision!=='approve'||!date(e.depositDate)||e.depositDate<p.date)fail();
  const employeePaisa=p.deductions[f.employee[0]]??0,employerPaisa=p.employer[f.employer[0]]??0,amountPaisa=employeePaisa+employerPaisa;
  if(!money(employeePaisa)||!money(employerPaisa)||!money(amountPaisa)||!amountPaisa||e.employeePaisa!==employeePaisa||e.employerPaisa!==employerPaisa||e.amountPaisa!==amountPaisa)fail();
  const old=await state(s,u,p.makerUid);if(old.earnings.revision!==input.expectedRevision||e.depositDate<old.earnings.lastDate)fail();
  const v={schoolId:s,fiscalYear:fy,voucherId:eid,salaryVoucherId:vid,monthId:m,staffId:p.staffId,period:p.period,makerUid:p.makerUid,approverUid:u.uid,fundId:f.id,employeePaisa,employerPaisa,amountPaisa,date:e.depositDate,stateRevision:input.expectedRevision+1,schema:'atomic-multi-demo-settlement-v1',syntheticOnly:true};
  const next=advance(old,v);next.earnings.bankBalancePaisa-=amountPaisa;
  if(employeePaisa)next.employeeLiability.amounts[f.employee[0]]-=employeePaisa;
  if(employerPaisa)next.employerLiability.amounts[f.employer[0]]-=employerPaisa;
  if(!money(next.earnings.bankBalancePaisa)||!Object.values(next.employeeLiability.amounts).every(money)||!Object.values(next.employerLiability.amounts).every(money))fail();
  return commit(s,u,fundCollection,v,next);
 }
 });
}
