// Private, read-only monthly salary calculation candidate. No route or write authority.
import {createHash} from 'node:crypto';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {isDeepStrictEqual} from 'node:util';
import {verifyPrivateFinanceActor} from './finance-private-write-boundary.mjs';
import {productionPayrollPaths,selectProductionMonthlyRoster,verifyProductionMonthlyProfile} from './finance-private-production-monthly-roster.mjs';
import {resolvePayroll2083} from './nepal-payroll-policy-resolver.mjs';
import {validateSalaryProfilePayload} from './nepal-payroll-profile-plan.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
import {resolveStaffAppointment} from '../staff-appointment-types.mjs';
import {v46StaffExcelRow} from '../v46-staff-excel-schema.mjs';
const fail=()=>{throw Error('Private monthly salary calculation refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
function checkRequest(request){
 if(!exact(request,['schoolId','fiscalYear','expectedRevision','input'])||!Number.isSafeInteger(request.expectedRevision)||request.expectedRevision<0||Buffer.byteLength(JSON.stringify(request))>32768)fail();
 const i=request.input;
 if(!exact(i,['staffId','month','reference','profileId','profileVersion','period','adjustments'])||!id(i.staffId)||!id(i.profileId)||i.profileVersion!==1||!exact(i.period,['unit','fullUnits','paidUnits','reference'])||!Array.isArray(i.adjustments)||i.adjustments.length>20)fail();
 for(const a of i.adjustments){
  if(!a||a.month!==i.month||!exact(a,a.method==='fixed'?['componentId','method','amountPaisa','prorate','reference','month']:['componentId','method','basisPoints','basis','prorate','reference','month']))fail();
 }
 monthIndex(i.month);
 return productionPayrollPaths(request.schoolId,request.fiscalYear);
}
async function calculateGroup({auth,db,idToken,scope,expectedRevision,inputs,env,reviewMakerUid=null,emulatorOnly=false,finish=null,writeReview=false}){
 const p=productionPayrollPaths(scope.schoolId,scope.fiscalYear),actor=await (emulatorOnly?verifyFinanceEmulatorToken({auth,db,idToken}):verifyPrivateFinanceActor({auth,db,idToken,env}));
 if(!id(actor.uid)||writeReview&&(!emulatorOnly||reviewMakerUid===null||!finish))fail();
 const {schoolId,fiscalYear}=scope;
 if(reviewMakerUid!==null&&(!id(reviewMakerUid)||reviewMakerUid===actor.uid))fail();
 const makerUid=reviewMakerUid??actor.uid;
 return db.runTransaction(async tx=>{
  const read=paths=>tx.getAll(...paths.map(x=>db.doc(x)));
  const [s,g,y,c,checker]=await read([p.school,p.grants+'/'+makerUid,p.year,p.config,...(reviewMakerUid===null?[]:[p.grants+'/'+actor.uid])]);
  if(reviewMakerUid!==null){const v=checker.data();if(!exact(v,['schoolId','uid','role','active'])||v.schoolId!==schoolId||v.uid!==actor.uid||v.role!=='approver'||v.active!==true)fail();}
  const config=c.data(),year=y.data(),school=s.data(),grant=g.data(),selectedByMonth=new Map(),proofPaths=new Set(),profiles=[];
  for(const input of inputs){
   let selection=selectedByMonth.get(input.month);
   if(!selection){selection=selectProductionMonthlyRoster({request:{...scope,month:input.month,expectedRevision,after:null,pageSize:25},actorUid:makerUid,school,grant,year,config});selectedByMonth.set(input.month,selection);}
   const idx=monthIndex(input.month),profile=config.profiles.find(x=>x.id===input.profileId&&x.staffId===input.staffId&&x.version===input.profileVersion&&monthIndex(x.fromMonth)<=idx&&monthIndex(x.toMonth)>=idx);
   if(!profile||!selection.staff.get(input.staffId)?.active)fail();
   const paths=[p.drafts+'/'+profile.id,p.reviews+'/'+profile.id,p.receipts+'/'+profile.id,p.school+'/staff/'+input.staffId];
   paths.forEach(x=>proofPaths.add(x));profiles.push({profile,paths});
  }
  const keys=[...proofPaths],snapshots=await read(keys),proof=new Map(keys.map((k,i)=>[k,snapshots[i].data()]));
  const now=new Date().toISOString();
  const results=inputs.map((input,i)=>{
   const {profile,paths}=profiles[i],[draft,decision,receipt,staff]=paths.map(k=>proof.get(k));
   verifyProductionMonthlyProfile({profile,draft,decision,receipt,revision:config.revision});
   if(receipt.at>now)fail();
   if(!staff||staff.schoolId!==schoolId||staff.active===false||!['कार्यरत','active','working'].includes(typeof staff.status==='string'?staff.status.trim().toLowerCase():'')||resolveStaffAppointment(staff.appointmentType)!==profile.appointment)fail();
   const row=v46StaffExcelRow(staff);if(typeof row[0]!=='string'||!row[0].trim()||typeof row[2]!=='string'||!row[2].trim())fail();
   const current={id:input.staffId,schoolId,active:true,name:row[2].trim(),appointment:profile.appointment};
   const {active,approval,...payload}=profile;
   validateSalaryProfilePayload(scope,current,payload);
   const resolved=resolvePayroll2083({schoolId,fiscalYear,config:{...config,staff:[current]},input:{...scope,...input},requireFunding:false});
   return {format:'smss-private-production-monthly-salary-preview-v1',revision:config.revision,month:input.month,profileId:resolved.profileId,profileVersion:resolved.profileVersion,row:resolved.row,readOnly:true,previewOnly:true,policyEvidenceVerified:false,backupEvidenceVerified:false,statutoryRatesVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
  });
  return finish?await finish({results,makerUid,actor,tx,db,p}):{results,makerUid};
 },writeReview?{maxAttempts:5}:{readOnly:true});
}
export async function calculatePrivateProductionMonthlySalary({auth,db,idToken,request,env}){
 checkRequest(request);
 const {schoolId,fiscalYear,expectedRevision,input}=request;
 const {results}=await calculateGroup({auth,db,idToken,scope:{schoolId,fiscalYear},expectedRevision,inputs:[input],env});
 return results[0];
}
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const digest=x=>createHash('sha256').update(JSON.stringify(canonical(x))).digest('hex');
async function salaryBatch({auth,db,idToken,request,env,reviewMakerUid=null,emulatorOnly=false,reviewDigest=null}){
 if(!exact(request,['schoolId','fiscalYear','expectedRevision','inputs'])||!Array.isArray(request.inputs)||request.inputs.length<1||request.inputs.length>100||Buffer.byteLength(JSON.stringify(request))>1048576)fail();
 const {schoolId,fiscalYear,expectedRevision,inputs}=request,scope={schoolId,fiscalYear},seen=new Set(),months=new Set(),staffIds=new Set();
 for(const input of inputs){
  checkRequest({...scope,expectedRevision,input});
  const key=input.staffId+'|'+input.month;
  if(seen.has(key))fail();seen.add(key);months.add(input.month);staffIds.add(input.staffId);
 }
 if(months.size>4||staffIds.size>25)fail();
 return calculateGroup({auth,db,idToken,scope,expectedRevision,inputs,env,reviewMakerUid,emulatorOnly,writeReview:reviewDigest!==null,finish:async({results,makerUid,actor,tx,db,p})=>{
 const fields=['basicPaisa','allowancePaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'];
 const totals=new Map(),staffTotals=new Map(),sum=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n)||n<0)fail();return n;};
 for(const {month,row} of results){
  const t=totals.get(month)??{month,count:0,...Object.fromEntries(fields.map(k=>[k,0]))};t.count++;
  for(const k of fields)t[k]=sum(t[k],row[k]);totals.set(month,t);
  const v=staffTotals.get(row.staffId)??{staffId:row.staffId,staffName:row.staffName,months:[],...Object.fromEntries(fields.map(k=>[k,0]))};
  if(v.staffName!==row.staffName)fail();v.months.push(month);for(const k of fields)v[k]=sum(v[k],row[k]);staffTotals.set(row.staffId,v);
 }
 const batch={format:'smss-private-production-salary-batch-preview-v1',revision:expectedRevision,results,monthlyTotals:[...totals.values()].sort((a,b)=>a.month.localeCompare(b.month)),staffTotals:[...staffTotals.values()].map(v=>({...v,months:v.months.sort()})).sort((a,b)=>a.staffId.localeCompare(b.staffId)),selectedStaffCount:staffIds.size,selectedOnly:true,completePayrollVerified:false,readOnly:true,previewOnly:true,policyEvidenceVerified:false,backupEvidenceVerified:false,statutoryRatesVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
 const batchDigest=digest({format:'smss-salary-batch-review-digest-v1',makerUid,request,batch});
 if(reviewDigest===null)return {...batch,batchDigest,makerUid,reviewRecorded:false};
 if(batchDigest!==reviewDigest)fail();
 const path=p.year+'/batch_review_rehearsals/'+batchDigest,ref=db.doc(path),old=(await tx.getAll(ref))[0].data();
 const stable={...scope,schema:'salary-batch-review-rehearsal-v1',batchDigest,makerUid,reviewerUid:actor.uid,configRevision:expectedRevision,selectedStaffCount:staffIds.size,selectedRowCount:results.length,syntheticOnly:true,approvalGranted:false,postingAuthorized:false,paymentAuthorized:false};
 if(old!==undefined){if(!isDeepStrictEqual(old,{...stable,at:old.at})||typeof old.at!=='string'||!Number.isFinite(Date.parse(old.at))||new Date(old.at).toISOString()!==old.at)fail();}
 else tx.create(ref,{...stable,at:new Date().toISOString()});
 return {format:'smss-salary-batch-review-rehearsal-receipt-v1',batchDigest,reviewRecorded:true,alreadyRecorded:old!==undefined,syntheticOnly:true,approvalGranted:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
 }});
}
export async function calculatePrivateProductionSalaryBatch({auth,db,idToken,request,env}){return salaryBatch({auth,db,idToken,request,env});}
export async function reviewPrivateProductionSalaryBatch({auth,db,idToken,request,env}){
 if(!exact(request,['makerUid','expectedDigest','batchRequest'])||!id(request.makerUid)||typeof request.expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(request.expectedDigest))fail();
 const result=await salaryBatch({auth,db,idToken,request:request.batchRequest,env,reviewMakerUid:request.makerUid});
 if(result.batchDigest!==request.expectedDigest)fail();
 return {format:'smss-private-salary-batch-review-preview-v1',batchDigest:result.batchDigest,revision:result.revision,matched:true,selectedStaffCount:result.selectedStaffCount,selectedRowCount:result.results.length,readOnly:true,reviewRecorded:false,approvalGranted:false,completePayrollVerified:false,policyEvidenceVerified:false,backupEvidenceVerified:false,statutoryRatesVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
}

// Explicit local emulator adapters; neither accepts a real Firebase client.
export async function calculateSalaryBatchEmulator(args){return salaryBatch({...args,emulatorOnly:true,reviewMakerUid:null,reviewDigest:null});}
export async function recordSalaryBatchReviewEmulator({auth,db,idToken,request}){
 if(!exact(request,['makerUid','expectedDigest','batchRequest'])||!id(request.makerUid)||typeof request.expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(request.expectedDigest))fail();
 return salaryBatch({auth,db,idToken,request:request.batchRequest,reviewMakerUid:request.makerUid,emulatorOnly:true,reviewDigest:request.expectedDigest});
}
