// Temporary academic maintenance Rules pointer operations, exact V47 only.
// Baseline stays canonical. No document writes, freeze, Delete, indexes,
// IAM, billing, Auth or Hosting changes. Never auto-restore while frozen.
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
export const project='smss-exam-portal-v47',root='projects/'+project;
export const release=root+'/releases/cloud.firestore';
export const prior=root+'/rulesets/db1e01ee-c65a-4a91-9157-5e98e10e98c2';
export const baselineBlob='f0b324aedbdd72a1217d55dad3ff1802ed0e1d32';
export const candidateBlob='8e0fc03ba967ac5e9c5adf8bddde78b3dc860d09';
// Academic freeze candidate was reviewed against an archived, superseded baseline.
export const promotedBlob='7233b17c6848e1623597db554a811f472835df99';
export const promotedPointer=root+'/rulesets/f695f077-62e7-4daa-8905-c450e03c3dc6';
export function academicFreezeCanonicalMode(op,canonicalHash){
 if(canonicalHash===baselineBlob)return 'historical';
 if(canonicalHash===promotedBlob&&op==='inspect')return 'retired-read-only';
 throw Error('Historical academic freeze candidate retired for new canonical Rules; separately review a new candidate');
}
export async function inspectRetiredAcademicFreeze({call,allSchoolsOpen}){
 const hash=async name=>{
  const files=(await call('GET',name)).source?.files;
  if(!Array.isArray(files)||files.length!==1||typeof files[0].content!=='string')throw Error('Invalid rules source');
  return blob(files[0].content);
 };
 if(await hash(prior)!==baselineBlob)throw Error('Historical rollback source mismatch');
 const active=(await call('GET',release)).rulesetName;
 if(active!==promotedPointer||await hash(active)!==promotedBlob)throw Error('Unexpected promoted canonical pointer/source');
 const registry=await allSchoolsOpen();
 if((await call('GET',release)).rulesetName!==active)throw Error('Concurrent Rules change');
 return {operation:'inspect',candidateRetired:true,active,activeBlob:promotedBlob,historicalCandidateBlob:candidateBlob,rollbackVerified:true,registry,changed:false};
}
const indexesBlob='1215325722c720586d685b6f1b3197e2d7159a4d';
export const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
const valid=n=>typeof n==='string'&&n.startsWith(root+'/rulesets/')&&/^[A-Za-z0-9_-]+$/.test(n.slice((root+'/rulesets/').length));
export function reviewedSources(){
 const baseline=readFileSync(new URL('./reviewed-save-prior-firestore.rules',import.meta.url),'utf8'),candidate=readFileSync(new URL('./academic-delete-firestore.rules',import.meta.url),'utf8');
 if(blob(baseline)!==baselineBlob||blob(candidate)!==candidateBlob||blob(readFileSync(new URL('./reviewed-rules-firestore.indexes.json',import.meta.url),'utf8'))!==indexesBlob)throw Error('Exact reviewed source or indexes changed');
 return candidate;
}
export function authorize(env,op){
 const sha=env.GITHUB_SHA??'',ref='refs/heads/smss-v47-multischool-work',repo='Babu3211/School-Exam-Portal';
 if(env.GITHUB_ACTIONS!=='true'||env.GITHUB_REPOSITORY!==repo||env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-reviewed-academic-freeze-rules.yml@'+ref||env.GITHUB_REF!==ref||env.FIRESTORE_EMULATOR_HOST||env.FIREBASE_AUTH_EMULATOR_HOST||!/^[a-f0-9]{40}$/.test(sha))throw Error('Exact V47 workflow context required');
 if(op==='inspect'){
  if(!['push','workflow_dispatch'].includes(env.GITHUB_EVENT_NAME))throw Error('Inspect context required');
  return;
 }
 if(!['activate','restore'].includes(op)||env.GITHUB_EVENT_NAME!=='workflow_dispatch'||env.GITHUB_RUN_ATTEMPT!=='1'||env.V47_REVIEWED_COMMIT!==sha)throw Error('Exact manual operation required');
 if(op==='activate'){
  if(env.V47_RULES_APPROVAL!=='ACTIVATE REVIEWED V47 ACADEMIC FREEZE RULES '+sha||env.V47_OWNER_EVIDENCE!=='BACKUP QUOTA AND ROLLBACK VERIFIED')throw Error('Separate exact owner activation approval and evidence required');
 }else if(!valid(env.V47_EXPECTED_ACTIVE_RULESET)||env.V47_EXPECTED_ACTIVE_RULESET===prior||env.V47_RULES_APPROVAL!=='RESTORE V47 ACADEMIC FREEZE PRIOR RULES '+sha+' '+env.V47_EXPECTED_ACTIVE_RULESET)throw Error('Separate exact owner rollback approval required');
}
export async function operate({call,allSchoolsOpen,op,candidate,expectedActive=null,oldHash=baselineBlob,newHash=candidateBlob}){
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
  if(before!==prior||beforeHash!==oldHash)throw Error('Unexpected active baseline');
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
 const mode=academicFreezeCanonicalMode(op,blob(readFileSync(new URL('../firestore.rules',import.meta.url),'utf8')));
 const candidate=reviewedSources();
 const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==project)throw Error('Dedicated V47 credential required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const credential=cert(key),app=initializeApp({projectId:project,credential},'academic-freeze-rules');
 try{
  const db=getFirestore(app);
  const allSchoolsOpen=async()=>{
   const rows=await db.collection('schools').select('academicWriteFrozen').limit(101).get();
   if(rows.size>100)throw Error('Registry verification cap');
   if(rows.docs.some(s=>{const d=s.data();return Object.hasOwn(d,'academicWriteFrozen')&&d.academicWriteFrozen!==false}))throw Error('A school is frozen or malformed; stop Rules pointer operation');
   return {schoolsChecked:rows.size,allOpen:true};
  };
  async function call(method,name,body){
   const {access_token}=await credential.getAccessToken();
   const response=await fetch('https://firebaserules.googleapis.com/v1/'+name,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(60000),...(body===undefined?{}:{body:JSON.stringify(body)})});
   if(!response.ok)throw Error(method+' Rules API HTTP '+response.status+'; inspect before retry');
   return response.json();
  }
  const result=mode==='retired-read-only'?await inspectRetiredAcademicFreeze({call,allSchoolsOpen}):await operate({call,allSchoolsOpen,op,candidate,expectedActive:process.env.V47_EXPECTED_ACTIVE_RULESET});
  console.log('V47 ACADEMIC FREEZE RULES: '+JSON.stringify(result));
  console.log('Rules-only operation; no school frozen, deletion, publication, indexes, IAM, billing or Hosting change. Historical candidate retired after canonical promotion; never restore it through this workflow.');
 }finally{await deleteApp(app)}
}
if(process.argv[1]&&pathToFileURL(process.argv[1]).href===import.meta.url)await main().catch(e=>{console.error(String(e.message).slice(0,160));process.exitCode=1});
