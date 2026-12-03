// Demo-only direct monthly proposal transport. No ledger or payment operations.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
const project='demo-smss-v47-accounting',fy='2083/84';
const fail=()=>{throw Error('मासिक तलब प्रस्ताव वा सुरक्षित अभिलेख मिलेन।');};
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const pid=v=>typeof v==='string'&&/^[a-f0-9]{32}$/.test(v);
const school=v=>typeof v==='string'&&/^\d{9}$/.test(v);
const money=v=>Number.isSafeInteger(v)&&v>=0&&v<=1000000000;
const reference=v=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=160&&!/[\u0000-\u001f]/.test(v);
const keys=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===[...k].sort().join(',');
const types={earnings:'earning',deductions:'deduction',employer:'employerContribution'};
const canonical=v=>v&&typeof v==='object'?Array.isArray(v)?v.map(canonical):Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const same=(a,b)=>JSON.stringify(canonical(a))===JSON.stringify(canonical(b));
export function buildMonthlyProposal(input,p,uid){
 if(!keys(input,['schoolId','proposalId','period','earnings','deductions','employer','reference'])||!school(input.schoolId)||!pid(input.proposalId)||!reference(input.reference)||!Number.isInteger(input.period)||input.period<1||input.period>12||!id(uid))fail();
 if(p?.schoolId!==input.schoolId||p.fiscalYear!==fy||p.proposalId!==input.proposalId||p.makerUid!==uid||!id(p.staffId)||!id(p.approverUid)||p.approverUid===uid||input.period<p.fromPeriod||input.period>p.toPeriod||!['browser-fixed-salary-proposal-v1','browser-annex7-salary-proposal-v1'].includes(p.schema))fail();
 const basePlusGradePaisa=p.schema==='browser-fixed-salary-proposal-v1'?p.fixedPaisa:p.monthlyPaisa;
 if(!money(basePlusGradePaisa)||!basePlusGradePaisa)fail();
 const common={schoolId:input.schoolId,fiscalYear:fy,monthId:'2083-84-'+p.staffId+'-'+String(input.period).padStart(2,'0'),proposalId:p.proposalId,staffId:p.staffId,period:input.period,makerUid:uid,approverUid:p.approverUid,basePlusGradePaisa,reference:input.reference};
 const groups=Object.entries(types).map(([kind,type])=>{
  const values=input[kind],allowed=new Set(PAYROLL_COMPONENTS.filter(c=>c.type===type&&c.id!=='grade').map(c=>c.id));
  if(!values||Object.getPrototypeOf(values)!==Object.prototype||Object.entries(values).some(([k,v])=>!allowed.has(k)||!money(v)))fail();
  const totalPaisa=Object.values(values).reduce((a,b)=>a+b,0);
  return {...common,kind,values:{...values},totalPaisa,schema:'browser-salary-month-group-v1'};
 });
 if((input.earnings.incentive??0)>0&&p.schema!=='browser-annex7-salary-proposal-v1'||(input.deductions.cit??0)>0&&(input.deductions.savingsGrowthEmployee??0)>0)fail();
 const [earningPaisa,deductionPaisa,employerPaisa]=groups.map(g=>g.totalPaisa),grossPaisa=basePlusGradePaisa+earningPaisa,netPaisa=grossPaisa-deductionPaisa,totalCostPaisa=grossPaisa+employerPaisa;
 if(netPaisa<0)fail();
 const {reference:ignored,...anchorScope}=common;
 return {anchor:{...anchorScope,paySchema:p.schema,schema:'browser-salary-month-anchor-v1'},groups,summary:{...common,earnings:{...input.earnings},deductions:{...input.deductions},employer:{...input.employer},earningPaisa,deductionPaisa,employerPaisa,grossPaisa,netPaisa,totalCostPaisa,schema:'browser-salary-month-proposal-v1'}};
}
export function createBrowserMonthlyClient({db,api,verifiedSession}){
 if(db?.app?.options?.projectId!==project||db?._databaseId?.projectId!==project||typeof verifiedSession!=='function')fail();
 const check=async(s,role,uid)=>{const u=await verifiedSession();if(!school(s)||u?.schoolId!==s||!id(u.uid)||u.role!==role||uid&&u.uid!==uid)fail();return u;};
 const path=(s,c,k)=>api.doc(db,'schools/'+s+'/'+c+'/'+k);
 async function get(p){const snap=await api.getDocFromServer(p);if(!snap.exists())fail();return snap.data();}
 // An explicitly repeated Save may resume only the identical payload.
 // Never interpret permission-denied as "missing", and never overwrite a record.
 async function ensure(p,value,u){
  await check(value.schoolId,'accountant',u.uid);
  try{await api.setDoc(p,{...value,createdAt:api.serverTimestamp()});}
  catch(e){
   let stored;try{stored=await get(p);}catch{throw e;}
   const {createdAt,...rest}=stored;
   if(typeof createdAt?.toMillis!=='function'||!same(rest,value))fail();
  }
 }
 return Object.freeze({async save(input){
  const u=await check(input?.schoolId,'accountant');
  if(!pid(input?.proposalId))fail();
  const p=await get(path(input.schoolId,'accounting_salary_browser_proposals',input.proposalId));
  const r=await get(path(input.schoolId,'accounting_salary_browser_decisions',input.proposalId));
  if(r.schoolId!==input.schoolId||r.fiscalYear!==fy||r.proposalId!==input.proposalId||r.makerUid!==u.uid||r.approverUid!==p.approverUid||r.decision!=='approve'||r.schema!=='browser-fixed-salary-decision-v1')fail();
  const {anchor,groups,summary}=buildMonthlyProposal(input,p,u.uid);
  await ensure(path(input.schoolId,'accounting_salary_browser_month_anchors',anchor.monthId),anchor,u);
  for(const g of groups){
   if(g.kind==='deductions'){
    const first=new Set(["tax","pfEmployee","pensionEmployee","ssfEmployee","cit","savingsGrowthEmployee","citPensionEmployee","teacherInsuranceEmployee"]);
    for(const kind of ['deductionA','deductionB']){
     const values=Object.fromEntries(Object.entries(g.values).filter(([k])=>first.has(k)===(kind==='deductionA')));
     const part={...g,kind,values,totalPaisa:Object.values(values).reduce((a,b)=>a+b,0)};
     await ensure(path(input.schoolId,'accounting_salary_browser_month_groups',g.monthId+'-'+kind),part,u);
    }
   }
   await ensure(path(input.schoolId,'accounting_salary_browser_month_groups',g.monthId+'-'+g.kind),g,u);
  }
  const dest=path(input.schoolId,'accounting_salary_browser_months',summary.monthId);
  await ensure(dest,summary,u);
  const {createdAt,...stored}=await get(dest);
  await check(input.schoolId,'accountant',u.uid);
  if(typeof createdAt?.toMillis!=='function'||!same(stored,summary))fail();
  return {monthId:summary.monthId,proposalStored:true,postingAuthorized:false,paymentAuthorized:false};
 }});
}
