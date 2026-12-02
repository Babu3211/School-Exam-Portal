import assert from 'node:assert/strict';
import {planSalaryProfileTransition} from './nepal-payroll-profile-plan.mjs';
import {validateSalaryProfileBackup} from './finance-salary-profile-backup-preview.mjs';
const scope={schoolId:'000000073',fiscalYear:'2083/84'},school={id:scope.schoolId,active:true},year={...scope,status:'open',mode:'sandbox'},staff={id:'teacher1',schoolId:scope.schoolId,active:true,name:'Synthetic Teacher'};
let config={...scope,mode:'auxiliary-sandbox-v1',module:'payroll',payrollPolicy:'nepal-2083-v1',staff:[staff],profiles:[],revision:0},old;
const profile={...scope,id:'profile1',version:1,staffId:'teacher1',appointment:'permanent',appointmentReference:'Synthetic appointment',payDecisionReference:'Synthetic decision',fromMonth:'2083-04',toMonth:'2084-03',payBasis:'fixed',fixedPaisa:3000000,earnedGrades:0,incentiveEligible:false,rules:[]};
const root='schools/'+scope.schoolId+'/accounting_years/2083-84/auxiliary/payroll',recordPath=root+'/profile_reviews/profile1',auditPath=n=>root+'/profile_audit/profile1-r'+n,documents=new Map();
let checks=0;
const eq=(a,b)=>{assert.equal(a,b);checks++},deny=f=>{assert.throws(f);checks++};
function step(action,uid,role,patch={}){
 const expectedRevision=old?.revision??0,now=new Date(Date.UTC(2026,11,2,12,0,expectedRevision)).toISOString();
 const plan=planSalaryProfileTransition({actorUid:uid,request:{...scope,recordId:'profile1',action,expectedRevision,...patch},school,grant:{schoolId:scope.schoolId,uid,role,active:true},year,config,old,now});
 config={...config,...plan.configPatch};old=plan.record;
 documents.set(recordPath,old);documents.set(root+'/profile_audit/'+plan.auditId,plan.audit);
 const report=validateSalaryProfileBackup({...scope,config,documents});
 eq(report.auditCount,expectedRevision+1);eq(report.recordCount,1);eq(report.approvedCount,action==='approve'?1:0);eq(report.executionAllowed,false);
 return plan;
}
step('create','maker','accountant',{profile});
step('submit','maker','accountant');
step('return','checker','approver',{reason:'Correct fixed salary'});
step('edit','maker','accountant',{profile:{...profile,fixedPaisa:3200000}});
step('submit','maker','accountant');
step('approve','checker','approver');
eq(config.profiles[0].fixedPaisa,3200000);eq(documents.get(auditPath(1)).after.profile.fixedPaisa,3000000);eq(config.profiles[0].approval.approvedBy,'checker');
const corrupt=(path,fn)=>{const copy=new Map(documents);copy.set(path,fn(structuredClone(copy.get(path))));return copy;};
const verify=(d=documents,c=config)=>validateSalaryProfileBackup({...scope,config:c,documents:d});
const missing=new Map(documents);missing.delete(auditPath(3));deny(()=>verify(missing));
deny(()=>verify(corrupt(auditPath(6),a=>({...a,actorUid:'maker'}))));
deny(()=>verify(corrupt(auditPath(4),a=>({...a,before:{...a.before,revision:1}}))));
deny(()=>verify(corrupt(auditPath(6),a=>({...a,at:'2026-12-01T12:00:00.000Z'}))));
deny(()=>verify(corrupt(recordPath,r=>({...r,profile:{...r.profile,fixedPaisa:1}}))));
deny(()=>verify(documents,{...config,profiles:[{...config.profiles[0],fixedPaisa:1}]}));
deny(()=>verify(documents,{...config,profiles:[{...config.profiles[0],approval:{...config.profiles[0].approval,approvedBy:'maker'}}]}));
deny(()=>verify(documents,{...config,revision:5}));
const orphan=new Map(documents);orphan.set(auditPath(7),documents.get(auditPath(6)));deny(()=>verify(orphan));
// Even a consistently rewritten audit chain must obey the same payload
// schema as a new Save; matching history is not sufficient by itself.
function rewrittenHistory(patch){
 const c=structuredClone(config),d=structuredClone(documents);
 for(const p of c.profiles)Object.assign(p,patch);
 for(const [path,x] of d){
  if(path===recordPath)Object.assign(x.profile,patch);
  else {if(x.before)Object.assign(x.before.profile,patch);Object.assign(x.after.profile,patch);}
 }
 return {config:c,documents:d};
}
for(const patch of [{unrecognizedSalaryField:123},{scaleId:'secondary-3'},{scaleEligibilityReference:'Unexpected scale'}]){
 const bad=rewrittenHistory(patch);
 deny(()=>validateSalaryProfileBackup({...scope,...bad}));
}
console.log('PASS '+checks+' salary profile correction history, backup reconciliation and tampering denial assertions');
