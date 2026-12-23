// Exact single-school opt-in. Never write marks, roles, rules, billing or other schools.
import {createRequire} from 'node:module';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {safeGoogleReadFailure} from './google-read-failure.mjs';
const project='smss-exam-portal-v47',sid='300160003';
const path='projects/'+project+'/databases/(default)/documents/schools/'+sid;
const ruleBlob='2f9d3542c1a7e00042ccc2a90095be07d78aadea';
const hash=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
// Fixed diagnostic labels only; never log API error text, document names or credentials.
const apiPhases=['Rules release','Rules source','Firestore school read','Rules recheck','Firestore setting write','Firestore readback'];
export function schoolSaveApiFailure(callNumber,http,body){
 const phase=apiPhases[callNumber-1]??'Unknown phase';
 const safe=safeGoogleReadFailure(http,body);
 return phase+' HTTP '+(safe.http??'unknown')+' '+safe.category+(safe.status?' '+safe.status:'')+'; stop without retry';
}
export function activationPlan(doc){
 if(doc?.name!==path||typeof doc.updateTime!=='string'||!Number.isFinite(Date.parse(doc.updateTime)))throw Error('Invalid registry snapshot');
 const f=doc.fields??{};
 if(f.id?.stringValue!==sid||f.active?.booleanValue!==true||f.rosterManifestMode?.stringValue!=='ready')throw Error('Active exact school with ready roster required');
 if(Object.hasOwn(f,'academicWriteFrozen')&&f.academicWriteFrozen?.booleanValue!==false)throw Error('School academic freeze or invalid setting');
 const reviewedPresent=Object.hasOwn(f,'sparkReviewedClassSavesEnabled'),reviewed=f.sparkReviewedClassSavesEnabled?.booleanValue;
 const assignedPresent=Object.hasOwn(f,'sparkAssignedTeacherInternalSaveEnabled'),assigned=f.sparkAssignedTeacherInternalSaveEnabled?.booleanValue;
 if(reviewedPresent&&typeof reviewed!=='boolean'||assignedPresent&&typeof assigned!=='boolean')throw Error('Invalid existing opt-in');
 const alreadyEnabled=reviewed===true&&assigned===true;
 return {alreadyEnabled,prior:{sparkReviewedClassSavesEnabled:reviewedPresent?reviewed:null,sparkAssignedTeacherInternalSaveEnabled:assignedPresent?assigned:null},updateTime:doc.updateTime,patch:{fields:{sparkReviewedClassSavesEnabled:{booleanValue:true},sparkAssignedTeacherInternalSaveEnabled:{booleanValue:true}}}};
}
export async function activateSchool({call,apply=false,receipt=()=>{}}){
 const rules=await call('rules','projects/'+project+'/releases/cloud.firestore');
 if(!/^projects\/smss-exam-portal-v47\/rulesets\/[A-Za-z0-9_-]+$/.test(rules.rulesetName??''))throw Error('Invalid active Rules reference');
 const source=await call('rules',rules.rulesetName);
 if(source.source?.files?.length!==1||hash(source.source.files[0].content)!==ruleBlob)throw Error('Deployed Rules fingerprint mismatch');
 const doc=await call('db',path),plan=activationPlan(doc);
 const report={schoolId:sid,rulesBlob:ruleBlob,prior:plan.prior,rosterReady:true,freezeClear:true,changed:false};
 if(!apply||plan.alreadyEnabled)return {...report,enabled:plan.alreadyEnabled};
 // Check that the live Rules pointer has not changed; CAS prevents concurrent school changes.
 const fresh=await call('rules','projects/'+project+'/releases/cloud.firestore');
 if(fresh.rulesetName!==rules.rulesetName)throw Error('Rules changed before activation');
 receipt({...report,priorUpdateTime:plan.updateTime,state:'before write'});
 const q=new URLSearchParams([['updateMask.fieldPaths','sparkReviewedClassSavesEnabled'],['updateMask.fieldPaths','sparkAssignedTeacherInternalSaveEnabled'],['currentDocument.updateTime',plan.updateTime]]);
 const written=await call('db',path+'?'+q,'PATCH',plan.patch);
 const verified=activationPlan(written);
 if(!verified.alreadyEnabled)throw Error('Write confirmation failed; do not retry');
 const after=activationPlan(await call('db',path));
 if(!after.alreadyEnabled)throw Error('Readback failed; do not retry');
 const result={...report,changed:true,enabled:true,newUpdateTime:after.updateTime};
 receipt({...result,state:'verified'});
 return result;
}
if(process.argv[2]==='inspect'||process.argv[2]==='activate'){
 const apply=process.argv[2]==='activate';
 const ref=process.env.GITHUB_REF;
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||!['refs/heads/main','refs/heads/smss-v47-multischool-work'].includes(ref)||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-school-internal-save-opt-in.yml@'+ref||process.env.GITHUB_EVENT_NAME!=='workflow_dispatch'||process.env.GITHUB_RUN_ATTEMPT!=='1'||process.env.FIRESTORE_EMULATOR_HOST)throw Error('Exact manual workflow required');
 if(apply&&(process.env.V47_APPROVAL!=='ENABLE INTERNAL SAVE 300160003 '+process.env.GITHUB_SHA||process.env.V47_EVIDENCE!=='SPARK BACKUP QUOTA ROSTER AND ROLE VERIFIED'))throw Error('Exact approval and verified evidence required');
 if(hash(readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'))!==ruleBlob)throw Error('Reviewed Rules source changed');
 const key=JSON.parse(process.env.V47_TARGET_AUDIT_CREDENTIAL??'null');delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 if(key?.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
 const {cert}=createRequire(new URL('../../v47-runtime/package.json',import.meta.url))('firebase-admin/app');
 const token=(await cert(key).getAccessToken()).access_token;
 let calls=0;
 const call=async(service,p,method='GET',body)=>{
  if(++calls>6||!['GET','PATCH'].includes(method)||method==='PATCH'&&(!apply||service!=='db'||!p.startsWith(path+'?')))throw Error('Request scope');
  const url=(service==='rules'?'https://firebaserules.googleapis.com/v1/':'https://firestore.googleapis.com/v1/')+p;
  const r=await fetch(url,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(20000),...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok){let detail=null;try{detail=await r.json()}catch{}throw Error(schoolSaveApiFailure(calls,r.status,detail));}
  return r.json();
 };
 try{const result=await activateSchool({call,apply,receipt:meta=>writeFileSync(resolve(process.env.RUNNER_TEMP,'v47-save-opt-in-receipt.json'),JSON.stringify(meta,null,2),{mode:0o600})});console.log('V47 SCHOOL INTERNAL SAVE: '+JSON.stringify(result));}
 catch(e){console.error('School Save activation stopped: '+String(e.message).replace(/[^A-Za-z0-9_ ;:-]/g,'').slice(0,150));process.exitCode=1;}
}
