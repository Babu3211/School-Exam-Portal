// Full class, single atomic replay of original reviewed daily attendance saves.
import * as api from './firestore.mjs';
import {validateAttendance,verifyPriorDailyAttendance,saveReviewedSchoolAttendance} from '../v47/attendance-service.mjs';
import {saveAssignedTeacherAttendance,teacherAttendanceAssignmentId} from '../v47/teacher-attendance-service.mjs';
import {validateCompleteClassAttendance} from '../v47/class-attendance-completeness.mjs';
import {compactDraftRoster} from '../v47/draft-roster-source.mjs';
import {isActiveEnrolledStudent} from '../v47/student-enrollment-status.mjs';
import {fields,same,invalid,stale,denied,scopeOf,draftOf,replaySigner,multiStage,activeActor,priorReceipt,commitReceipt,originalError} from './offline-multi-replay.mjs';
const MODULE='class-attendance',SCHEMA='smss-v47-offline-class-attendance-basis-v1';
function selection(s){if(!fields(s,['classId','date']))throw invalid();try{validateAttendance({class:s.classId,date:s.date,present:true,studentId:'probe'});}catch{throw invalid();}return s;}
const root=s=>'schools/'+s.schoolId;
const target=(s,sel,id)=>root(s)+'/attendance/'+sel.date+'_'+id;
async function evidence(stage,scope,sel,actor,school){
 if(school.rosterManifestMode!=='ready'||school.academicWriteFrozen!==undefined&&school.academicWriteFrozen!==false)throw denied();
 const base=root(scope);
 if(actor.role==='teacher'){
  const a=await stage.read(base+'/teacher_assignments/'+teacherAttendanceAssignmentId({...scope,classId:sel.classId}));
  if(a?.uid!==scope.uid||a.schoolId!==scope.schoolId||a.classId!==sel.classId||a.subjectId!=='attendance'||a.active!==true)throw denied();
 }
 const manifest=await stage.read(base+'/class_roster_manifests/'+sel.classId);
 let roster;try{roster=compactDraftRoster({exists:()=>manifest!==null,data:()=>manifest},scope.schoolId,sel.classId);}catch{throw stale();}
 const previous=[];
 for(const id of roster.studentIds){
  const [student,prior]=await Promise.all([stage.read(base+'/students/'+id),stage.read(target(scope,sel,id))]);
  const entry={studentId:id,date:sel.date,class:sel.classId,present:true};
  if(student?.schoolId!==scope.schoolId||student.class!==sel.classId||!isActiveEnrolledStudent(student))throw stale();
  try{verifyPriorDailyAttendance({exists:()=>prior!==null,data:()=>prior},entry,scope.schoolId,undefined);}catch{throw stale();}
  previous.push({studentId:id,present:prior?.present??null});
 }
 return {versions:stage.versions(),role:actor.role,studentIds:roster.studentIds,previous};
}
export function createExperimentalClassAttendanceReplay(options){
 const cfg=replaySigner(options,SCHEMA),{storage,rules,now}=cfg;
 async function classAttendanceBasis(user,request){
  if(!fields(request,['scope','selection']))throw invalid();
  const scope=scopeOf(request.scope),sel=selection(request.selection);cfg.owner(user,scope);
  return storage.transaction(true,async tx=>{
   const stage=multiStage({rules,tx,now,user}),{school,actor}=await activeActor(stage,scope,['school_admin','teacher']);
   return cfg.issue(scope,sel,await evidence(stage,scope,sel,actor,school));
  });
 }
 async function replayClassAttendance(user,draft){
  const digest=draftOf(draft,MODULE);
  if(!fields(draft.payload,['selection','entries','confirmed'])||draft.payload.confirmed!==true||!Array.isArray(draft.payload.entries))throw invalid();
  const scope=scopeOf(draft.scope),sel=selection(draft.payload.selection);cfg.owner(user,scope);
  const basis=cfg.verify(draft.basis,scope,sel);
  if(!Array.isArray(basis.evidence.studentIds))throw invalid();
  return storage.transaction(false,async tx=>{
   const stage=multiStage({rules,tx,now,user,targets:basis.evidence.studentIds.map(id=>target(scope,sel,id))}),{school,actor}=await activeActor(stage,scope,['school_admin','teacher']);
   if(actor.role!==basis.evidence.role)throw denied();
   // Authorization for returning a receipt includes the current assignment.
   if(actor.role==='teacher'){
    const a=await stage.read(root(scope)+'/teacher_assignments/'+teacherAttendanceAssignmentId({...scope,classId:sel.classId}));
    if(a?.active!==true||a.uid!==scope.uid||a.schoolId!==scope.schoolId||a.classId!==sel.classId||a.subjectId!=='attendance')throw denied();
   }
   const old=await priorReceipt(tx,draft,digest);if(old)return old;
   const e=await evidence(stage,scope,sel,actor,school);cfg.fresh(basis,e);
   let rows;try{
    if(draft.payload.entries.some(x=>!fields(x,['studentId','class','date','present'])))throw invalid();
    rows=validateCompleteClassAttendance({schoolId:scope.schoolId,classId:sel.classId,date:sel.date,expectedStudentIds:e.studentIds,entries:draft.payload.entries}).entries.sort((a,b)=>a.studentId<b.studentId?-1:a.studentId>b.studentId?1:0);
   }catch{throw invalid();}
   let changed=0;
   for(let i=0;i<rows.length;i++){
    const input=rows[i],expectedPresent=e.previous[i].present;
    const args={db:stage.db,api,actor,schoolId:scope.schoolId,input,expectedPresent,assertSession:()=>{cfg.owner(user,scope);}};
    try{await (actor.role==='teacher'?saveAssignedTeacherAttendance:saveReviewedSchoolAttendance)(args);}catch(error){originalError(error);}
    if(!same(await stage.read(target(scope,sel,input.studentId)),{...input,schoolId:scope.schoolId}))throw stale();
    changed+=Number(expectedPresent!==input.present);
   }
   if(stage.staged.size!==changed)throw stale();
   return commitReceipt(tx,stage,draft,digest,now,{atomic:true,count:rows.length,changed});
  });
 }
 return {classAttendanceBasis,replayClassAttendance};
}
