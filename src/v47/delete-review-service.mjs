import {buildExamCascadeMutations} from './staff-exam-cascade-mutations.mjs';
import {buildStaffDepartureMutations} from './staff-departure-mutations.mjs';
// Trusted read-only preview: returns identity and impact counts only.
// No raw school records, mutation payloads or executable deletion tokens.
import {createHash} from 'node:crypto';
import {readDeleteInventory} from './delete-inventory-reader.mjs';
import {planStudentCascadeReview,planSubjectCascadeReview,planMemberCascadeReview} from '../../v47/academic-dependency-review.mjs';
import {buildStudentCascadeMutations} from './student-cascade-mutations.mjs';
import {buildSubjectCascadeMutations,buildMemberCascadeMutations} from './subject-member-cascade-mutations.mjs';
import {validateSchoolId} from '../../v47/school-paths.mjs';
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const kinds={student:'students',subject:'subjects',role:'members',staff:'staff',exam:'exams'};
export async function previewPermanentDelete({auth,firestore,idToken,schoolId,kind,targetId,maxDocuments=2000,assertCurrent=()=>{},deleteExecutionEnabled=false}){
 validateSchoolId(schoolId);
 if(!Object.hasOwn(kinds,kind)||!safe(targetId))throw Error('Invalid deletion target');
 const inventory=await readDeleteInventory({auth,firestore,idToken,schoolId,maxDocuments,assertCurrent});
 assertCurrent();
 const targetPath='schools/'+schoolId+'/'+kinds[kind]+'/'+targetId;
 const target=inventory.records.find(r=>r.path===targetPath)?.data;
 if(!target)throw Error('Verified target not found');
 const scope={schoolId,records:inventory.records};
 const classId=['student','subject'].includes(kind)?target.class:null;
 const args=kind==='student'?{...scope,studentId:targetId,classId}:kind==='subject'?{...scope,subjectId:targetId,classId}:{...scope,uid:targetId,actorUid:inventory.actorUid};
 const planner=kind==='student'?planStudentCascadeReview:kind==='subject'?planSubjectCascadeReview:planMemberCascadeReview;
 const builder=kind==='student'?buildStudentCascadeMutations:kind==='subject'?buildSubjectCascadeMutations:buildMemberCascadeMutations;
 const extended=kind==='staff'||kind==='exam';
 const plan=extended?null:planner(args);
 const blockers=inventory.blockers.map(b=>({type:b.type,collection:b.collection}));
 const schoolSnap=await firestore.doc('schools/'+schoolId).get();
 const schoolFrozen=schoolSnap.exists&&schoolSnap.data()?.id===schoolId&&schoolSnap.data()?.active===true&&schoolSnap.data()?.academicWriteFrozen===true;
 if(!schoolFrozen)blockers.push({type:'trusted_write_freeze_not_verified'});
 // Finance data is never read by this service. Role and account operations
 // cannot bypass finance or multi-school review. Academic operations also
 // remain blocked when unreviewed collections exist.
 let candidateCounts=null,requiresStaffHandover=false;
 let counts=plan?.counts??{[kind==='staff'?'staff_record':'exam_record']:1};
 try{
  const confirmation=(kind==='student'?'DELETE ':kind==='subject'?'DELETE SUBJECT ':'DELETE ROLE ')+schoolId+'/'+targetId;
  const candidate=kind==='staff'?buildStaffDepartureMutations({...scope,actorUid:inventory.actorUid,staffId:targetId,confirmation:'DELETE STAFF '+schoolId+'/'+targetId}):kind==='exam'?buildExamCascadeMutations({...scope,term:targetId,confirmation:'DELETE EXAM '+schoolId+'/'+targetId}):builder({...args,confirmation});
  if(extended)counts={...counts,dependent_record_review:candidate.mutations.length-1};
  if(kind==='staff')requiresStaffHandover=candidate.requiresStudentWorkHandover===true;
  candidateCounts={delete:candidate.mutations.filter(m=>m.operation==='delete').length,replace:candidate.mutations.filter(m=>m.operation==='replace').length};
 }catch{blockers.push({type:'unreviewed_mutation_dependencies'});}
 if(deleteExecutionEnabled!==true)blockers.push({type:'production_delete_not_enabled'});
 if(kind==='role'){
  blockers.push({type:'cross_school_auth_review_required'});
  if(plan.rows.some(r=>r.action==='preserve_student_work'))blockers.push({type:'teacher_student_work_handover_required'});
 }
 if(kind==='staff'){
  blockers.push({type:'staff_finance_identity_review_required'});
  if(requiresStaffHandover)blockers.push({type:'teacher_student_work_handover_required'});
 }
 const fingerprint=createHash('sha256').update(JSON.stringify([inventory.inventoryFingerprint,kind,targetId,classId])).digest('hex');
 assertCurrent();
 return {format:'smss-v47-delete-review-v1',schoolId,kind,targetId,classId,
  targetLabel:kind==='role'?target.role:kind==='staff'&&typeof target.nameEnglish==='string'?target.nameEnglish:typeof target.name==='string'?target.name:targetId,
  counts,candidateCounts,blockers,reviewFingerprint:fingerprint,
  documentVisits:inventory.documentVisits,inventoryComplete:false,writeAuthorized:false,permanentDeletion:true};
}
