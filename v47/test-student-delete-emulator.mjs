// Firestore Emulator, synthetic data: a corrected name leaves marks and attendance in place;
// deleting a student removes everything of that student and nothing of the classmates.
// Run: npx firebase emulators:exec --project v47-student-delete --config v47/firebase.v47.json --only firestore "node v47/test-student-delete-emulator.mjs"
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as api from 'firebase/firestore';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {deleteStudent,reviewStudentDelete,unfinishedStudentDeletes,finishStudentDelete,withoutStudent,datesBetween} from './student-delete.mjs';
import {renameStudentWithRosterManifest} from './student-roster-transaction.mjs';
import {restampElectiveRosters} from './elective-roster-manifest.mjs';
import {readReviewedClass} from './spark-reviewed-class-save.mjs';
import {ensureResultCodes,studentMark} from './online-result-publish.mjs?v=3';
import {resultDocumentId} from './online-result-seal.mjs';
assert.deepEqual(datesBetween('2026-04-29','2026-05-02'),['2026-04-29','2026-04-30','2026-05-01','2026-05-02']);
assert.equal(withoutStudent({entries:[{studentId:'a'}],rosterCount:1},'b'),null);
const S='300160009',O='300160008',T=api.Timestamp.fromDate(new Date('2026-12-01T00:00:00Z')),later=api.Timestamp.fromDate(new Date(Date.now()+90*86400000));
const env=await initializeTestEnvironment({projectId:'v47-student-delete',firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8'),host:'127.0.0.1',port:Number((process.env.FIRESTORE_EMULATOR_HOST??'127.0.0.1:8081').split(':').pop())}});
const p=x=>'schools/'+S+'/'+x,ids=['a','b','c'],names={a:'Anita Rai',b:'Bimal Karki',c:'Chandra Gurung'};
const comps=[{key:'theory',name:'Theory',fullMarks:50},{key:'internal',name:'Internal',fullMarks:50}];
const row=id=>({isAbsent:false,values:{theory:30,internal:20+ids.indexOf(id)},totalObtained:50+ids.indexOf(id)});
const listRows=who=>who.map(id=>({studentId:id,...row(id)})),mapRows=who=>Object.fromEntries(who.map(id=>[id,row(id)]));
const draft=(cls,sub,term,uid,format,entries,n)=>({format,state:'draft',schoolId:S,classId:cls,subjectId:sub,examId:term,settingsId:cls+'_'+sub+'_'+term,rosterCount:n,revision:2,updatedBy:uid,updatedAt:T,entries});
const FULL='smss-v47-complete-class-draft-v1',MAIN='smss-v47-teacher-main-ledger-draft-v2',PRIVATE='smss-v47-teacher-class-draft-v1';
const docs={};const put=(path,data)=>{docs[p(path)]=data};
async function seed(){
 await env.clearFirestore();for(const k of Object.keys(docs))delete docs[k];
 put('members/admin',{uid:'admin',schoolId:S,role:'school_admin',active:true});put('members/viewer',{uid:'viewer',schoolId:S,role:'viewer',active:true});put('members/teacher',{uid:'teacher',schoolId:S,role:'teacher',active:true});
 for(const cls of ['5','7','9']){
  const k=id=>cls+id,who=ids.map(k),sub='s'+cls;
  for(const id of ids)put('students/'+k(id),{schoolId:S,class:cls,active:true,name:names[id],rollNo:String(ids.indexOf(id)+1)});
  put('class_roster_manifests/'+cls,{schoolId:S,classId:cls,version:3,ids:who,names:Object.fromEntries(ids.map(id=>[k(id),names[id]]))});
  put('subjects/'+sub,{schoolId:S,class:cls,name:'Science',active:true,creditHour:4});
  for(const term of ['1st','2nd'])put('mark_settings/'+cls+'_'+sub+'_'+term,{id:cls+'_'+sub+'_'+term,schoolId:S,classId:cls,subjectId:sub,examId:term,active:true,components:comps});
  const fix=rows=>Array.isArray(rows)?rows.map(r=>({...r,studentId:k(r.studentId)})):Object.fromEntries(Object.entries(rows).map(([id,r])=>[k(id),r]));
  const one=draft(cls,sub,'1st','admin',FULL,fix(listRows(ids)),3),two=draft(cls,sub,'2nd','teacher',MAIN,fix(mapRows(ids)),3);
  const save=(term,d,by)=>({format:'smss-v47-spark-reviewed-class-save-v1',schoolId:S,classId:cls,subjectId:sub,examId:term,rosterVersion:3,saveRevision:1,savedBy:by,savedAt:T,draft:d,components:comps});
  put('class_mark_drafts/'+one.settingsId,one);put('spark_reviewed_class_saves/'+one.settingsId,save('1st',one,'admin'));put('spark_reviewed_class_saves/'+two.settingsId,save('2nd',two,'teacher'));
  for(const r of [1,2])put('class_mark_draft_reviews/'+one.settingsId+'/revisions/r'+r,{format:'smss-v47-private-class-review-v1',schoolId:S,draftId:one.settingsId,draft:{...one,revision:r},components:comps,reviewedBy:'admin',reviewedAt:T});
  put('teacher_mark_drafts/teacher/class_drafts/'+one.settingsId,{...one,format:PRIVATE,updatedBy:'teacher'});
  for(const id of who){
   for(const day of ['2026-11-18','2026-11-19'])put('attendance/'+day+'_'+id,{schoolId:S,studentId:id,class:cls,date:day,present:true});
   put('attendance_notes/2026-11-18_'+id,{schoolId:S,studentId:id,class:cls,date:'2026-11-18',leave:false,remark:'Synthetic note'});
   put('subject_attendance/'+cls+'/subjects/'+sub+'/days/2026-11-18/students/'+id,{schoolId:S,classId:cls,subjectId:sub,date:'2026-11-18',studentId:id,status:'present',remark:'',revision:1,updatedBy:'admin'});
   put('marks/1st:'+id+':'+sub,{schoolId:S,studentId:id,subjectId:sub,class:cls,term:'1st',theory:1,practical:1});
   put('component_marks/'+id,{schoolId:S,studentId:id});put('certificates/'+id,{schoolId:S,studentId:id});
   put('subject_assignments/'+id+':'+sub,{schoolId:S,studentId:id,subjectId:sub,class:cls,active:true});
   put('cdc_observations/'+id,{schoolId:S,studentId:id});put('cdc_serofero_indicators/'+id,{schoolId:S,studentId:id});
   if(cls==='5')for(const [name,uid] of [['teacher_assessment_drafts','teacher'],['admin_assessment_drafts','admin']])put(name+'/'+uid+'/classes/5/subjects/'+sub+'/students/'+id+'/themes/'+'a'.repeat(64),{schoolId:S,studentId:id});
  }
 }
 put('subjects/opt',{schoolId:S,class:'9',name:'Optional I Mathematics',active:true,creditHour:4});put('elective_roster_manifests/9_opt',{schoolId:S,classId:'9',subjectId:'opt',classVersion:3,version:1,ids:['9a','9b'],updatedBy:'admin',updatedAt:T});
 put('subjects/opt2',{schoolId:S,class:'9',name:'Optional II Computer',active:true,creditHour:4});put('elective_roster_manifests/9_opt2',{schoolId:S,classId:'9',subjectId:'opt2',classVersion:3,version:1,ids:['9a'],updatedBy:'admin',updatedAt:T});
 const codes={'7a':'ANRA-7','7b':'BIKA-7','7c':'CHGU-7'},exams=[];
 for(const term of ['1st','2nd']){
  const id='2083_7_'+term;exams.push({schoolId:S,year:'2083',classId:'7',id,version:'v5',name:term,active:true,students:await Promise.all(Object.keys(codes).map(s=>studentMark({schoolId:S,scopeId:id,studentId:s})))});
  for(const code of Object.values(codes))put('released_sheets/'+await resultDocumentId({schoolId:S,year:'2083',classId:'7',id,version:'v5'},code),{schoolId:S,examId:id,version:'v5',active:true,expiresAt:later,iv:api.Bytes.fromUint8Array(new Uint8Array(12)),ciphertext:api.Bytes.fromUint8Array(new Uint8Array(40))});
 }
 put('result_codes/7',{schoolId:S,classId:'7',codes,updatedBy:'admin',updatedAt:T});
 put('released_exam_catalog/current',{schoolId:S,active:true,expiresAt:later,exams,versions:{'2083_7_1st':'v5','2083_7_2nd':'v5'},updatedBy:'admin',updatedAt:T});
 docs['schools/'+S]={id:S,name:'Delete School',iemisCode:S,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,academicWriteFrozen:false,onlineResultPublishingEnabled:true};
 docs['schools/'+O]={id:O,name:'Other School',iemisCode:O,active:true};docs['schools/'+O+'/members/other']={uid:'other',schoolId:O,role:'school_admin',active:true};
 await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();const part=Object.entries(docs);for(let i=0;i<part.length;i+=300){const b=api.writeBatch(db);for(const [k,v] of part.slice(i,i+300))b.set(api.doc(db,k),v);await b.commit()}});
}
// Every stored document whose path or content still names the id.
async function mentions(id){
 const out=[];
 await env.withSecurityRulesDisabled(async ctx=>{for(const k of Object.keys(docs)){const s=await api.getDoc(api.doc(ctx.firestore(),k));if(s.exists()&&(k.split(/[/:_]/).includes(id)||JSON.stringify(s.data()).includes('"'+id+'"')))out.push(k.slice(p('').length))}});
 return out;
}
const read=async path=>{let d;await env.withSecurityRulesDisabled(async ctx=>{const s=await api.getDoc(api.doc(ctx.firestore(),p(path)));d=s.exists()?s.data():null});return d};
const as=uid=>env.authenticatedContext(uid).firestore(),who=(uid,role)=>({db:as(uid),api,auth:{currentUser:{uid}},actor:{uid,schoolId:S,role,active:true},schoolId:S});
try{
 // ---- a corrected name
 await seed();const admin=who('admin','school_admin'),viewer=who('viewer','viewer');
 const before=await mentions('9a');
 const renamed=await renameStudentWithRosterManifest({...admin,studentId:'9a',name:'Anita Raai',rollNo:'1'});assert.equal(renamed.version,4);
 assert.equal(await restampElectiveRosters({...admin,classId:'9',fromVersion:3}),2);
 assert.deepEqual(await mentions('9a'),before,'same records, same student');
 assert.equal((await read('students/9a')).name,'Anita Raai');assert.equal((await read('class_roster_manifests/9')).names['9a'],'Anita Raai');
 for(const k of ['attendance/2026-11-18_9a','marks/1st:9a:s9','spark_reviewed_class_saves/9_s9_1st'])assert.deepEqual(JSON.stringify(await read(k)),JSON.stringify(docs[p(k)]),k);
 assert.deepEqual([(await read('elective_roster_manifests/9_opt')).classVersion,(await read('elective_roster_manifests/9_opt')).ids],[4,['9a','9b']]);
 for(const reader of [admin,viewer])for(const examId of ['1st','2nd'])assert.equal((await readReviewedClass({...reader,classId:'9',subjectId:'s9',examId})).entries.length,3);
 console.log('PASS corrected name: marks, attendance and optional subjects stay with the student; Admin and Viewer still read the class');
 // ---- the online copy of a corrected name
 const sheets=async()=>{let n;await env.withSecurityRulesDisabled(async ctx=>{n=(await api.getDocs(api.collection(ctx.firestore(),p('released_sheets')))).size});return n};
 const r=await ensureResultCodes({...admin,classId:'7',students:[{id:'7a',name:'Anita Lama',rollNo:'1'},{id:'7b',name:names.b,rollNo:'2'},{id:'7c',name:names.c,rollNo:'3'}]});
 assert.deepEqual([r.codes.get('7a'),r.retired,await sheets()],['ANLA-7',['7a'],4],'old code closed in both exams');
 assert.deepEqual((await read('released_exam_catalog/current')).exams.map(e=>e.students.length),[2,2]);
 console.log('PASS corrected name: the old Result Code no longer opens the old Grade Sheet in any exam');

 // ---- delete
 await seed();
 for(const [cls,sub] of [['5','s5'],['7','s7'],['9','s9']]){
  const id=cls+'a',review=await reviewStudentDelete({...admin,studentId:id,classId:cls});
  assert.deepEqual(review,{name:'Anita Rai',counts:{marks:4,attendance:2,cdc:2,certificates:1}});
  const mates=(await mentions(cls+'b')).length;
  await deleteStudent({...admin,studentId:id,classId:cls});
  assert.deepEqual(await mentions(id),['class_roster_manifests/'+cls],'only the roster notes the removed id');
  assert.deepEqual([(await read('class_roster_manifests/'+cls)).ids,(await read('class_roster_manifests/'+cls)).version],[[cls+'b',cls+'c'],4]);
  assert.equal((await mentions(cls+'b')).length,mates,'classmates keep every record');
  for(const [term,uid] of [['1st','admin'],['2nd','teacher']]){
   const got=await readReviewedClass({...admin,classId:cls,subjectId:sub,examId:term});
   assert.deepEqual(got.entries.map(e=>[e.studentId,e.totalObtained]),[[cls+'b',51],[cls+'c',52]]);
   assert.equal((await readReviewedClass({...viewer,classId:cls,subjectId:sub,examId:term})).entries.length,2);
  }
  assert.deepEqual(await unfinishedStudentDeletes(admin),[]);
 }
 assert.equal(await sheets(),4);assert.equal(await read('elective_roster_manifests/9_opt2'),null);assert.deepEqual([(await read('elective_roster_manifests/9_opt')).ids,(await read('elective_roster_manifests/9_opt')).classVersion],[['9b'],4]);
 console.log('PASS delete: marks, ledgers, Drafts, attendance, assessment, codes and online sheets of one student are gone; classmates untouched');

 // ---- interrupted, then completed
 await seed();let calls=0;const broken={...api,writeBatch:db=>{const b=api.writeBatch(db),commit=b.commit.bind(b);b.commit=()=>++calls===2?Promise.reject(Error('offline')):commit();return b}};
 await assert.rejects(deleteStudent({...admin,api:broken,studentId:'5a',classId:'5'}),e=>e.code==='smss/student-delete-unfinished');
 const left=await unfinishedStudentDeletes(admin);assert.deepEqual(left.map(x=>[x.studentId,x.classId]),[['5a','5']]);assert.ok((await mentions('5a')).includes('attendance/2026-11-18_5a'));
 await finishStudentDelete({...admin,pending:left[0]});assert.deepEqual(await mentions('5a'),['class_roster_manifests/5']);assert.deepEqual(await unfinishedStudentDeletes(admin),[]);
 // The last students of a class can go too.
 for(const id of ['5b','5c'])await deleteStudent({...admin,studentId:id,classId:'5'});assert.deepEqual((await read('class_roster_manifests/5')).ids,[]);
 console.log('PASS interrupted delete is completed later; a class can become empty');

 // A school that does not use the saved class ledger.
 await seed();await env.withSecurityRulesDisabled(async ctx=>{const db=ctx.firestore();await api.updateDoc(api.doc(db,'schools/'+S),{sparkReviewedClassSavesEnabled:false});for(const t of ['1st','2nd'])await api.deleteDoc(api.doc(db,p('spark_reviewed_class_saves/7_s7_'+t)))});
 assert.equal((await reviewStudentDelete({...admin,studentId:'7a',classId:'7'})).counts.marks,2);await deleteStudent({...admin,studentId:'7a',classId:'7'});assert.deepEqual(await mentions('7a'),['class_roster_manifests/7']);
 console.log('PASS delete in a school without the saved class ledger');

 // ---- what the Rules refuse
 await seed();const A=as('admin'),d=(db,x)=>api.doc(db,p(x)),marker=(id,cls)=>({schoolId:S,studentId:id,classId:cls,rosterFrom:3,startedBy:'admin',startedAt:api.serverTimestamp()});
 const roster=await read('class_roster_manifests/7'),shorter=(m,id)=>({version:m.version+1,ids:m.ids.filter(x=>x!==id),names:Object.fromEntries(Object.entries(m.names).filter(([x])=>x!==id)),lastRemoved:id});
 const tryDelete=(db,change=()=>{},{list=shorter(roster,'7a'),mark=marker('7a','7')}={})=>{const b=api.writeBatch(db);b.delete(d(db,'students/7a'));if(mark)b.set(d(db,'student_delete_pending/7a'),mark);if(list)b.update(d(db,'class_roster_manifests/7'),list);change(b);return b.commit()};
 for(const x of ['students/7a','attendance/2026-11-18_7a','marks/1st:7a:s7','certificates/7a','component_marks/7a','spark_reviewed_class_saves/7_s7_1st','class_mark_draft_reviews/7_s7_1st/revisions/r1'])await assertFails(api.deleteDoc(d(A,x)));
 await env.withSecurityRulesDisabled(async ctx=>api.setDoc(d(ctx.firestore(),'marks/orphan'),{schoolId:S,studentId:'never-here'}));await assertFails(api.deleteDoc(d(A,'marks/orphan')));
 await assertFails(tryDelete(A,()=>{},{list:null}));await assertFails(tryDelete(A,()=>{},{mark:null}));
 await assertFails(tryDelete(A,()=>{},{list:{...shorter(roster,'7a'),ids:['7b']}}));await assertFails(tryDelete(A,()=>{},{list:{...shorter(roster,'7a'),names:{'7b':'Changed','7c':names.c}}}));
 await assertFails(api.updateDoc(d(A,'class_roster_manifests/7'),shorter(roster,'7a')));
 const S1='spark_reviewed_class_saves/7_s7_1st',S2='spark_reviewed_class_saves/7_s7_2nd',one=docs[p(S1)].draft.entries,two=docs[p(S2)].draft.entries;
 const prune=(x,entries,n)=>b=>b.update(d(A,x),{'draft.entries':entries,'draft.rosterCount':n});
 await assertFails(api.updateDoc(d(A,S1),{'draft.entries':one.slice(1),'draft.rosterCount':2}));
 await assertFails(tryDelete(A,prune(S1,[one[0],one[1]],2)));                                             // another student's row
 await assertFails(tryDelete(A,prune(S1,[{...one[1],totalObtained:99},one[2]],2)));                       // a changed mark
 await assertFails(tryDelete(A,prune(S1,one.slice(1),3)));await assertFails(tryDelete(A,prune(S1,[one[1]],1)));
 await assertFails(tryDelete(A,prune(S2,{'7a':two['7a'],'7b':two['7b']},2)));await assertFails(tryDelete(A,prune(S2,{'7b':two['7b'],'7c':{...two['7c'],totalObtained:99}},2)));
 for(const uid of ['teacher','viewer','other'])await assertFails(tryDelete(as(uid),()=>{},{mark:{...marker('7a','7'),startedBy:uid}}));
 await assertFails(api.getDocs(api.collection(as('teacher'),p('student_delete_pending'))));await assertFails(api.getDocs(api.collection(as('teacher'),p('class_mark_draft_reviews/7_s7_1st/revisions'))));
 await env.withSecurityRulesDisabled(async ctx=>api.updateDoc(api.doc(ctx.firestore(),'schools/'+S),{academicWriteFrozen:true}));await assertFails(tryDelete(A));
 await assert.rejects(deleteStudent({...admin,studentId:'7a',classId:'7'}));
 await env.withSecurityRulesDisabled(async ctx=>api.updateDoc(api.doc(ctx.firestore(),'schools/'+S),{academicWriteFrozen:false}));
 // A full class: 24 ledgers in the one commit stay inside the Rules read limit (20 other documents).
 const many=Array.from({length:24},(_,i)=>'spark_reviewed_class_saves/7_m'+i+'_1st');
 await env.withSecurityRulesDisabled(async ctx=>{const b=api.writeBatch(ctx.firestore());for(const [i,x] of many.entries())b.set(d(ctx.firestore(),x),{...docs[p(S1)],subjectId:'m'+i});await b.commit()});
 await assertSucceeds(tryDelete(A,b=>{prune(S1,one.slice(1),2)(b);for(const x of many)prune(x,one.slice(1),2)(b);prune(S2,{'7b':two['7b'],'7c':two['7c']},2)(b)}));
 await assertFails(api.deleteDoc(d(A,'attendance/2026-11-18_7b')));await assertFails(api.deleteDoc(d(as('teacher'),'attendance/2026-11-18_7a')));await assertSucceeds(api.deleteDoc(d(A,'attendance/2026-11-18_7a')));
 console.log('PASS Rules: no partial delete, no change to a classmate row, School Admin of the same school only, Term Lock respected');
}finally{await env.cleanup()}
