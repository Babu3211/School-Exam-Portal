// Strict target-only, bounded count evidence. No marks, names of pupils,
// personal records, raw IDs, or writes. Not complete deletion authorization.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const projectId='smss-exam-portal-v47',schoolId='300160003',classId='3';
const normalize=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase():'';
export function identifyScience(rows){
 const targets=rows.filter(r=>r.data.class===classId&&r.data.schoolId===schoolId&&normalize(r.data.name)==='science');
 if(targets.length!==1||targets[0].data.active!==true||!/^[A-Za-z0-9_-]{1,128}$/.test(targets[0].id))throw Error('Exact active Class 3 Science identity not verified');
 return targets[0].id;
}
export async function countDependencies({school,db,subjectId}){
 const results=[];let requests=0;
 const query=async(label,q)=>{
  if(++requests>40)throw Error('Query cap');
  try{const snap=await q.count().get(),count=snap.data().count;if(!Number.isSafeInteger(count)||count<0)throw Error('count');results.push({scope:label,count})}
  catch(e){results.push({scope:label,status:'UNAVAILABLE',code:String(e?.code??'guard').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,50)})}
 };
 // Exact ID first, independent of class (also detects inconsistent classes).
 for(const name of ['mark_settings','marks','component_marks','teacher_assignments','subject_assignments','cdc_observations','cdc_serofero_indicators','primary_local_curricula','class_mark_drafts','official_read_views','official_marks_pointers','official_marks_publications','official_marks_audit','marks_staging']){
  await query(name+':subjectId',school.collection(name).where('subjectId','==',subjectId));
 }
 // Legacy name-only records may not share the ID. Counts can overlap;
 // keep each scope separate and do not sum them as unique dependencies.
 for(const name of ['marks','component_marks','cdc_observations','mark_settings']){
  for(const field of ['class','classId'])for(const subject of ['Science','Environment Science']){
   await query(name+':'+field+':'+subject,school.collection(name).where(field,'==',classId).where('subject','==',subject));
  }
 }
 // Collection groups are scoped by BOTH school and subject ID.
 for(const name of ['class_drafts','themes','students','revisions','batches']){
  const field=name==='revisions'?'draft.subjectId':'subjectId';
  await query('nested:'+name,db.collectionGroup(name).where('schoolId','==',schoolId).where(field,'==',subjectId));
 }
 return {results,requests,inventoryComplete:false,writeAuthorized:false};
}
if(process.argv[2]==='--self-test'){
 const row=(id,name,cls='3',active=true)=>({id,data:{schoolId,class:cls,name,active}});
 const rows=[row('sci','Science'),row('cs','Computer Science'),row('other','Science','4')];
 assert.equal(identifyScience(rows),'sci');
 for(const invalid of [[...rows,row('duplicate','Science')],[row('cs','Computer Science')],[row('sci','Science','3',false)]])assert.throws(()=>identifyScience(invalid));
 const scopes=[];const q={where(...args){scopes.push(args);return this},count(){return {get:async()=>({data:()=>({count:0})})}}};
 const evidence=await countDependencies({school:{collection:()=>q},db:{collectionGroup:()=>q},subjectId:'sci'});
 assert.equal(evidence.requests,35);assert.equal(evidence.writeAuthorized,false);assert.equal(evidence.inventoryComplete,false);
 assert.ok(scopes.some(a=>a[0]==='schoolId'&&a[2]===schoolId));
 console.log('PASS exact Class 3 Science identity, bounded counts, no write authorization');
}else{
 const ref='refs/heads/smss-v47-multischool-work',repo='Babu3211/School-Exam-Portal';
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!==repo||process.env.GITHUB_REF!==ref||process.env.GITHUB_WORKFLOW_REF!==repo+'/.github/workflows/v47-class3-science-dependency-audit.yml@'+ref||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact read-only workflow scope required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
 const app=initializeApp({projectId,credential:cert(key)},'class3-science-read-only');
 try{
  const db=getFirestore(app),school=db.doc('schools/'+schoolId),snap=await school.get();
  if(!snap.exists||snap.data()?.id!==schoolId||snap.data()?.active!==true)throw Error('School scope');
  const catalog=await school.collection('subjects').where('class','==',classId).select('schoolId','class','name','active').limit(51).get();
  if(catalog.size>50||catalog.docs.some(d=>d.data().schoolId!==schoolId||d.data().class!==classId))throw Error('Class catalogue cap or scope');
  const subjectId=identifyScience(catalog.docs.map(d=>({id:d.id,data:d.data()})));
  const report=await countDependencies({school,db,subjectId});
  console.log('CLASS 3 SCIENCE DEPENDENCY COUNTS: '+JSON.stringify({schoolId,classId,target:'Science',...report}));
  console.log('Read-only partial counts; unknown schemas, nested parents, stable ID and name references, complete inventory and concurrent writers still require review. Zero counts are not permission to delete.');
 }catch(e){console.error('Class 3 dependency audit blocked: '+String(e?.code??'guard').replace(/[^a-zA-Z0-9_-]/g,'').slice(0,50));process.exitCode=1}
 finally{await deleteApp(app)}
}
