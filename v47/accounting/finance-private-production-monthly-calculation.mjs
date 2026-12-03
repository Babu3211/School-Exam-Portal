// Private, read-only monthly salary calculation candidate. No route or write authority.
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
export async function calculatePrivateProductionMonthlySalary({auth,db,idToken,request,env}){
 const p=checkRequest(request),actor=await verifyPrivateFinanceActor({auth,db,idToken,env});
 const {schoolId,fiscalYear,input,expectedRevision}=request,scope={schoolId,fiscalYear};
 return db.runTransaction(async tx=>{
  const read=paths=>tx.getAll(...paths.map(x=>db.doc(x)));
  const [s,g,y,c]=await read([p.school,p.grants+'/'+actor.uid,p.year,p.config]);
  const config=c.data(),year=y.data(),school=s.data(),grant=g.data();
  const selection=selectProductionMonthlyRoster({request:{...scope,month:input.month,expectedRevision,after:null,pageSize:25},actorUid:actor.uid,school,grant,year,config});
  const idx=monthIndex(input.month),profile=config.profiles.find(x=>x.id===input.profileId&&x.staffId===input.staffId&&x.version===input.profileVersion&&monthIndex(x.fromMonth)<=idx&&monthIndex(x.toMonth)>=idx);
  if(!profile||!selection.staff.get(input.staffId)?.active)fail();
  const [d,e,r,t]=await read([p.drafts+'/'+profile.id,p.reviews+'/'+profile.id,p.receipts+'/'+profile.id,p.school+'/staff/'+input.staffId]);
  verifyProductionMonthlyProfile({profile,draft:d.data(),decision:e.data(),receipt:r.data(),revision:config.revision});
  if(r.data().at>new Date().toISOString())fail();
  const staff=t.data();
  if(!staff||staff.schoolId!==schoolId||staff.active===false||!['कार्यरत','active','working'].includes(typeof staff.status==='string'?staff.status.trim().toLowerCase():'')||resolveStaffAppointment(staff.appointmentType)!==profile.appointment)fail();
  const row=v46StaffExcelRow(staff);if(typeof row[0]!=='string'||!row[0].trim()||typeof row[2]!=='string'||!row[2].trim())fail();
  const current={id:input.staffId,schoolId,active:true,name:row[2].trim(),appointment:profile.appointment};
  const {active,approval,...payload}=profile;
  validateSalaryProfilePayload(scope,current,payload);
  const resolved=resolvePayroll2083({schoolId,fiscalYear,config:{...config,staff:[current]},input:{...scope,...input},requireFunding:false});
  return {format:'smss-private-production-monthly-salary-preview-v1',revision:config.revision,month:input.month,profileId:resolved.profileId,profileVersion:resolved.profileVersion,row:resolved.row,readOnly:true,previewOnly:true,policyEvidenceVerified:false,backupEvidenceVerified:false,statutoryRatesVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}
