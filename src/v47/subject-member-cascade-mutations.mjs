import {assertNoResidualDeleteReference} from './delete-residual-reference-guard.mjs';
import {planUnpublishedStagingSubjectDeletion} from './unpublished-staging-redaction.mjs';
import {reviewSubjectElectiveLinks} from '../../v47/subject-elective-dependency.mjs';
import {validateHistoricalPrivateReview} from './private-review-redaction.mjs';
import {isOwnedWorksheet} from './worksheet-cascade-identity.mjs';
// Server-side candidate only; incomplete inventory never authorizes writes.
// No client API, Firebase Auth removal, or live execution.
import {planSubjectCascadeReview,planMemberCascadeReview} from '../../v47/academic-dependency-review.mjs';
import {completeClassDraftId} from '../../v47/complete-class-draft-document.mjs';
const reject=()=>{throw Error('Unreviewed dependency; no mutation batch generated')};
const sharedKeys=['students','subjects','subjectIds','draft','names'];
const done=(scope,mutations)=>{
 if(mutations.length>10000)throw Error('Delete mutation set exceeds verified inventory bound');
 return {...scope,mutations,inventoryComplete:false,writeAuthorized:false,permanentDeletion:true};
};
export function buildSubjectCascadeMutations({schoolId,subjectId,classId,records,confirmation}){
 if(confirmation!=='DELETE SUBJECT '+schoolId+'/'+subjectId)throw Error('Explicit permanent deletion confirmation required');
 const plan=planSubjectCascadeReview({schoolId,subjectId,classId,records});
 const byPath=new Map(records.map(r=>[r.path,r.data]));
 const electiveLinks=new Map(reviewSubjectElectiveLinks({schoolId,classId,subjectId,records}).map(r=>[r.path,r.field]));
 const staging=planUnpublishedStagingSubjectDeletion({schoolId,classId,subjectId,records}),handled=new Set(staging.handledPaths);
 const mutations=[...staging.mutations];
 for(const row of plan.rows){
  if(handled.has(row.path))continue;
  const d=byPath.get(row.path),p=row.path.split('/'),c=p[2];
  if(row.action==='shared_record_rebuild'&&c==='students'){
   const field=electiveLinks.get(row.path);
   if(!field||p.length!==4||d.schoolId!==schoolId||d.class!==classId)reject();
   const next={...d};delete next[field];
   mutations.push({path:row.path,operation:'replace',data:next});continue;
  }
  if(row.action==='subject_record'){
   if(p.length!==4||p[3]!==subjectId)reject();
  }else if(row.action==='subject_owned_record_review'){
   if(d.subjectId!==subjectId||(d.classId??d.class??d.grade)!==classId||sharedKeys.some(k=>Object.hasOwn(d,k)))reject();
   if(c==='subject_attendance'){
    if(p.length!==10||p[3]!==classId||p[4]!=='subjects'||p[5]!==subjectId||p[6]!=='days'||p[7]!==d.date||p[8]!=='students'||p[9]!==d.studentId)reject();
   }else if(['teacher_assessment_drafts','admin_assessment_drafts'].includes(c)){
    if(!isOwnedWorksheet(row.path,d))reject();
   }else if(c==='primary_local_curricula'){
    if(p.length!==4||p[3]!==classId+'_'+subjectId||d.format!=='school-local-curriculum-v1')reject();
   }else if(c==='teacher_mark_drafts'){
    if(p.length!==6||p[4]!=='class_drafts'||p[5]!==completeClassDraftId(d)||p[3]!==d.updatedBy||d.settingsId!==p[5])reject();
   }else if(c==='mark_settings'||c==='class_mark_drafts'){
    if(p.length!==4||p[3]!==completeClassDraftId(d)||(c==='mark_settings'?d.id:d.settingsId)!==p[3])reject();
   }else if(!['marks','component_marks','subject_assignments','teacher_assignments','cdc_observations','cdc_serofero_indicators'].includes(c)||p.length!==4||Object.hasOwn(d,'entries'))reject();
  }else if(row.action==='immutable_history_review'&&c==='class_mark_draft_reviews'){
   const draft=validateHistoricalPrivateReview(row.path,d,schoolId);
   if(draft.subjectId!==subjectId||draft.classId!==classId)reject();
  }else reject();
  mutations.push({path:row.path,operation:'delete'});
 }
 assertNoResidualDeleteReference({schoolId,targetId:subjectId,records,mutations});
 return done({schoolId,subjectId,classId},mutations);
}
export function buildMemberCascadeMutations({schoolId,uid,actorUid,records,confirmation}){
 if(confirmation!=='DELETE ROLE '+schoolId+'/'+uid)throw Error('Explicit permanent deletion confirmation required');
 const plan=planMemberCascadeReview({schoolId,uid,actorUid,records});
 const byPath=new Map(records.map(r=>[r.path,r.data]));
 const mutations=[];
 for(const row of plan.rows){
  const d=byPath.get(row.path),p=row.path.split('/'),c=p[2];
  if(row.action==='membership_record'){
   if(p.length!==4||p[3]!==uid||d.uid!==uid)reject();
  }else if(row.action==='preserve_student_work'){
   // Preserve exact source. Verified handover/read path is required before live membership removal.
   if(c==='teacher_assessment_drafts'||c==='admin_assessment_drafts'){
    if(!isOwnedWorksheet(row.path,d)||d.teacherUid!==uid)reject();
   }else if(c==='teacher_mark_drafts'){
    if(p.length!==6||p[3]!==uid||p[4]!=='class_drafts'||p[5]!==completeClassDraftId(d)||d.updatedBy!==uid||d.settingsId!==p[5])reject();
   }else reject();
   continue;
  }else if(row.action==='shared_authorship_review'&&['marks','component_marks','attendance','subject_attendance','cdc_observations','cdc_serofero_indicators','class_mark_drafts','class_mark_draft_reviews','official_marks_publications','official_marks_audit','official_read_views','official_marks_pointers','marks_staging','public_results','public_result_lookup','public_result_exams','audit_logs','certificates'].includes(c)){
   // Historical authorship is not account ownership. Leave record unchanged.
   continue;
  }else if(row.action==='member_owned_record_review'){
   if(c==='teacher_assignments'){
    if(p.length!==4||d.uid!==uid||p[3]!==[schoolId,uid,d.classId,d.subjectId].join(':'))reject();
   }else if(c==='dashboard_activity'){
    if(p.length!==4||p[3]!==uid||d.uid!==uid)reject();
   }else if(c==='user_roles'){
    const legacyRoles=Array.isArray(d.roles)?d.roles:[];
    const validRole=Object.hasOwn(d,'role')?['teacher','viewer'].includes(d.role):
      legacyRoles.length>0&&legacyRoles.every(role=>['viewer','class_teacher','subject_teacher'].includes(role));
    if(p.length!==4||p[3]!==uid||d.uid!==uid||d.schoolId!==schoolId||typeof d.active!=='boolean'||!validRole)reject();
   }else reject();
  }else reject();
  mutations.push({path:row.path,operation:'delete'});
 }
 return done({schoolId,uid,globalAuthDeletionAuthorized:false,requiresStudentWorkHandover:plan.rows.some(r=>r.action==='preserve_student_work')},mutations);
}
