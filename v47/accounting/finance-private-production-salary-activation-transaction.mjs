// Atomic activation rehearsal of the proposed production-format configuration.
// The only writing entry accepts the explicit local demo project, never live Firebase.
import {planPrivateProductionSalaryConfiguration} from './finance-private-production-salary-configuration.mjs';
import {productionPayrollPaths,selectProductionMonthlyRoster,verifyProductionMonthlyProfile} from './finance-private-production-monthly-roster.mjs';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {verifyPrivateFinanceActor} from './finance-private-write-boundary.mjs';
const fail=()=>{throw Error('Private payroll configuration transaction refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
async function inspect({tx,db,actor,request}){
 if(!id(request?.draftId))fail();
 const p=productionPayrollPaths(request.schoolId,request.fiscalYear);
 const receiptPath=p.receipts+'/'+request.draftId;
 const read=paths=>tx.getAll(...paths.map(x=>db.doc(x)));
 const [s,g,c,d,e,y,cfg,r]=await read([p.school,p.grants+'/'+actor.uid,p.school+'/accounting_salary_draft_control/2083-84',p.drafts+'/'+request.draftId,p.reviews+'/'+request.draftId,p.year,p.config,receiptPath]);
 const draft=d.data();if(!id(draft?.createdBy)||!id(draft?.staffId))fail();
 const [m,t]=await read([p.grants+'/'+draft.createdBy,p.school+'/staff/'+draft.staffId]);
 const config=cfg.data(),year=y.data(),school=s.data(),makerGrant=m.data();
 const plan=planPrivateProductionSalaryConfiguration({request,actorUid:actor.uid,school,approverGrant:g.data(),makerGrant,control:c.data(),staff:t.data(),draft,decision:e.data(),year,config,existingReceipt:r.data(),now:new Date().toISOString()});
 const next={...config,...plan.configPatch};
 // Apply the same structural and size checks as the reader before any update.
 const selection=selectProductionMonthlyRoster({request:{schoolId:request.schoolId,fiscalYear:request.fiscalYear,month:draft.profile.fromMonth,expectedRevision:next.revision,after:null,pageSize:25},actorUid:draft.createdBy,school,grant:makerGrant,year,config:next});
 const profile=next.profiles.find(x=>x.id===request.draftId);
 if(!profile||!selection.staff.get(profile.staffId)?.active)fail();
 verifyProductionMonthlyProfile({profile,draft,decision:e.data(),receipt:plan.receipt,revision:next.revision});
 return {p,receiptPath,plan};
}
export async function previewPrivateProductionSalaryActivation({auth,db,idToken,request,env}){
 const actor=await verifyPrivateFinanceActor({auth,db,idToken,env});
 return db.runTransaction(async tx=>{
  const {plan}=await inspect({tx,db,actor,request});
  return {format:'smss-private-production-salary-activation-preflight-v1',candidateValidated:true,nextRevision:plan.configPatch.revision,readOnly:true,policyEvidenceVerified:false,backupEvidenceVerified:false,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}
export async function rehearseProductionSalaryActivation({auth,db,idToken,request}){
 const actor=await verifyFinanceEmulatorToken({auth,db,idToken});
 return db.runTransaction(async tx=>{
  const {p,receiptPath,plan}=await inspect({tx,db,actor,request});
  tx.update(db.doc(p.config),plan.configPatch);
  tx.create(db.doc(receiptPath),plan.receipt);
  return {format:'smss-production-format-payroll-activation-rehearsal-v1',revision:plan.configPatch.revision,emulatorOnly:true,executionAllowed:false,postingAuthorized:false,paymentAuthorized:false};
 },{maxAttempts:5});
}
