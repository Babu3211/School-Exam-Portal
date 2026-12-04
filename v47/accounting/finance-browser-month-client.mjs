// Demo-only direct monthly proposal transport. No ledger or payment operations.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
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
 const revision=input?.revision??0;
 if(!Number.isInteger(revision)||revision<0||revision>3||!keys(input,['schoolId','proposalId','period','earnings','deductions','employer','reference',...('revision' in (input??{})?['revision']:[])])||!school(input.schoolId)||!pid(input.proposalId)||!reference(input.reference)||!Number.isInteger(input.period)||input.period<1||input.period>12||!id(uid))fail();
 if(p?.schoolId!==input.schoolId||p.fiscalYear!==fy||p.proposalId!==input.proposalId||p.makerUid!==uid||!id(p.staffId)||!id(p.approverUid)||p.approverUid===uid||input.period<p.fromPeriod||input.period>p.toPeriod||!['browser-fixed-salary-proposal-v1','browser-annex7-salary-proposal-v1'].includes(p.schema))fail();
 const basePlusGradePaisa=p.schema==='browser-fixed-salary-proposal-v1'?p.fixedPaisa:p.monthlyPaisa;
 if(!money(basePlusGradePaisa)||!basePlusGradePaisa)fail();
 const common={schoolId:input.schoolId,fiscalYear:fy,monthId:'2083-84-'+p.staffId+'-'+String(input.period).padStart(2,'0')+(revision?'-r'+revision:''),proposalId:p.proposalId,staffId:p.staffId,period:input.period,makerUid:uid,approverUid:p.approverUid,basePlusGradePaisa,reference:input.reference};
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
 const mid=v=>typeof v==='string'&&/^2083-84-[A-Za-z0-9_-]{1,128}-(0[1-9]|1[0-2])(?:-r[1-3])?$/.test(v);
 async function readMonth(s,m,role){
  if(!mid(m))fail();
  const u=await verifiedSession();
  if(!['accountant','approver'].includes(u?.role)||role&&u.role!==role)fail();
  await check(s,u.role,u.uid);
  const v=await get(path(s,'accounting_salary_browser_months',m));
  if(v.schoolId!==s||v.fiscalYear!==fy||v.monthId!==m||v.schema!=='browser-salary-month-proposal-v1'||(u.role==='accountant'?v.makerUid:v.approverUid)!==u.uid)fail();
  await check(s,u.role,u.uid);
  return {v,u};
 }
 const bankCollection='accounting_salary_browser_bank_evidence',bankReviewCollection=bankCollection+'_reviews';
 const baseId=m=>m.replace(/-r[1-3]$/,'');
 async function bankRecord(s,m,role){
  const {v,u}=await readMonth(s,m,role),eid=baseId(m);
  const e=await get(path(s,bankCollection,eid));
  if(e.schoolId!==s||e.fiscalYear!==fy||e.evidenceId!==eid||e.monthId!==m||e.staffId!==v.staffId||e.period!==v.period||e.makerUid!==v.makerUid||e.approverUid!==v.approverUid||e.amountPaisa!==v.netPaisa||e.schema!=='browser-salary-bank-evidence-v1')fail();
  await check(s,u.role,u.uid);return {e,u};
 }
 async function immutableReceipt(dest,value,u){
  await check(value.schoolId,u.role,u.uid);
  try{await api.setDoc(dest,{...value,createdAt:api.serverTimestamp()});}catch(err){
   let old;try{old=await get(dest);}catch{throw err;}
   const {createdAt,...rest}=old;if(typeof createdAt?.toMillis!=='function'||!same(rest,value))fail();
  }
  const {createdAt,...rest}=await get(dest);
  await check(value.schoolId,u.role,u.uid);
  if(typeof createdAt?.toMillis!=='function'||!same(rest,value))fail();
 }
 const fundCollection='accounting_salary_browser_fund_evidence',fundReviewCollection=fundCollection+'_reviews';
 function fundAmount(v,fundId){
  const f=FUND_SCHEDULES.find(x=>x.id===fundId);
  if(!f||['loan','other','citLegacy'].includes(fundId))fail();
  const sum=(map,ks)=>ks.reduce((n,k)=>{const value=map[k]??0;if(!money(value))fail();return n+value;},0);
  const employeePaisa=sum(v.deductions,f.employee),employerPaisa=sum(v.employer,f.employer),amountPaisa=employeePaisa+employerPaisa;
  if(!amountPaisa||!Number.isSafeInteger(amountPaisa))fail();
  return {employeePaisa,employerPaisa,amountPaisa};
 }
 async function fundRecord(s,m,f,role){
  const {v,u}=await readMonth(s,m,role),amount=fundAmount(v,f),eid=baseId(m)+'-'+f;
  const e=await get(path(s,fundCollection,eid));
  if(e.schema!=='browser-salary-fund-evidence-v1'||e.schoolId!==s||e.fiscalYear!==fy||e.evidenceId!==eid||e.monthId!==m||e.staffId!==v.staffId||e.period!==v.period||e.makerUid!==v.makerUid||e.approverUid!==v.approverUid||e.fundId!==f||Object.keys(amount).some(k=>e[k]!==amount[k]))fail();
  await check(s,u.role,u.uid);return {e,u};
 }
 return Object.freeze({
 async listAssignedMonths(input){
  if(!keys(input,['schoolId','counterpartUid','pageSize',...('afterMonthId' in (input??{})?['afterMonthId']:[])])||!id(input.counterpartUid)||!Number.isInteger(input.pageSize)||input.pageSize<1||input.pageSize>20||input.afterMonthId!==undefined&&!mid(input.afterMonthId))fail();
  const u=await verifiedSession();
  if(!['accountant','approver'].includes(u?.role)||u.uid===input.counterpartUid)fail();
  await check(input.schoolId,u.role,u.uid);
  const makerUid=u.role==='accountant'?u.uid:input.counterpartUid,approverUid=u.role==='approver'?u.uid:input.counterpartUid;
  const args=[api.where('schoolId','==',input.schoolId),api.where('fiscalYear','==',fy),api.where('makerUid','==',makerUid),api.where('approverUid','==',approverUid),api.orderBy(api.documentId())];
  if(input.afterMonthId!==undefined)args.push(api.startAfter(input.afterMonthId));
  args.push(api.limit(input.pageSize));
  const result=await api.getDocsFromServer(api.query(api.collection(db,'schools/'+input.schoolId+'/accounting_salary_browser_months'),...args));
  const rows=result.docs.map(s=>{
   const v=s.data();
   if(v.schoolId!==input.schoolId||v.fiscalYear!==fy||v.makerUid!==makerUid||v.approverUid!==approverUid||v.monthId!==s.id||!mid(s.id)||v.schema!=='browser-salary-month-proposal-v1')fail();
   return {monthId:v.monthId,staffId:v.staffId,period:v.period,netPaisa:v.netPaisa,totalCostPaisa:v.totalCostPaisa};
  });
  await check(input.schoolId,u.role,u.uid);
  return {rows,nextMonthId:rows.length===input.pageSize?rows.at(-1).monthId:null,syntheticOnly:true,postingAuthorized:false};
 },
 async saveFundEvidence(input){
  if(!keys(input,['schoolId','monthId','fundId','remittanceReference','depositDate'])||!reference(input.remittanceReference)||typeof input.depositDate!=='string'||!/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(input.depositDate))fail();
  const {v,u}=await readMonth(input.schoolId,input.monthId,'accountant'),amount=fundAmount(v,input.fundId);
  const r=await get(path(v.schoolId,'accounting_salary_browser_month_reviews',v.monthId));
  if(r.schoolId!==v.schoolId||r.fiscalYear!==fy||r.monthId!==v.monthId||r.makerUid!==v.makerUid||r.approverUid!==v.approverUid||r.schema!=='browser-salary-month-review-v1'||r.decision!=='approve')fail();
  const period=['2083-04','2083-05','2083-06','2083-07','2083-08','2083-09','2083-10','2083-11','2083-12','2084-01','2084-02','2084-03'][v.period-1];
  if(!period||input.depositDate<period+'-01')fail();
  const evidenceId=baseId(v.monthId)+'-'+input.fundId,value={schoolId:v.schoolId,fiscalYear:fy,evidenceId,monthId:v.monthId,staffId:v.staffId,period:v.period,makerUid:v.makerUid,approverUid:v.approverUid,fundId:input.fundId,...amount,remittanceReference:input.remittanceReference,depositDate:input.depositDate,schema:'browser-salary-fund-evidence-v1'};
  await immutableReceipt(path(v.schoolId,fundCollection,evidenceId),value,u);
  return {evidenceId,monthId:v.monthId,evidenceStored:true,remittanceAuthorized:false,postingAuthorized:false};
 },
 async readFundEvidence(s,m,f){return (await fundRecord(s,m,f)).e;},
 async readFundReview(s,m,f){
  const {e,u}=await fundRecord(s,m,f),r=await get(path(s,fundReviewCollection,e.evidenceId));
  if(r.schema!=='browser-salary-fund-evidence-review-v1'||r.schoolId!==s||r.fiscalYear!==fy||r.evidenceId!==e.evidenceId||r.monthId!==m||r.fundId!==f||r.makerUid!==e.makerUid||r.approverUid!==e.approverUid||!['approve','return'].includes(r.decision))fail();
  await check(s,u.role,u.uid);return r;
 },
 async reviewFundEvidence(input){
  if(!keys(input,['schoolId','monthId','fundId','decision','reason'])||!['approve','return'].includes(input.decision)||typeof input.reason!=='string'||input.reason!==input.reason.trim()||input.reason.length>300||input.decision==='return'&&!input.reason||/[\u0000-\u001f]/.test(input.reason))fail();
  const {e,u}=await fundRecord(input.schoolId,input.monthId,input.fundId,'approver');
  const value={schoolId:e.schoolId,fiscalYear:fy,evidenceId:e.evidenceId,monthId:e.monthId,fundId:e.fundId,makerUid:e.makerUid,approverUid:e.approverUid,decision:input.decision,reason:input.reason,schema:'browser-salary-fund-evidence-review-v1'};
  await immutableReceipt(path(e.schoolId,fundReviewCollection,e.evidenceId),value,u);
  return {evidenceId:e.evidenceId,reviewRecorded:true,decision:value.decision,remittanceAuthorized:false,postingAuthorized:false};
 },
 async saveBankEvidence(input){
  if(!keys(input,['schoolId','monthId','bankReference','depositDate'])||!reference(input.bankReference)||typeof input.depositDate!=='string'||!/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(input.depositDate))fail();
  const {v,u}=await readMonth(input.schoolId,input.monthId,'accountant');
  const r=await get(path(v.schoolId,'accounting_salary_browser_month_reviews',v.monthId));
  if(r.schoolId!==v.schoolId||r.fiscalYear!==fy||r.monthId!==v.monthId||r.makerUid!==v.makerUid||r.approverUid!==v.approverUid||r.schema!=='browser-salary-month-review-v1'||r.decision!=='approve'||!Number.isSafeInteger(v.netPaisa)||v.netPaisa<=0)fail();
  const period=['2083-04','2083-05','2083-06','2083-07','2083-08','2083-09','2083-10','2083-11','2083-12','2084-01','2084-02','2084-03'][v.period-1];
  if(!period||input.depositDate<period+'-01')fail();
  const evidenceId=baseId(v.monthId),value={schoolId:v.schoolId,fiscalYear:fy,evidenceId,monthId:v.monthId,staffId:v.staffId,period:v.period,makerUid:v.makerUid,approverUid:v.approverUid,amountPaisa:v.netPaisa,bankReference:input.bankReference,depositDate:input.depositDate,schema:'browser-salary-bank-evidence-v1'};
  await immutableReceipt(path(v.schoolId,bankCollection,evidenceId),value,u);
  return {evidenceId,monthId:v.monthId,evidenceStored:true,paymentAuthorized:false,postingAuthorized:false};
 },
 async readBankEvidence(s,m){return (await bankRecord(s,m)).e;},
 async readBankReview(s,m){
  const {e,u}=await bankRecord(s,m),r=await get(path(s,bankReviewCollection,e.evidenceId));
  if(r.schoolId!==s||r.fiscalYear!==fy||r.monthId!==m||r.evidenceId!==e.evidenceId||r.makerUid!==e.makerUid||r.approverUid!==e.approverUid||r.schema!=='browser-salary-bank-evidence-review-v1'||!['approve','return'].includes(r.decision))fail();
  await check(s,u.role,u.uid);return r;
 },
 async readApprovedLedgerEntry(input){
  if(!keys(input,['schoolId','monthId','fundIds'])||!Array.isArray(input.fundIds)||input.fundIds.length>14||new Set(input.fundIds).size!==input.fundIds.length||input.fundIds.some(f=>!FUND_SCHEDULES.some(x=>x.id===f)||['loan','other','citLegacy'].includes(f)))fail();
  const {v,u}=await readMonth(input.schoolId,input.monthId),s=v.schoolId,m=v.monthId;
  const review=await get(path(s,'accounting_salary_browser_month_reviews',m));
  const {e:bankEvidence}=await bankRecord(s,m,u.role);
  const bankReview=await get(path(s,bankReviewCollection,bankEvidence.evidenceId));
  const scope=r=>r.schoolId===s&&r.fiscalYear===fy&&r.monthId===m&&r.makerUid===v.makerUid&&r.approverUid===v.approverUid&&r.decision==='approve';
  if(!scope(review)||review.schema!=='browser-salary-month-review-v1'||!scope(bankReview)||bankReview.schema!=='browser-salary-bank-evidence-review-v1'||bankReview.evidenceId!==bankEvidence.evidenceId)fail();
  const receipts=[];
  for(const fundId of input.fundIds){
   await check(s,u.role,u.uid);
   const {e:evidence}=await fundRecord(s,m,fundId,u.role);
   const r=await get(path(s,fundReviewCollection,evidence.evidenceId));
   if(!scope(r)||r.schema!=='browser-salary-fund-evidence-review-v1'||r.fundId!==fundId||r.evidenceId!==evidence.evidenceId)fail();
   receipts.push({evidence,review:r});
  }
  await check(s,u.role,u.uid);
  // Only explicitly selected receipts. Missing selections are not a statement
  // that no other fund payments exist. No production or completeness claim.
  return {month:v,review,bankEvidence,bankReview,receipts};
 },
 async reviewBankEvidence(input){
  if(!keys(input,['schoolId','monthId','decision','reason'])||!['approve','return'].includes(input.decision)||typeof input.reason!=='string'||input.reason!==input.reason.trim()||input.reason.length>300||input.decision==='return'&&!input.reason||/[\u0000-\u001f]/.test(input.reason))fail();
  const {e,u}=await bankRecord(input.schoolId,input.monthId,'approver');
  const value={schoolId:e.schoolId,fiscalYear:fy,evidenceId:e.evidenceId,monthId:e.monthId,makerUid:e.makerUid,approverUid:e.approverUid,decision:input.decision,reason:input.reason,schema:'browser-salary-bank-evidence-review-v1'};
  await immutableReceipt(path(e.schoolId,bankReviewCollection,e.evidenceId),value,u);
  return {evidenceId:e.evidenceId,reviewRecorded:true,decision:value.decision,paymentAuthorized:false,postingAuthorized:false};
 },
 async read(s,m){return (await readMonth(s,m)).v;},
 async readReview(s,m){
  const {v,u}=await readMonth(s,m);
  const r=await get(path(s,'accounting_salary_browser_month_reviews',m));
  if(r.schoolId!==s||r.fiscalYear!==fy||r.monthId!==m||r.makerUid!==v.makerUid||r.approverUid!==v.approverUid||r.schema!=='browser-salary-month-review-v1'||!['approve','return'].includes(r.decision))fail();
  await check(s,u.role,u.uid);return r;
 },
 async review(input){
  if(!keys(input,['schoolId','monthId','decision','reason'])||!['approve','return'].includes(input.decision)||typeof input.reason!=='string'||input.reason!==input.reason.trim()||input.reason.length>300||input.decision==='return'&&!input.reason||/[\u0000-\u001f]/.test(input.reason))fail();
  const {v,u}=await readMonth(input.schoolId,input.monthId,'approver');
  if(v.makerUid===u.uid)fail();
  const review={schoolId:v.schoolId,fiscalYear:fy,monthId:v.monthId,makerUid:v.makerUid,approverUid:u.uid,decision:input.decision,reason:input.reason,schema:'browser-salary-month-review-v1'};
  const dest=path(v.schoolId,'accounting_salary_browser_month_reviews',v.monthId);
  await check(v.schoolId,'approver',u.uid);
  try{await api.setDoc(dest,{...review,createdAt:api.serverTimestamp()});}catch(e){
   let stored;try{stored=await get(dest);}catch{throw e;}
   const {createdAt,...rest}=stored;if(typeof createdAt?.toMillis!=='function'||!same(rest,review))fail();
  }
  const {createdAt,...stored}=await get(dest);
  await check(v.schoolId,'approver',u.uid);
  if(typeof createdAt?.toMillis!=='function'||!same(stored,review))fail();
  return {monthId:v.monthId,reviewRecorded:true,decision:review.decision,postingAuthorized:false,paymentAuthorized:false};
 },
 async save(input){
  const u=await check(input?.schoolId,'accountant');
  if(!pid(input?.proposalId))fail();
  const p=await get(path(input.schoolId,'accounting_salary_browser_proposals',input.proposalId));
  const r=await get(path(input.schoolId,'accounting_salary_browser_decisions',input.proposalId));
  if(r.schoolId!==input.schoolId||r.fiscalYear!==fy||r.proposalId!==input.proposalId||r.makerUid!==u.uid||r.approverUid!==p.approverUid||r.decision!=='approve'||r.schema!=='browser-fixed-salary-decision-v1')fail();
  const {anchor,groups,summary}=buildMonthlyProposal(input,p,u.uid);
  if(input.revision){
   const base=anchor.monthId.replace(/-r[1-3]$/,'');
   const prev=base+(input.revision===1?'':'-r'+(input.revision-1));
   const prior=await get(path(input.schoolId,'accounting_salary_browser_month_reviews',prev));
   if(prior.schoolId!==input.schoolId||prior.fiscalYear!==fy||prior.monthId!==prev||prior.makerUid!==anchor.makerUid||prior.approverUid!==anchor.approverUid||prior.schema!=='browser-salary-month-review-v1'||prior.decision!=='return')fail();
  }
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
