import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareTeacherClassDraft} from './teacher-class-draft.mjs';
import {loadSchoolAdminTeacherDraftReview} from './school-admin-teacher-draft-review.mjs';

const schoolId='12345678',teacherUid='teacherA',adminUid='adminA',classId='9',subjectId='computer',examId='final';
const draftId='9_computer_final',settingsId='9_computer',actor={uid:adminUid,role:'school_admin',active:true,schoolId};
const settings={id:settingsId,schoolId,classId,subjectId,active:true,
 components:[{key:'project',name:'Project',fullMarks:17},{key:'exam',name:'Examination',fullMarks:83}]};
const teacher={uid:teacherUid,role:'teacher',active:true,schoolId};
const studentIds=['s1','s2','s3'];
const marks=studentIds.map(studentId=>({studentId,values:{project:15,exam:80}}));
const planned=prepareTeacherClassDraft({
 actor:teacher,schoolId,classId,subjectId,examId,settings:{...settings,settingsId},
 expectedStudentIds:studentIds,drafts:marks
});
const draftPath='schools/'+schoolId+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/'+draftId;
const assignmentPath='schools/'+schoolId+'/teacher_assignments/'+schoolId+':'+teacherUid+':'+classId+':'+subjectId;
function fixture({noDraft=false,afterRead}={}){
 const data=new Map([
  ['schools/'+schoolId,{id:schoolId,active:true}],
  ['schools/'+schoolId+'/members/'+adminUid,{uid:adminUid,schoolId,role:'school_admin',active:true}],
  ['schools/'+schoolId+'/members/'+teacherUid,{uid:teacherUid,schoolId,role:'teacher',active:true}],
  [assignmentPath,{uid:teacherUid,schoolId,classId,subjectId,active:true}],
  ['schools/'+schoolId+'/subjects/'+subjectId,{schoolId,class:classId,active:true,name:'Computer'}],
  ['schools/'+schoolId+'/mark_settings/'+settingsId,structuredClone(settings)],
  ...studentIds.map(id=>['schools/'+schoolId+'/students/'+id,{schoolId,class:classId,name:id,active:true}])
 ]);
 if(!noDraft)data.set(draftPath,{...structuredClone(planned.data),updatedAt:{seconds:1}});
 let reads=0;
 const snap=ref=>({exists:()=>data.has(ref),data:()=>structuredClone(data.get(ref))});
 const api={
  doc:(_db,...parts)=>parts.join('/'),
  getDoc:async ref=>{reads++;if(afterRead)afterRead({ref,reads,data});return snap(ref)},
  collection:(_db,...parts)=>parts.join('/'),
  where:(key,op,val)=>({type:'where',key,op,val}),
  orderBy:key=>({type:'order',key}),
  limit:n=>({type:'limit',n}),
  startAfter:id=>({type:'after',id}),
  query:(...parts)=>parts,
  getDocs:async query=>{
   const cursor=query.find(x=>x?.type==='after')?.id;
   const limit=query.find(x=>x?.type==='limit')?.n??101;
   const docs=[...data].filter(([path,row])=>path.startsWith('schools/'+schoolId+'/students/')&&row.class===classId)
    .map(([path,row])=>({id:path.split('/').at(-1),data:()=>structuredClone(row)}))
    .sort((a,b)=>a.id.localeCompare(b.id));
   const start=cursor?docs.findIndex(doc=>doc.id===cursor)+1:0;
   return {docs:docs.slice(start,start+limit)};
  }
 };
 const auth={currentUser:{uid:adminUid}};
 const args={db:{},api,auth,actor,schoolId,teacherUid,classId,subjectId,examId};
 return {data,args,auth,get reads(){return reads}};
}
{
 const f=fixture(),result=await loadSchoolAdminTeacherDraftReview(f.args);
 assert.equal(result.found,true);
 assert.equal(result.rosterCount,3);
 assert.equal(result.entries.length,3);
 assert.equal(result.entries[0].totalObtained,95);
 assert.equal(result.revision,1);
 assert.deepEqual(result.components.map(c=>c.fullMarks),[17,83]);
 assert.equal(result.reviewOnly,true);
 assert.equal(result.publicationAllowed,false);
 assert.equal(result.officialMarksWritten,false);
 assert.equal(typeof f.args.api.setDoc,'undefined','Read-only dependency must expose no writes');
}
{
 const f=fixture({noDraft:true}),result=await loadSchoolAdminTeacherDraftReview(f.args);
 assert.equal(result.found,false);
 assert.equal(result.publicationAllowed,false);
}
{
 // A Draft appearing after the first missing read must not be reported absent.
 let reads=0;
 const f=fixture({noDraft:true,afterRead:({ref,data})=>{
  if(ref===draftPath&&++reads===2)
   data.set(draftPath,{...structuredClone(planned.data),updatedAt:{seconds:1}});
 }});
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/Draft or enrollment changed/);
}
{
 // An enrollment change during a missing-Draft lookup must also fail closed.
 const f=fixture({noDraft:true});
 let pages=0;
 const original=f.args.api.getDocs;
 f.args.api.getDocs=async query=>{
  const page=await original(query);
  if(++pages===2)f.data.get('schools/'+schoolId+'/students/s1').name='changed';
  return page;
 };
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/Draft or enrollment changed/);
}
{
 // Missing-Draft response must not be trusted if Examination Settings change.
 let settingsReads=0;
 const f=fixture({noDraft:true,afterRead:({ref,data})=>{
  if(ref==='schools/'+schoolId+'/mark_settings/'+settingsId&&++settingsReads===2)
   data.get(ref).components[0].fullMarks=18;
 }});
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/Examination Settings changed/);
}
{
 // A teacher's revoked assignment must not produce an apparently verified
 // missing-Draft response.
 let draftReads=0;
 const f=fixture({noDraft:true,afterRead:({ref,data})=>{
  if(ref===draftPath&&++draftReads===2)
   data.get(assignmentPath).active=false;
 }});
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),
  /assignment|Teacher|inactive|revoked/i);
}
for(const mutation of [
 f=>{f.auth.currentUser={uid:'intruder'}},
 f=>{f.data.get('schools/'+schoolId+'/members/'+adminUid).role='viewer'},
 f=>{f.data.get('schools/'+schoolId+'/members/'+teacherUid).active=false},
 f=>{f.data.get(assignmentPath).active=false},
 f=>{f.data.get('schools/'+schoolId+'/mark_settings/'+settingsId).components[0].fullMarks=10},
 f=>{f.data.get(draftPath).entries[0].totalObtained=101},
 f=>{f.data.set('schools/'+schoolId+'/students/s4',{schoolId,class:classId,name:'new',active:true})},
 f=>{f.data.get('schools/'+schoolId).active=false}
]){
 const f=fixture();mutation(f);
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args));
}
{
 const f=fixture();
 await assert.rejects(loadSchoolAdminTeacherDraftReview({...f.args,schoolId:'99999999'}));
 await assert.rejects(loadSchoolAdminTeacherDraftReview({...f.args,actor:{...actor,role:'viewer'}}));
 await assert.rejects(loadSchoolAdminTeacherDraftReview({...f.args,teacherUid:'../teacherA'}));
 await assert.rejects(loadSchoolAdminTeacherDraftReview({...f.args,examId:'malicious'}));
 await assert.rejects(loadSchoolAdminTeacherDraftReview({...f.args,assertSession:()=>{throw Error('Changed tab')}}));
}
{
 let draftReads=0;
 const f=fixture({afterRead:({ref,data})=>{
  if(ref===draftPath&&++draftReads===2)
   data.get(draftPath).revision=2;
 }});
 // Never claim a successful review when its revision changes during verification.
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args));
}
{
 let seenDraft=false;
 const f=fixture({afterRead:({ref,data})=>{
  if(ref===draftPath&&!seenDraft){
   seenDraft=true;data.get(assignmentPath).active=false;
  }
 }});
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),
  /assignment|Teacher|inactive|revoked/i);
}
{
 // The roster IDs alone are insufficient: enrollment/name/status changes
 // between the two paginated reads must invalidate a review.
 let rosterReads=0;
 const f=fixture();
 const original=f.args.api.getDocs;
 f.args.api.getDocs=async query=>{
  const result=await original(query);
  if(++rosterReads===2)
   f.data.get('schools/'+schoolId+'/students/s2').name='Changed during review';
  return result;
 };
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/Enrollment changed/);
}
{
 let rosterReads=0;
 const f=fixture();
 const original=f.args.api.getDocs;
 f.args.api.getDocs=async query=>{
  const result=await original(query);
  if(++rosterReads===2)
   f.data.get('schools/'+schoolId+'/students/s2').active=false;
  return result;
 };
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/Enrollment changed|inactive/);
}

{
 const f=fixture();
 const result=await loadSchoolAdminTeacherDraftReview(f.args);
 const {teacherDraftReviewExcel}=await import('./teacher-draft-review-excel.mjs');
 const file=teacherDraftReviewExcel(result);
 assert.equal(file.count,3);
 assert.equal(file.official,false);
 assert.match(file.filename,/\.xlsx$/);
 const bytes=new Uint8Array(await file.blob.arrayBuffer());
 assert.equal(String.fromCharCode(...bytes.slice(0,2)),'PK');
 const raw=new TextDecoder().decode(bytes);
 assert.match(raw,/DRAFT ONLY/);
 assert.match(raw,/Student Name/);
 assert.match(raw,/Project \/ 17/);
 assert.match(raw,/Examination \/ 83/);
 assert.match(raw,/NOT OFFICIAL/);
 await assert.rejects(async()=>teacherDraftReviewExcel({...result,publicationAllowed:true}));
 await assert.rejects(async()=>teacherDraftReviewExcel({...result,entries:[result.entries[0],result.entries[0],result.entries[2]]}));
 await assert.rejects(async()=>teacherDraftReviewExcel({...result,entries:result.entries.slice(0,2)}));
 await assert.rejects(async()=>teacherDraftReviewExcel({...result,components:[
  result.components[0],result.components[0]
 ]}));
 await assert.rejects(async()=>teacherDraftReviewExcel({...result,entries:[
  {...result.entries[0],values:{...result.entries[0].values,extra:1}},
  ...result.entries.slice(1)
 ]}));
 await assert.rejects(async()=>teacherDraftReviewExcel({...result,entries:[
  {...result.entries[0],isAbsent:true,totalObtained:0},
  ...result.entries.slice(1)
 ]}));
 const absent={...result,entries:[
  {...result.entries[0],isAbsent:true,values:null,totalObtained:0},
  ...result.entries.slice(1)
 ]};
 const absentExcel=teacherDraftReviewExcel(absent);
 assert.equal(absentExcel.count,3);
 assert.match(new TextDecoder().decode(await absentExcel.blob.arrayBuffer()),/Yes/);
 await assert.rejects(async()=>teacherDraftReviewExcel({...result,entries:[
  {...result.entries[0],totalObtained:999},...result.entries.slice(1)
 ]}));
}
const html=readFileSync(new URL('./teacher-draft-review.html',import.meta.url),'utf8');
const ui=readFileSync(new URL('./teacher-draft-review-console.mjs',import.meta.url),'utf8');
const schoolAdminHtml=readFileSync(new URL('./school-admin.html',import.meta.url),'utf8');
const index=readFileSync(new URL('./index.html',import.meta.url),'utf8');
assert.match(html,/read-only/);
assert.match(html,/id="reviewRows"/);
assert.match(ui,/loadSchoolAdminTeacherDraftReview/);
assert.match(ui,/enforceSchoolIdle/);
assert.match(html,/id="exportDraft"/);
assert.match(ui,/teacherDraftReviewExcel/);
assert.match(ui,/fresh.revision!==revision/);
assert.match(ui,/await loadSchoolAdminTeacherDraftReview/);
assert.match(ui,/\$\('schoolId'\)\.disabled=true/);
assert.match(ui,/\$\('schoolId'\)\.value\.trim\(\)!==id/);
assert.doesNotMatch(ui,/\.(?:setDoc|updateDoc|addDoc|deleteDoc|runTransaction)\s*\(/);
assert.match(schoolAdminHtml,/teacher-draft-review\.html/);
assert.match(index,/data-required-role="school_admin"[^>]*href="\.\/teacher-draft-review\.html"/);
console.log('PASS School Admin read-only Teacher Draft review: two-role scope, class roster, active assignment, settings and revision recheck');

assert.match(html,/id="loadReviewAssignments"/);
assert.match(html,/id="reviewAssignment"/);
assert.match(ui,/where\('classId','==',cl\)/);
assert.match(ui,/where\('authUid','==',uid\)/);
assert.match(ui,/m\.role!=='teacher'\|\|m\.active!==true/);
assert.match(ui,/getDoc:api\.getDocFromServer,getDocs:api\.getDocsFromServer/);

{
 const {compareAdminDraftToTeacherReview}=await import('./school-admin-teacher-draft-review.mjs');
 const {prepareCompleteClassDraft}=await import('./complete-class-draft-document.mjs');
 const f=fixture();
 f.data.set('schools/'+schoolId+'/students/s1',{schoolId,class:classId,nameEnglish:'English Student',nameNepali:'विद्यार्थी',active:true});
 const review=await loadSchoolAdminTeacherDraftReview(f.args);
 assert.equal(review.entries.find(x=>x.studentId==='s1').studentName,'English Student');
 const prior={...prepareCompleteClassDraft({actor,schoolId,classId,subjectId,examId,settings:{...settings,settingsId},expectedStudentIds:studentIds,drafts:marks}).data,updatedAt:{seconds:1}};
 assert.deepEqual(compareAdminDraftToTeacherReview(review,null),{exists:false,valid:true,copyAllowed:true});
 assert.deepEqual(compareAdminDraftToTeacherReview(review,prior),{exists:true,valid:true,revision:1,differences:0,copyAllowed:false});
 const changed=structuredClone(prior);changed.entries[0].values.project=14;changed.entries[0].totalObtained=94;
 assert.deepEqual(compareAdminDraftToTeacherReview(review,changed),{exists:true,valid:true,revision:1,differences:1,copyAllowed:false});
 assert.deepEqual(compareAdminDraftToTeacherReview(review,{...prior,schoolId:'99999999'}),{exists:true,valid:false,copyAllowed:false});
 assert.deepEqual(compareAdminDraftToTeacherReview(review,{...prior,entries:[]}),{exists:true,valid:false,copyAllowed:false});
}

assert.match(html,/id="approveMatchingDraft" type="button" disabled/);
assert.match(ui,/comparison\.differences===0/);
assert.match(ui,/comparison\.differences!==0/);
assert.match(ui,/savePrivateClassReview\(\{\.\.\.args,confirmed:true,expectedDraftSnapshot,expectedTeacherReview:fresh\}\)/);
assert.match(ui,/loadCurrentPrivateClassReview\(args\)/);
assert.doesNotMatch(ui,/commitTrustedOfficialClassPublication|stageTrustedClassMarks|runSavedClassPublication/);
console.log('PASS same-page explicit Admin private review wiring, matching draft only, no official publication');

{
 const f=fixture(),root='schools/'+schoolId;
 f.data.get(root+'/subjects/'+subjectId).name='Optional II Computer';
 f.data.set(root+'/subjects/other',{schoolId,class:classId,active:true,name:'Optional II Other'});
 for(const id of studentIds)f.data.get(root+'/students/'+id).optionalSubject2=id==='s3'?'Optional II Other':'Optional II Computer';
 const stored=f.data.get(draftPath);
 stored.entries=stored.entries.slice(0,2);stored.rosterCount=2;
 f.args.api.getDocFromServer=f.args.api.getDoc;
 const studentsRead=f.args.api.getDocs;
 f.args.api.getDocsFromServer=async q=>q[0]===root+'/subjects'?{docs:[...f.data].filter(([p])=>p.startsWith(root+'/subjects/')).map(([p,data])=>({id:p.split('/').at(-1),data:()=>structuredClone(data)})).sort((a,b)=>a.id.localeCompare(b.id))}:studentsRead(q);
 const result=await loadSchoolAdminTeacherDraftReview(f.args);
 assert.equal(result.electiveReview,true);
 assert.deepEqual(result.entries.map(e=>e.studentId),['s1','s2']);
 const {compareAdminDraftToTeacherReview}=await import('./school-admin-teacher-draft-review.mjs');
 assert.equal(compareAdminDraftToTeacherReview(result,null).copyAllowed,false);
 f.data.get(root+'/students/s3').optionalSubject2='Optional II Computer';
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/missing|roster|complete/i);
 f.data.get(root+'/students/s3').optionalSubject2='';
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/incomplete/i);
 console.log('PASS Admin elective Teacher Draft read-only review and unresolved/stale selection guards');
}

{
 const f=fixture(),root='schools/'+schoolId;
 f.data.get(root).rosterManifestMode='ready';
 f.data.set(root+'/class_roster_manifests/'+classId,{schoolId,classId,version:7,ids:studentIds});
 f.data.get(root+'/subjects/'+subjectId).name='Optional II Computer';
 f.data.set(root+'/subjects/other',{schoolId,class:classId,active:true,name:'Optional II Other'});
 for(const id of studentIds)f.data.get(root+'/students/'+id).optionalSubject2=id==='s3'?'Optional II Other':'Optional II Computer';
 const stored=f.data.get(draftPath);stored.entries=stored.entries.slice(0,2);stored.rosterCount=2;
 f.args.api.getDocFromServer=f.args.api.getDoc;
 const studentsRead=f.args.api.getDocs;
 f.args.api.getDocsFromServer=async q=>q[0]===root+'/subjects'?{docs:[...f.data].filter(([p])=>p.startsWith(root+'/subjects/')).map(([p,data])=>({id:p.split('/').at(-1),data:()=>structuredClone(data)})).sort((a,b)=>a.id.localeCompare(b.id))}:studentsRead(q);
 const result=await loadSchoolAdminTeacherDraftReview(f.args);
 assert.deepEqual(result.electiveCopyContext,{rosterVersion:7,components:settings.components,electiveStudentIds:['s1','s2']});
 const {compareAdminDraftToTeacherReview}=await import('./school-admin-teacher-draft-review.mjs');
 assert.equal(compareAdminDraftToTeacherReview(result,null).copyAllowed,true);
 let writes=0;
 f.args.api.serverTimestamp=()=>({seconds:2,nanoseconds:0});
 f.args.api.runTransaction=async (_db,fn)=>{const pending=[];const res=await fn({get:f.args.api.getDoc,set:(p,d)=>pending.push([p,d])});for(const [p,d] of pending){f.data.set(p,d);writes++}return res};
 const {saveVerifiedCompleteClassDraft}=await import('./save-verified-class-draft.mjs');
 const args={...f.args,drafts:result.entries.map(e=>({studentId:e.studentId,isAbsent:e.isAbsent,values:e.values})),loadedContext:result.electiveCopyContext,reviewedTeacher:{teacherUid,revision:result.revision,components:result.components}};
 const original=structuredClone(stored);
 const copied=await saveVerifiedCompleteClassDraft(args);
 assert.equal(copied.rosterCount,2);assert.equal(copied.officialMarksWritten,false);assert.equal(writes,1);
 assert.deepEqual(f.data.get(draftPath),original);
 const {savePrivateClassReview,loadCurrentPrivateClassReview}=await import('./private-class-draft-review.mjs');
 const reviewArgs={...f.args,expectedRevision:1,assertCurrent:()=>{}};
 const targetPath=root+'/class_mark_drafts/'+draftId;
 const saved=await savePrivateClassReview({...reviewArgs,confirmed:true,expectedDraftSnapshot:structuredClone(f.data.get(targetPath)),expectedTeacherReview:result});
 assert.equal(saved.reviewReverified,true);assert.equal(saved.publicationAllowed,false);assert.equal(writes,2);
 const checked=await loadCurrentPrivateClassReview(reviewArgs);assert.equal(checked.privateReviewVerified,true);assert.equal(checked.rosterCount,2);assert.equal(writes,2);
 const alternative=f.data.get(root+'/students/s3');alternative.optionalSubject2='Optional II Computer';
 await assert.rejects(loadCurrentPrivateClassReview(reviewArgs),/roster|Draft|enrollment/i);assert.equal(writes,2);
 alternative.optionalSubject2='Optional II Other';
 await assert.rejects(saveVerifiedCompleteClassDraft(args),/Existing|revision/i);assert.equal(writes,2);
 f.data.delete(root+'/class_mark_drafts/'+draftId);
 f.data.get(draftPath).revision++;
 await assert.rejects(saveVerifiedCompleteClassDraft(args),/Teacher Draft/);assert.equal(writes,2);
 console.log('PASS create-only elective Teacher to Admin Draft transaction, no overwrite, stale revision rejection');
}

{
 const {sameFirestoreRecord}=await import('./firestore-record-equality.mjs');
 class Timestamp{
  constructor(seconds,nanoseconds){this.seconds=seconds;this.nanoseconds=nanoseconds}
  toMillis(){return this.seconds*1000+this.nanoseconds/1e6}
 }
 const a={id:'s1',updatedAt:new Timestamp(1795507200,123456789),optionalSubject2:'Computer'};
 const b={optionalSubject2:'Computer',updatedAt:new Timestamp(1795507200,123456789),id:'s1'};
 assert.equal(sameFirestoreRecord(a,b),true);
 b.updatedAt.nanoseconds++;
 assert.equal(sameFirestoreRecord(a,b),false);
 assert.equal(sameFirestoreRecord(a,{...a,updatedAt:{seconds:1795507200,nanoseconds:123456789}}),false);
 assert.equal(sameFirestoreRecord(a,{...a,optionalSubject2:'Other'}),false);
 assert.equal(sameFirestoreRecord(a,{...a,extra:true}),false);
 const f=fixture(),root='schools/'+schoolId;
 f.data.get(root+'/subjects/'+subjectId).name='Optional II Computer';
 f.data.set(root+'/subjects/other',{schoolId,class:classId,active:true,name:'Optional II Other'});
 for(const id of studentIds)f.data.get(root+'/students/'+id).optionalSubject2=id==='s3'?'Optional II Other':'Optional II Computer';
 const stored=f.data.get(draftPath);stored.entries=stored.entries.slice(0,2);stored.rosterCount=2;
 f.args.api.getDocFromServer=f.args.api.getDoc;
 const studentsRead=f.args.api.getDocs;
 let rosterReads=0,mutate=false;
 f.args.api.getDocs=async q=>{
  const page=await studentsRead(q);rosterReads++;
  return {docs:page.docs.map(d=>({...d,data:()=>({...d.data(),updatedAt:new Timestamp(1795507200,mutate&&d.id==='s3'&&rosterReads>=3?123456790:123456789)})}))};
 };
 f.args.api.getDocsFromServer=async q=>q[0]===root+'/subjects'?{docs:[...f.data].filter(([p])=>p.startsWith(root+'/subjects/')).map(([p,data])=>({id:p.split('/').at(-1),data:()=>structuredClone(data)})).sort((a,b)=>a.id.localeCompare(b.id))}:f.args.api.getDocs(q);
 assert.equal((await loadSchoolAdminTeacherDraftReview(f.args)).found,true);
 rosterReads=0;mutate=true;
 await assert.rejects(loadSchoolAdminTeacherDraftReview(f.args),/Enrollment changed/);
 console.log('PASS Firestore Timestamp exact nanos, field-order independence, elective Teacher roster review and changed timestamp denial');
}

// Clearing the assignment or class/session inventory must invalidate both
// the visible review and the previously selected teacher/subject identities.
assert.match(ui,/function clearAssignmentIdentity\(\)\{\$\('teacherUid'\)\.value='';\$\('subjectId'\)\.value='';\}/);
assert.match(ui,/function clearAssignmentChoices\(\)\{assignmentRequest\+\+;reviewAssignments=\[\];clearAssignmentIdentity\(\)/);
const assignmentChange=ui.slice(ui.indexOf("$('reviewAssignment').onchange="),ui.indexOf("$('review').onclick="));
assert.ok(assignmentChange.includes('clearReview(')&&assignmentChange.indexOf('clearAssignmentIdentity()')<assignmentChange.indexOf("if(value==='')return"));
console.log('PASS assignment deselection clears stale teacher and subject identities before any subsequent review');

for(const upperClass of ['11','12']){
 const root='schools/'+schoolId,scope={schoolId,classId:upperClass,subjectId,examId},upperSettingsId=upperClass+'_'+subjectId,draftId=upperClass+'_'+subjectId+'_final';
 const upperSettings={...settings,schoolId,classId:upperClass,subjectId,id:upperSettingsId};
 const original=fixture(),data=original.data,teacherPath=root+'/teacher_mark_drafts/'+teacherUid+'/class_drafts/'+draftId;
 data.get(root).rosterManifestMode='ready';
 data.delete(draftPath);data.delete(assignmentPath);data.delete(root+'/mark_settings/'+settingsId);
 data.set(root+'/teacher_assignments/'+[schoolId,teacherUid,upperClass,subjectId].join(':'),{schoolId,uid:teacherUid,classId:upperClass,subjectId,active:true});
 data.set(root+'/mark_settings/'+upperSettingsId,upperSettings);
 data.set(root+'/class_roster_manifests/'+upperClass,{schoolId,classId:upperClass,version:9,ids:studentIds});
 data.get(root+'/subjects/'+subjectId).class=upperClass;
 for(const id of studentIds)data.get(root+'/students/'+id).class=upperClass;
 for(const id of ['s1','s2'])data.set(root+'/subject_assignments/'+id+':'+subjectId,{schoolId,class:upperClass,studentId:id,subjectId});
 const planned=prepareTeacherClassDraft({actor:teacher,...scope,settings:{...upperSettings,settingsId:upperSettingsId},expectedStudentIds:['s1','s2'],drafts:marks.slice(0,2)});
 data.set(teacherPath,{...planned.data,updatedAt:{seconds:1,nanoseconds:0}});
 const api=original.args.api;
 api.getDocFromServer=api.getDoc;
 api.getDocs=api.getDocsFromServer=async q=>{
  const prefix=q[0]+'/',cls=q.find(x=>x?.type==='where'&&x.key==='class')?.val;
  const all=[...data].filter(([p,d])=>p.startsWith(prefix)&&!p.slice(prefix.length).includes('/')&&(!cls||d.class===cls)).map(([p,d])=>({id:p.split('/').at(-1),ref:{path:p},data:()=>structuredClone(d)})).sort((a,b)=>a.id.localeCompare(b.id));
  const cursor=q.find(x=>x?.type==='after')?.id,n=q.find(x=>x?.type==='limit')?.n??101;
  const start=cursor?all.findIndex(d=>d.id===cursor)+1:0;return {docs:all.slice(start,start+n)};
 };
 const args={...original.args,...scope};
 const reviewed=await loadSchoolAdminTeacherDraftReview(args);
 assert.deepEqual(reviewed.entries.map(r=>r.studentId),['s1','s2']);
 assert.deepEqual(reviewed.electiveCopyContext,{rosterVersion:9,components:upperSettings.components,electiveStudentIds:['s1','s2']});
 const {compareAdminDraftToTeacherReview}=await import('./school-admin-teacher-draft-review.mjs');
 assert.equal(compareAdminDraftToTeacherReview(reviewed,null).copyAllowed,true);
 let writes=0;api.serverTimestamp=()=>({seconds:2,nanoseconds:0});
 api.runTransaction=async(_db,fn)=>{const pending=[];const result=await fn({get:api.getDoc,set:(p,d)=>pending.push([p,d])});for(const [p,d] of pending){data.set(p,d);writes++}return result};
 const {saveVerifiedCompleteClassDraft}=await import('./save-verified-class-draft.mjs');
 const copyArgs={...args,drafts:reviewed.entries.map(e=>({studentId:e.studentId,isAbsent:e.isAbsent,values:e.values})),loadedContext:reviewed.electiveCopyContext,reviewedTeacher:{teacherUid,revision:reviewed.revision,components:reviewed.components}};
 const source=structuredClone(data.get(teacherPath));
 const added=root+'/subject_assignments/s3:'+subjectId;
 data.set(added,{schoolId,class:upperClass,studentId:'s3',subjectId});
 await assert.rejects(saveVerifiedCompleteClassDraft(copyArgs),/roster changed/i);
 assert.equal(writes,0);data.delete(added);
 const copied=await saveVerifiedCompleteClassDraft(copyArgs);
 assert.equal(copied.rosterCount,2);assert.equal(copied.officialMarksWritten,false);assert.equal(writes,1);
 const target=root+'/class_mark_drafts/'+draftId;
 assert.deepEqual(data.get(target).entries,source.entries);assert.deepEqual(data.get(teacherPath),source);
 const {savePrivateClassReview,loadCurrentPrivateClassReview}=await import('./private-class-draft-review.mjs');
 const reviewArgs={...args,expectedRevision:1,assertCurrent:()=>{}};
 assert.equal((await savePrivateClassReview({...reviewArgs,confirmed:true,expectedDraftSnapshot:structuredClone(data.get(target)),expectedTeacherReview:reviewed})).reviewReverified,true);
 assert.equal((await loadCurrentPrivateClassReview(reviewArgs)).rosterCount,2);assert.equal(writes,2);
 await assert.rejects(saveVerifiedCompleteClassDraft(copyArgs),/revision|existing/i);assert.equal(writes,2);
 console.log('PASS NEB '+upperClass+' exact assigned Teacher review, stale assignment refusal, create-only Admin copy and immutable private review');
}
