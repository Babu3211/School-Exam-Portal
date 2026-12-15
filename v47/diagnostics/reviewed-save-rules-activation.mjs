// Reviewed Save Rules pointer operations, exact V47 only. All schools remain disabled.
// Prior baseline is archived; canonical is the activated exact candidate. No document writes, freeze, Delete, indexes,
// IAM, billing, Auth or Hosting changes. Never auto-restore while frozen.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
import {integratedCandidateRules} from '../experiments/spark-reviewed-class-save/integrated-candidate-rules.mjs';
export const project='smss-exam-portal-v47',root='projects/'+project;
export const release=root+'/releases/cloud.firestore';
export const prior=root+'/rulesets/db1e01ee-c65a-4a91-9157-5e98e10e98c2';
export const baselineBlob='f1fa9676bb846a2c1ed458e0c10851b95681551f';
export const candidateBlob='3cdbc58abac19dfd8852a423c4607751c9dc376a';
const indexesBlob='1215325722c720586d685b6f1b3197e2d7159a4d';
export const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
const valid=n=>typeof n==='string'&&n.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(n.slice((root+'/rulesets/').length));
export function reviewedSources(){
 const baseline=readFileSync(new URL('./reviewed-save-common-settings-baseline.rules',import.meta.url),'utf8'),candidate=integratedCandidateRules();
 if(blob(baseline)!==baselineBlob||blob(candidate)!==candidateBlob||blob(readFileSync(new URL('../firestore.indexes.json',import.meta.url),'utf8'))!==indexesBlob)throw Error('Exact reviewed source or indexes changed');
 return candidate;
}
export function authorize(env,op){
 const sha=env.GITHUB_SHA??'',ref='refs/heads/smss-v47-multischool-work',repo='Babu3211/School-Exam-Portal';
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-reviewed-save-rules-activation.yml@'+ref||env.GITHUB_REF!==ref||env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST||!/^[a-f0-9]{40}$/.test(sha))throw Error('Exact V47 workflow context required');
 if(op==='inspect'){
  if(!['push','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME))throw Error('Inspect context required');
  return;
 }
 if(!['activate','restore'].includes(op)||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.V47_REVIEWED_COMMIT!==sha)throw Error('Exact manual operation required');
 if(op==='activate'){
  if(env.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 SAVE RULES '+sha||env.V47_OWNER_EVIDENCE!=='BACKUP QUOTA AND ROLLBACK VERIFIED')throw Error('Separate exact owner activation approval and evidence required');
 }else if(!valid(env.V47_EXPECTED_ACTIVE_RULESET)||env.V47_EXPECTED_ACTIVE_RULESET===prior||env.V47_RULES_APPROVAL!=='RESTORE V47 SAVE PRIOR RULES '+sha+' '+env.V47_EXPECTED_ACTIVE_RULESET)throw Error('Separate exact owner rollback approval required');
}
// Historical maintenance must not desynchronize the promoted canonical source.
export function assertCanonicalSaveOperation(op,canonicalHash){
 if(canonicalHash===candidateBlob){
  if(op!=='inspect')throw Error('Historical Save Rules mutation retired after canonical promotion; separately review a new rollback or activation');
 }else if(canonicalHash!==baselineBlob)throw Error('Unknown canonical Rules source');
}
export async function operate({call,allSchoolsOpen,op,candidate,expectedActive=null,oldHash=baselineBlob,newHash=candidateBlob,canonicalHash=null}){
 if(canonicalHash!==null)assertCanonicalSaveOperation(op,canonicalHash);
 if(!['inspect','activate','restore'].includes(op)||blob(candidate)!==newHash||oldHash===newHash)throw Error('Exact operation/source required');
 async function hash(name){
  if(!valid(name))throw Error('Invalid ruleset scope');
  const files=(await call('GET',name)).source?.files;
  if(!Array.isArray(files)||files.length!==1||typeof files[0].content!=='string')throw Error('Invalid rules source');
  return blob(files[0].content);
 }
 if(await hash(prior)!==oldHash)throw Error('Prior rollback source mismatch');
 const before=(await call('GET',release)).rulesetName;
 const beforeHash=await hash(before);
 if(op==='inspect'){
  const activated=root+'/rulesets/f695f077-62e7-4daa-8905-c450e03c3dc6';
  if(canonicalHash===candidateBlob?(before!==activated||beforeHash!==newHash):!((before===prior&&beforeHash===oldHash)||(before===activated&&beforeHash===newHash)))throw Error('Unexpected active Rules pointer/source');
  const registry=await allSchoolsOpen();
  return {operation:op,active:before,activeBlob:beforeHash,candidateBlob:newHash,rollbackVerified:true,registry,changed:false};
 }
 if(op==='activate'){
  if(before!==prior||beforeHash!==oldHash)throw Error('Exact prior baseline required; inspect before retry');
 }else if(before!==expectedActive||beforeHash!==newHash||!valid(expectedActive)||expectedActive===prior)throw Error('Unexpected live candidate; inspect before retry');
 await allSchoolsOpen();
 let target=prior,targetHash=oldHash;
 if(op==='activate'){
  const created=await call('POST',root+'/rulesets',{source:{files:[{name:'firestore.rules',content:candidate}]}});
  target=created.name;targetHash=newHash;
  if(!valid(target)||target===prior||await hash(target)!==targetHash)throw Error('Created source mismatch; release unchanged');
 }
 // Recheck school freeze states and pointer immediately before changing.
 // This is not CAS against unrelated external Rules operators.
 await allSchoolsOpen();
 if((await call('GET',release)).rulesetName!==before||await hash(before)!==beforeHash)throw Error('Concurrent Rules change; stop');
 const updated=await call('PATCH',release,{release:{name:release,rulesetName:target},updateMask:'rulesetName'});
 if(updated.rulesetName!==target)throw Error('Unconfirmed update; inspect before retry');
 if((await call('GET',release)).rulesetName!==target||await hash(target)!==targetHash)throw Error('Unconfirmed readback; inspect before retry');
 return {operation:op,active:target,activeBlob:targetHash,rollbackRuleset:prior,changed:true,schoolFreezeChanged:false};
}
async function main(){
 const op=process.env.V47_RULES_OPERATION??'inspect';
 authorize(process.env,op);
 const canonicalHash=blob(readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'));
 assertCanonicalSaveOperation(op,canonicalHash);
 const candidate=reviewedSources();
 const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const credential=cert(key),app=initializeApp({projectId:project,credential},'reviewed-save-rules');
 try{
  const db=getFirestore(app);
  const allSchoolsOpen=async()=>{
   const rows=await db.collection('schools').select('id','academicWriteFrozen','sparkReviewedClassSavesEnabled').limit(501).get();
   if(rows.size>500)throw Error('Registry verification cap');
   if(rows.docs.some(s=>{const d=s.data();return d.id!==s.id||(Object.hasOwn(d,'academicWriteFrozen')&&d.academicWriteFrozen!==false)||(Object.hasOwn(d,'sparkReviewedClassSavesEnabled')&&d.sparkReviewedClassSavesEnabled!==false)}))throw Error('A school is enabled, frozen or malformed; stop Rules pointer operation');
   return {schoolsChecked:rows.size,allOpen:true,allReviewedSaveDisabled:true};
  };
  async function call(method,name,body){
   const {access_token}=await credential.getAccessToken();
   const response=await fetch('https://firebaserules.googleapis.com/v1/'+name,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(!response.ok)throw Error(method+' Rules API HTTP '+response.status+'; inspect before retry');
   return response.json();
  }
  console.log('V47 SAVE RULES: '+JSON.stringify(await operate({call,allSchoolsOpen,op,candidate,canonicalHash,expectedActive:process.env.V47_EXPECTED_ACTIVE_RULESET})));
  console.log('Rules-only operation; no school frozen, deletion, publication, indexes, IAM, billing or Hosting change. Canonical source promotion does not authorize Production cutover; require exact live-source verification.');
 }finally{await deleteApp(app)}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main().catch(e=>{console.error(String(e.message).slice(0,160));process.exitCode=1});
