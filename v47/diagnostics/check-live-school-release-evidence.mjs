// Bounded read-only release evidence for the previously approved migration school.
// Never print UIDs, emails, names, selection values or credentials. No write SDK calls.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {readFileSync} from 'node:fs';
import {isActiveEnrolledStudent} from '../student-enrollment-status.mjs';
const schoolId='300160003',projectId='smss-exam-portal-v47';
const roles=['school_admin','teacher','viewer'];
function summarize(members,users,missing){
 const report={members:members.length,active:{school_admin:0,teacher:0,viewer:0},inactive:0,invalid:0,enabledAuthByRole:{school_admin:0,teacher:0,viewer:0},activeMissingAuth:0,activeDisabledAuth:0,authUnaccounted:0};
 const map=new Map(users.map(u=>[u.uid,u])),absent=new Set(missing.map(x=>x.uid));
 for(const {id,data:m} of members){
  if(m.uid!==id||m.schoolId!==schoolId||!roles.includes(m.role)||typeof m.active!=='boolean'){report.invalid++;continue}
  if(!m.active){report.inactive++;continue}
  report.active[m.role]++;
  if(map.has(id)){if(map.get(id).disabled)report.activeDisabledAuth++;else report.enabledAuthByRole[m.role]++}
  else if(absent.has(id))report.activeMissingAuth++;else report.authUnaccounted++;
 }
 return report;
}
function rosterReport(students,manifest,cls){
 const active=students.filter(s=>isActiveEnrolledStudent(s.data));
 if(students.some(s=>s.data.schoolId!==schoolId||s.data.class!==cls))throw Error('Student scope');
 const ids=active.map(s=>s.id).sort();
 const valid=manifest?.schoolId===schoolId&&manifest.classId===cls&&Number.isSafeInteger(manifest.version)&&manifest.version>=1&&Array.isArray(manifest.ids)&&manifest.ids.length===ids.length&&[...manifest.ids].sort().every((id,i)=>id===ids[i]);
 return {records:students.length,active:active.length,inactive:students.length-active.length,manifestPresent:!!manifest,exactManifest:!!valid,version:valid?manifest.version:null};
}
if(process.argv[2]==='--self-test'){
 const m=[{id:'a',data:{uid:'a',schoolId,role:'viewer',active:true}},{id:'b',data:{uid:'b',schoolId,role:'teacher',active:true}},{id:'c',data:{uid:'c',schoolId,role:'school_admin',active:true}}];
 const r=summarize(m,[{uid:'a',disabled:false},{uid:'b',disabled:true}],[{uid:'c'}]);
 assert.equal(r.enabledAuthByRole.viewer,1);assert.equal(r.activeMissingAuth,1);assert.equal(r.activeDisabledAuth,1);
 const students=[{id:'a',data:{schoolId,class:'9',active:true}}];
 assert.equal(rosterReport(students,{schoolId,classId:'9',version:1,ids:['a']},'9').exactManifest,true);
 assert.equal(rosterReport(students,{schoolId,classId:'9',version:1,ids:['b']},'9').exactManifest,false);
 console.log('PASS read-only member/Auth and compact roster summary guards');
}else{
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Execution scope');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore'),{getAuth}=req('firebase-admin/auth');
 const key=JSON.parse(readFileSync(process.env.GOOGLE_APPLICATION_CREDENTIALS,'utf8'));
 if(key.project_id!==projectId||key.type!=='service_account')throw Error('Dedicated V47 credential required');
 const app=initializeApp({projectId,credential:cert(key)},'v47-release-evidence');
 try{
  const db=getFirestore(app),school=db.collection('schools').doc(schoolId),registry=await school.get(),data=registry.data();
  if(!registry.exists||data?.id!==schoolId||data.active!==true)throw Error('School scope');
  const rows=snap=>snap.docs.map(d=>({id:d.id,data:d.data()}));
  const members=rows(await school.collection('members').limit(101).get());
  if(members.length>100||members.some(m=>!m.id||m.id.length>128))throw Error('Member read cap or identity');
  const result=members.length?await getAuth(app).getUsers(members.map(m=>({uid:m.id}))):{users:[],notFound:[]};
  console.log('MEMBER AUTH COVERAGE: '+JSON.stringify(summarize(members,result.users,result.notFound)));
  console.log('ROSTER MODE: '+(['legacy','ready','locked'].includes(data.rosterManifestMode)?data.rosterManifestMode:data.rosterManifestMode===undefined?'legacy':'other'));
  for(const cls of ['9','10']){
   const students=rows(await school.collection('students').where('class','==',cls).limit(301).get());
   if(students.length>300)throw Error('Class audit read cap');
   const manifest=await school.collection('class_roster_manifests').doc(cls).get();
   console.log('COMPACT ROSTER CLASS '+cls+': '+JSON.stringify(rosterReport(students,manifest.data(),cls)));
  }
  console.log('AUDIT COMPLETE: target school only; no writes; quota, source account restoration and real sign-in not certified');
 }catch(e){console.error('Read-only release evidence blocked: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
 finally{await deleteApp(app)}
}
