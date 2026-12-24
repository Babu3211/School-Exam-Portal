// School Admin: delete one student together with everything that belongs to that student
// (marks, attendance, assessment, subject links, Result Code and online Grade Sheets).
// Firestore Rules are the authority: a dependent record can be changed only after the student
// document is gone, and in a shared class record only that student's row can be taken out.
import {validateSchoolId} from './school-paths.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {restampElectiveRosters} from './elective-roster-manifest.mjs';
import {resultCodesRef,withdrawStudentsOnlineResult} from './online-result-publish.mjs?v=3';
import {nepalGregorianDate} from './nepal-date.mjs';
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
// Records that hold one student each and name the student in `studentId`.
export const STUDENT_RECORDS=Object.freeze(['marks','component_marks','attendance','attendance_notes','subject_assignments','cdc_observations','cdc_serofero_indicators','certificates']);
const TERMS=['weekly','monthly','1st','2nd','3rd','final'];
const FIRST_DAY='2026-04-14'; // 2083-01-01 BS; V47 subject attendance starts in this year.
const SHARED_BATCH=20,RECORD_BATCH=400,PARALLEL=20;
async function pool(items,fn){
 const out=[];let next=0;
 await Promise.all(Array.from({length:Math.min(PARALLEL,items.length)},async()=>{while(next<items.length){const i=next++;out[i]=await fn(items[i])}}));
 return out;
}
const chunks=(list,size)=>Array.from({length:Math.ceil(list.length/size)},(_,i)=>list.slice(i*size,(i+1)*size));
export function datesBetween(first,last){
 const out=[];
 for(let t=Date.parse(first+'T00:00:00Z');t<=Date.parse(last+'T00:00:00Z');t+=86400000)out.push(new Date(t).toISOString().slice(0,10));
 return out;
}
// The same rows without this student, or null when the student is not in them.
export function withoutStudent(draft,studentId){
 const rows=draft?.entries;let entries;
 if(Array.isArray(rows)){if(!rows.some(r=>r?.studentId===studentId))return null;entries=rows.filter(r=>r?.studentId!==studentId)}
 else if(rows&&typeof rows==='object'){if(!Object.hasOwn(rows,studentId))return null;entries={...rows};delete entries[studentId]}
 else return null;
 return {entries,rosterCount:Array.isArray(entries)?entries.length:Object.keys(entries).length};
}
function context({db,api,auth,actor,schoolId,check=()=>{}}){
 validateSchoolId(schoolId);
 const uid=auth?.currentUser?.uid;
 const verify=()=>{check();if(!idOk(uid)||auth.currentUser?.uid!==uid||actor?.uid!==uid||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)throw Error('School Admin permission changed')};
 verify();
 const ref=(...p)=>api.doc(db,'schools',schoolId,...p),col=(...p)=>api.collection(db,'schools',schoolId,...p);
 const one=async r=>{const s=await api.getDocFromServer(r);verify();return s.exists()?s.data():null};
 const list=async q=>{const s=await api.getDocsFromServer(q);verify();return s.docs};
 return {db,api,auth,actor,schoolId,uid,verify,ref,col,one,list,check};
}
const classScope=async(c,classId)=>{
 const [school,subjects,members]=await Promise.all([c.one(c.ref()),c.list(c.api.query(c.col('subjects'),c.api.where('class','==',classId))),c.list(c.col('members'))]);
 // Rules open the saved ledgers only in a school that uses them; elsewhere there is nothing to read.
 const ledgers=(school?.rosterManifestMode??'legacy')==='ready'&&school?.sparkReviewedClassSavesEnabled===true;
 return {ledgers,subjects:subjects.map(d=>({...d.data(),id:d.id})),uids:members.map(d=>d.id)};
};
const studentRecords=async(c,studentId)=>{
 const found=await Promise.all(STUDENT_RECORDS.map(name=>c.list(c.api.query(c.col(name),c.api.where('schoolId','==',c.schoolId),c.api.where('studentId','==',studentId)))));
 return Object.fromEntries(STUDENT_RECORDS.map((name,i)=>[name,found[i]]));
};
const sharedIds=scope=>scope.subjects.flatMap(s=>TERMS.map(t=>s.class+'_'+s.id+'_'+t));
// What will go, for the Admin to read before confirming. Reads only.
export async function reviewStudentDelete({studentId,classId,...args}){
 const c=context(args);
 if(!idOk(studentId)||!validSchoolClass(classId))throw Error('Verified student required');
 const student=await c.one(c.ref('students',studentId));
 if(student?.schoolId!==c.schoolId||student.class!==classId)throw Error('Student details changed; reload before editing');
 const scope=await classScope(c,classId),records=await studentRecords(c,studentId);
 const saves=(await sharedWith(c,studentId,scope)).filter(([[name]])=>name===SHARED[0]);
 return Object.freeze({name:student.name,counts:Object.freeze({marks:records.marks.length+records.component_marks.length+saves.length,attendance:records.attendance.length,cdc:records.cdc_observations.length+records.cdc_serofero_indicators.length,certificates:records.certificates.length})});
}
// Offline first: a parent must not keep opening a Grade Sheet of a deleted student.
async function withdrawOnline(c,classId,studentId){
 if(!/^(?:[1-9]|1[0-2])$/.test(classId))return;
 const catalog=await c.one(c.ref('released_exam_catalog','current'));
 for(const exam of (catalog?.exams??[]).filter(e=>e?.classId===classId&&catalog.versions?.[e.id])){
  await withdrawStudentsOnlineResult({db:c.db,api:c.api,auth:c.auth,actor:c.actor,schoolId:c.schoolId,year:exam.year,classId,term:exam.id.slice((exam.year+'_'+classId+'_').length),studentIds:[studentId],check:c.verify});
 }
}
// Saved class ledgers and Admin Drafts that hold a row of this student.
const SHARED=['spark_reviewed_class_saves','class_mark_drafts'];
const prunedShared=(name,data,studentId)=>{
 const saved=name===SHARED[0],next=withoutStudent(saved?data?.draft:data,studentId);
 return next&&(saved?{'draft.entries':next.entries,'draft.rosterCount':next.rosterCount}:next);
};
async function sharedWith(c,studentId,scope){
 const places=sharedIds(scope).flatMap(id=>SHARED.filter(name=>name!==SHARED[0]||scope.ledgers).map(name=>[name,id]));
 const found=await pool(places,async([name,id])=>prunedShared(name,await c.one(c.ref(name,id)),studentId));
 return places.map((at,i)=>[at,found[i]]).filter(([,next])=>next);
}
// One commit: student, class list, every saved class ledger and Draft. All or nothing, so the
// class never shows marks for a student who is no longer in it (or the reverse).
async function removeFromClass(c,classId,studentId,scope){
 const {api,db,ref}=c;
 // Looked up first: Rules also check every record that a transaction reads but does not change,
 // and one commit may read only 20 other documents for its checks.
 const places=(await sharedWith(c,studentId,scope)).map(([at])=>at);
 return api.runTransaction(db,async tx=>{
  c.verify();
  const get=async r=>{const s=await tx.get(r);return s.exists()?s.data():null};
  const [school,student,roster,codes]=await Promise.all([ref(),ref('students',studentId),ref('class_roster_manifests',classId),...(/^(?:[1-9]|1[0-2])$/.test(classId)?[resultCodesRef(api,db,c.schoolId,classId)]:[])].map(get));
  if(school?.id!==c.schoolId||school.active!==true)throw Error('School is no longer active');
  if(school.academicWriteFrozen!==undefined&&school.academicWriteFrozen!==false)throw Error('Academic writes frozen');
  if(student?.schoolId!==c.schoolId||student.class!==classId)throw Error('Student details changed; reload before editing');
  const ready=(school.rosterManifestMode??'legacy')==='ready';
  const shared=await Promise.all(places.map(async([name,id])=>[ref(name,id),prunedShared(name,await get(ref(name,id)),studentId)]));
  c.verify();
  let from=null,to=null;
  if(ready&&roster?.ids?.includes(studentId)){
   if(roster.schoolId!==c.schoolId||roster.classId!==classId||!Number.isSafeInteger(roster.version))throw Error('Verified roster manifest missing, invalid or full');
   from=roster.version;to=from+1;
   const next={version:to,ids:roster.ids.filter(id=>id!==studentId),lastRemoved:studentId};
   if(Object.hasOwn(roster,'names')){next.names={...roster.names};delete next.names[studentId]}
   tx.update(ref('class_roster_manifests',classId),next);
  }
  tx.delete(ref('students',studentId));
  tx.set(ref('student_delete_pending',studentId),{schoolId:c.schoolId,studentId,classId,rosterFrom:from??0,startedBy:c.uid,startedAt:api.serverTimestamp()});
  for(const [r,next] of shared)if(next)tx.update(r,next);
  if(typeof codes?.codes?.[studentId]==='string'){
   const left={...codes.codes};delete left[studentId];
   tx.set(resultCodesRef(api,db,c.schoolId,classId),{schoolId:c.schoolId,classId,codes:left,updatedBy:c.uid,updatedAt:api.serverTimestamp()});
  }
  return {from,to};
 },{maxAttempts:2});
}
// Days on which a class used Subject Attendance; kept for the page visit so that deleting
// several students of one class does not read the calendar again.
const usedDays=new Map();
async function subjectAttendanceDays(c,classId,subjectId){
 const key=[c.schoolId,classId,subjectId].join('/');
 if(!usedDays.has(key)){
  const days=datesBetween(FIRST_DAY,nepalGregorianDate());
  const used=await pool(days,async d=>(await c.list(c.api.query(c.col('subject_attendance',classId,'subjects',subjectId,'days',d,'students'),c.api.limit(1)))).length>0);
  usedDays.set(key,days.filter((_,i)=>used[i]));
 }
 return usedDays.get(key);
}
// Everything after the first commit. Safe to run again: it only looks for what is still there.
async function finish(c,{studentId,classId,rosterFrom},scope,onProgress){
 const {api,db,ref,col}=c;
 const commit=async(list,size,add)=>{for(const part of chunks(list,size)){c.verify();const b=api.writeBatch(db);for(const x of part)add(b,x);await b.commit()}};
 if(['9','10','11','12'].includes(classId)){
  onProgress('ऐच्छिक विषयको सूची मिलाइँदैछ…');
  await restampElectiveRosters({db,api,auth:c.auth,actor:c.actor,schoolId:c.schoolId,classId,fromVersion:rosterFrom,removedId:studentId,check:c.verify});
 }
 onProgress('अङ्कका पुराना प्रति र Draft हटाइँदैछ…');
 // Also a class saved in the same moment as the first commit.
 const rows=(await sharedWith(c,studentId,scope)).map(([at,next])=>[ref(...at),next]);
 for(const docs of await pool(sharedIds(scope),id=>c.list(col('class_mark_draft_reviews',id,'revisions'))))for(const d of docs){const next=withoutStudent(d.data().draft,studentId);if(next)rows.push([d.ref,{'draft.entries':next.entries,'draft.rosterCount':next.rosterCount}])}
 for(const docs of await pool(scope.uids,uid=>c.list(api.query(col('teacher_mark_drafts',uid,'class_drafts'),api.where('classId','==',classId)))))for(const d of docs){const next=withoutStudent(d.data(),studentId);if(next)rows.push([d.ref,next])}
 await commit(rows,SHARED_BATCH,(b,[r,next])=>b.update(r,next));
 onProgress('हाजिरी र मूल्याङ्कन हटाइँदैछ…');
 const own=Object.values(await studentRecords(c,studentId)).flat().map(d=>d.ref);
 if(/^[1-5]$/.test(classId)){
  const places=scope.uids.flatMap(uid=>scope.subjects.flatMap(s=>['teacher_assessment_drafts','admin_assessment_drafts'].map(name=>[name,uid,'classes',classId,'subjects',s.id,'students',studentId,'themes'])));
  for(const docs of await pool(places,p=>c.list(col(...p))))own.push(...docs.map(d=>d.ref));
 }
 for(const s of scope.subjects)for(const day of await subjectAttendanceDays(c,classId,s.id)){
  const r=ref('subject_attendance',classId,'subjects',s.id,'days',day,'students',studentId);
  if(await c.one(r))own.push(r);
 }
 await commit(own,RECORD_BATCH,(b,r)=>b.delete(r));
 c.verify();await api.deleteDoc(ref('student_delete_pending',studentId));c.verify();
 return own.length+rows.length;
}
export async function deleteStudent({studentId,classId,onProgress=()=>{},...args}){
 const c=context(args);
 if(!idOk(studentId)||!validSchoolClass(classId))throw Error('Verified student required');
 const scope=await classScope(c,classId);
 onProgress('Online Result बाट हटाइँदैछ…');
 await withdrawOnline(c,classId,studentId);
 onProgress('कक्षाको सूची र अङ्कबाट हटाइँदैछ…');
 const {from}=await removeFromClass(c,classId,studentId,scope);
 try{await finish(c,{studentId,classId,rosterFrom:from??0},scope,onProgress)}
 catch(e){throw Object.assign(Error('विद्यार्थी हटाइयो, तर केही पुराना अभिलेख बाँकी छन्। "बाँकी अभिलेख हटाउनुहोस्" थिच्नुहोस्।'),{code:'smss/student-delete-unfinished',cause:e})}
}
// Deletes that were cut off (network, closed page) can be completed from any device.
export async function unfinishedStudentDeletes(args){
 const c=context(args);
 return (await c.list(c.col('student_delete_pending'))).map(d=>d.data()).filter(d=>d.schoolId===c.schoolId&&idOk(d.studentId)&&validSchoolClass(d.classId));
}
export async function finishStudentDelete({pending,onProgress=()=>{},...args}){
 const c=context(args);
 await finish(c,pending,await classScope(c,pending.classId),onProgress);
}
