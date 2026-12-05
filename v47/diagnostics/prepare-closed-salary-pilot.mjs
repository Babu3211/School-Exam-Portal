// Manual owner-approved pre-activation ONLY. Does not deploy Rules or assign users.
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {project,schoolId,fieldName,controlPath,control,priorRules,targetRules,targetIndexes,assertContext,assertEmptyPilot,controlAction,fieldAction} from './prepare-salary-pilot-guards.mjs';
assertContext(process.env);
const gitBlob=x=>{const b=Buffer.from(x);return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex');};
if(gitBlob(readFileSync(new URL('../firestore.rules',import.meta.url)))!==targetRules||gitBlob(readFileSync(new URL('../firestore.indexes.json',import.meta.url)))!==targetIndexes)throw Error('Candidate fingerprint differs');
const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
if(key.type!=='service_account'||key.project_id!==project)throw Error('Wrong Firebase project');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const credential=cert(key),app=initializeApp({projectId:project,credential},'closed-salary-pilot'),db=getFirestore(app);
const ruleApi='https://firebaserules.googleapis.com/v1/',firestoreApi='https://firestore.googleapis.com/v1/';
async function request(base,path,method='GET',body){
 const {access_token}=await credential.getAccessToken();
 const r=await fetch(base+path,{method,headers:{Authorization:'Bearer '+access_token,'Content-Type':'application/json'},redirect:'error',signal:AbortSignal.timeout(30000),...(body?{body:JSON.stringify(body)}:{})});
 if(!r.ok)throw Error(method+' request failed HTTP '+r.status+'; inspect actual state before any retry');
 return r.json();
}
async function assertPriorRules(){
 const release=await request(ruleApi,'projects/'+project+'/releases/cloud.firestore');
 if(!new RegExp('^projects/'+project+'/rulesets/[A-Za-z0-9_-]+$').test(release.rulesetName??''))throw Error('Unexpected release');
 const rules=await request(ruleApi,release.rulesetName),files=rules.source?.files;
 if(files?.length!==1||typeof files[0].content!=='string'||gitBlob(files[0].content)!==priorRules)throw Error('Academic rules changed; stop');
}
const root=db.doc('schools/'+schoolId),controlRef=db.doc(controlPath);
const groups=['accounting_salary_full_profile_control','accounting_salary_full_profile_inbox','accounting_members','accounting_salary_draft_access'];
async function inspect(reader){
 const [school,controls,drafts,grants,assignments]=await Promise.all([reader(root),...groups.map(g=>reader(db.collectionGroup(g).limit(2)))]);
 assertEmptyPilot({school:school.data(),controls:controls.docs.map(d=>({path:d.ref.path,data:d.data()})),drafts:drafts.docs,grants:grants.docs,assignments:assignments.docs});
}
try{
 await assertPriorRules();await inspect(q=>q.get());
 const current=await request(firestoreApi,fieldName);
 if(fieldAction(current)==='exempt-inherited-only'){
  // Only indexConfig; no TTL or other index changes. No automatic retry.
  const op=await request(firestoreApi,fieldName+'?updateMask=indexConfig','PATCH',{name:fieldName,indexConfig:{indexes:[]}});
  if(typeof op.name!=='string'||!op.name.startsWith('projects/'+project+'/databases/(default)/operations/'))throw Error('Index operation returned unexpected identity; verify manually');
  let state=op;
  for(let i=0;!state.done&&i<18;i++){await delay(5000);state=await request(firestoreApi,op.name);}
  if(state.done!==true||state.error)throw Error('Index completion not confirmed; do not continue');
 }
 if(fieldAction(await request(firestoreApi,fieldName))!=='already-exempt')throw Error('Index exemption not verified');
 console.log('Single-field salary profileJson exemption confirmed; no other field touched');
 await assertPriorRules();
 // Create the single CLOSED control only if empty pilot metadata still matches.
 await db.runTransaction(async tx=>{
  await inspect(q=>tx.get(q));
  const doc=await tx.get(controlRef);
  if(controlAction(doc.data())==='create-closed')tx.create(controlRef,control);
 });
 if(controlAction((await controlRef.get()).data())!=='already-closed')throw Error('Closed pilot control not verified');
 console.log('CLOSED school 300160003 control verified. No role assignments, salary data, Rules, Hosting or billing change.');
}finally{await deleteApp(app);}
