// DIAGNOSTIC ONLY (emulator). Never deploys, never touches canonical Rules.
// Localizes why an assigned Teacher's correction after an Admin ledger save is denied.
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {saveTeacherMarksToMainLedger} from '../../teacher-direct-main-ledger-save.mjs';
import {saveReviewedClass} from '../../spark-reviewed-class-save.mjs';
import {prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');

const canonical=readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8');
const getBefore="    allow get: if memberRole(sid,'school_admin') && enabled()\n      || (memberRole(sid,'teacher') && teacherDirectLookup())\n      || (resource != null && memberRole(sid,'viewer') && current(resource.data));";
if(canonical.split(getBefore).length!==2)throw Error('get anchor not found');
const variants={
 canonical,
 // Role dispatch: exactly one branch is evaluated per role.
 roleDispatch:canonical.replace(getBefore,()=>"    allow get: if activeMember(sid) && (get(memberPath(sid)).data.role=='school_admin' ? enabled()\n      : (get(memberPath(sid)).data.role=='teacher' ? teacherDirectLookup() : current(resource.data)));"),
};

const schoolId='300160003',classId='1',subjectId='nepali',examId='1st',id='1_nepali_1st';
const scope={schoolId,classId,subjectId,examId},components=[{key:'th',name:'Theory',fullMarks:40}],settings={...scope,id,active:true,components};
const msg=e=>String(e?.message||e).replace(/\s+/g,' ').slice(0,700);

async function probe(name,rules){
 const env=await initializeTestEnvironment({projectId:'demo-diag-'+name.toLowerCase(),firestore:{rules}});
 const p=(db,...parts)=>api.doc(db,'schools',schoolId,...parts);
 const teacherDb=env.authenticatedContext('teacherA').firestore(),adminDb=env.authenticatedContext('admin').firestore(),viewerDb=env.authenticatedContext('viewer').firestore(),otherDb=env.authenticatedContext('other').firestore();
 const actor={uid:'teacherA',schoolId,role:'teacher',active:true},auth={currentUser:{uid:'teacherA'}};
 const adminActor={uid:'admin',schoolId,role:'school_admin',active:true};
 const save=(rev,mark)=>saveTeacherMarksToMainLedger({db:teacherDb,api,auth,actor,...scope,loadedContext:{rosterVersion:1,components},drafts:[{studentId:'a',values:{th:mark}},{studentId:'b',isAbsent:true}],expectedSaveRevision:rev});
 const ledger=db=>p(db,'spark_reviewed_class_saves',id);
 const setAssignment=active=>env.withSecurityRulesDisabled(c=>api.setDoc(p(c.firestore(),'teacher_assignments',schoolId+':teacherA:'+classId+':'+subjectId),{schoolId,uid:'teacherA',classId,subjectId,active}));
 const run=async(label,fn)=>{try{const r=await fn();console.log(`[${name}] OK   ${label}`,r===undefined?'':JSON.stringify(r).slice(0,200))}catch(e){console.log(`[${name}] FAIL ${label}: ${msg(e)}`)}};
 try{
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async c=>{
   const db=c.firestore(),set=(parts,data)=>api.setDoc(p(db,...parts),data);
   await set([],{id:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,academicWriteFrozen:false});
   for(const [uid,role] of [['teacherA','teacher'],['other','teacher'],['admin','school_admin'],['viewer','viewer']])await set(['members',uid],{uid,schoolId,role,active:true});
   await set(['subjects',subjectId],{schoolId,class:classId,name:'Nepali',active:true});
   await set(['class_roster_manifests',classId],{schoolId,classId,version:1,ids:['a','b']});
   await set(['mark_settings',id],settings);
   for(const sidd of ['a','b'])await set(['students',sidd],{schoolId,class:classId,active:true,name:sidd});
  });
  await setAssignment(true);
  await run('T1 teacher first save',()=>save(0,30).then(r=>r.saveRevision));
  await run('T2 teacher get (teacher-format doc, assignment active)',()=>api.getDocFromServer(ledger(teacherDb)).then(s=>s.data().saveRevision));
  await setAssignment(false);
  await run('T3 teacher get (teacher-format doc, assignment REVOKED)',()=>api.getDocFromServer(ledger(teacherDb)).then(()=>'allowed?!'));
  await run('T4 other teacher get (teacher-format doc)',()=>api.getDocFromServer(ledger(otherDb)).then(()=>'allowed?!'));
  await setAssignment(true);
  // Admin correction (Draft -> immutable review -> shared ledger)
  await run('A1 admin draft+review+ledger save',async()=>{
   const mk=rev=>prepareCompleteClassDraft({actor:adminActor,...scope,settings:{...settings,settingsId:id},expectedStudentIds:['a','b'],drafts:[{studentId:'a',values:{th:29}},{studentId:'b',isAbsent:true}],expectedRevision:rev}).data;
   await api.setDoc(p(adminDb,'class_mark_drafts',id),{...mk(0),updatedAt:api.serverTimestamp()});
   const d=(await api.getDocFromServer(p(adminDb,'class_mark_drafts',id))).data();
   await api.setDoc(p(adminDb,'class_mark_draft_reviews',id,'revisions','r1'),{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:d,components,reviewedBy:'admin',reviewedAt:api.serverTimestamp()});
   return (await saveReviewedClass({db:adminDb,api,auth:{currentUser:{uid:'admin'}},actor:adminActor,...scope,expectedDraftRevision:1,expectedSaveRevision:1})).saveRevision;
  });
  await run('A2 admin get (admin-format doc)',()=>api.getDocFromServer(ledger(adminDb)).then(s=>s.data().draft.format));
  await run('A3 viewer get (admin-format doc)',()=>api.getDocFromServer(ledger(viewerDb)).then(s=>s.data().draft.format));
  await run('T5 teacher get (admin-format doc, assignment active)',()=>api.getDocFromServer(ledger(teacherDb)).then(s=>s.data().draft.format));
  await run('T6 other teacher get (admin-format doc)',()=>api.getDocFromServer(ledger(otherDb)).then(()=>'allowed?!'));
  await run('T7 teacher correction after admin (assignment active)',()=>save(2,28).then(r=>r.saveRevision));
  await run('T8 teacher get after T7',()=>api.getDocFromServer(ledger(teacherDb)).then(s=>[s.data().saveRevision,s.data().draft.entries?.a?.values?.th]));
  await setAssignment(false);
  await run('T9 teacher get (assignment REVOKED)',()=>api.getDocFromServer(ledger(teacherDb)).then(()=>'allowed?!'));
 }finally{await env.cleanup()}
}
for(const [name,rules] of Object.entries(variants)){console.log('==== variant',name);await probe(name,rules)}
console.log('DIAG DONE');
