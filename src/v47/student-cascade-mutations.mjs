import {assertNoResidualDeleteReference} from './delete-residual-reference-guard.mjs';
import {planUnpublishedStagingStudentRedaction} from './unpublished-staging-redaction.mjs';
import {redactStudentFromHistoricalPrivateReview} from './private-review-redaction.mjs';
import {isOwnedWorksheet} from './worksheet-cascade-identity.mjs';
// Candidate server-side transformation, not a production execution API.
// Only recognized schemas are transformed. The caller still needs a
// complete trusted inventory, transaction, authorization and release approval.
import {planStudentCascadeReview} from '../../v47/academic-dependency-review.mjs';
import {materializeDisplayRoster} from '../../v47/display-roster-candidate.mjs';
import {verifyStoredCompleteClassDraft} from '../../v47/restore-complete-class-draft.mjs';
import {verifyStoredTeacherClassDraft} from '../../v47/teacher-class-draft.mjs';
import {completeClassDraftId} from '../../v47/complete-class-draft-document.mjs';
import {validSchoolClass} from '../../v47/class-catalog.mjs';
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const exact=(d,keys)=>Object.keys(d).sort().join(',')===[...keys].sort().join(',');
const increment=v=>{if(!Number.isSafeInteger(v)||v<1||v>=1000000001)throw Error('Invalid or exhausted revision');return v+1};
const reject=()=>{throw Error('Unreviewed shared record; no mutation batch generated')};
export function buildStudentCascadeMutations({schoolId,studentId,classId,records,confirmation}){
 if(confirmation!=='DELETE '+schoolId+'/'+studentId)throw Error('Explicit permanent deletion confirmation required');
 const plan=planStudentCascadeReview({schoolId,studentId,classId,records});
 const byPath=new Map(records.map(r=>[r.path,r.data])),prefix='schools/'+schoolId+'/';
 const staging=planUnpublishedStagingStudentRedaction({schoolId,studentId,records});
 const handledStaging=new Set(staging.handledPaths);
 const mutations=[...staging.mutations];
 for(const row of plan.rows){
  if(handledStaging.has(row.path))continue;
  const d=byPath.get(row.path),p=row.path.split('/'),c=p[2];
  if(row.action==='student_record'){
   if(p.length!==4||p[3]!==studentId)reject();
   mutations.push({path:row.path,operation:'delete'});continue;
  }
  if(row.action==='individual_record_review'){
   if(d.studentId!==studentId)reject();
   if(c==='subject_attendance'){
    if(p.length!==10||p[4]!=='subjects'||p[6]!=='days'||p[8]!=='students'||p[9]!==studentId||d.classId!==p[3]||d.subjectId!==p[5]||d.date!==p[7])reject();
   }else if(['teacher_assessment_drafts','admin_assessment_drafts'].includes(c)){if(!isOwnedWorksheet(row.path,d))reject();}
   else if(p.length!==4)reject();
   // Do not touch a shared row merely because it contains studentId.
   if(['entries','students','studentIds','names','draft','rosterCount'].some(k=>Object.hasOwn(d,k)))reject();
   mutations.push({path:row.path,operation:'delete'});continue;
  }
  if(row.action==='immutable_history_review'&&c==='class_mark_draft_reviews'){
   mutations.push(redactStudentFromHistoricalPrivateReview({path:row.path,review:d,schoolId,studentId}));continue;
  }
  if(row.action!=='shared_record_rebuild')reject();
  if(c==='class_roster_manifests'){
   if(p.length!==4||p[3]!==classId||d.classId!==classId||!Array.isArray(d.ids)||!d.ids.includes(studentId)||d.ids.some(id=>!safe(id))||new Set(d.ids).size!==d.ids.length||d.ids.some((id,i)=>i>0&&id<=d.ids[i-1]))reject();
   if(Object.keys(d).some(k=>!['schoolId','classId','version','ids','names','lastAdded','lastRenamed'].includes(k)))reject();
   if(Object.hasOwn(d,'names'))materializeDisplayRoster({schoolId,classId,manifest:d,expectedIds:d.ids,expectedVersion:d.version});
   const ids=d.ids.filter(id=>id!==studentId),next={...d,ids,version:increment(d.version)};
   if(Object.hasOwn(d,'names')){next.names={...d.names};delete next.names[studentId];}
   for(const key of ['lastAdded','lastRenamed'])if(next[key]===studentId)delete next[key];
   if(next.names&&ids.length)materializeDisplayRoster({schoolId,classId,manifest:next,expectedIds:ids,expectedVersion:next.version});
   mutations.push({path:row.path,operation:'replace',data:next});continue;
  }
  if(c==='class_mark_drafts'||c==='teacher_mark_drafts'){
   if(!validSchoolClass(d.classId)||!Array.isArray(d.entries)||d.entries.length!==d.rosterCount||new Set(d.entries.map(e=>e.studentId)).size!==d.entries.length)reject();
   const id=completeClassDraftId(d),teacher=c==='teacher_mark_drafts',uid=teacher?p[3]:null;
   if(teacher?(p.length!==6||p[4]!=='class_drafts'||p[5]!==id||d.updatedBy!==uid):(p.length!==4||p[3]!==id))reject();
   const settingsId=d.classId+'_'+d.subjectId,settings=byPath.get(prefix+'mark_settings/'+settingsId);
   if(!settings||settings.id!==settingsId)reject();
   const verify=stored=>{
    const scope={schoolId,classId:d.classId,subjectId:d.subjectId,examId:d.examId,settings:{...settings,settingsId},expectedStudentIds:stored.entries.map(e=>e.studentId),stored};
    return teacher?verifyStoredTeacherClassDraft({...scope,actor:{uid,role:'teacher',schoolId,active:true}}):verifyStoredCompleteClassDraft(scope);
   };
   verify(d);
   const entries=d.entries.filter(e=>e.studentId!==studentId);
   if(entries.length!==d.entries.length-1)reject();
   if(entries.length===0){mutations.push({path:row.path,operation:'delete'});continue;}
   const next={...d,entries,rosterCount:entries.length,revision:increment(d.revision)};
   // Original author and timestamp are preserved; a future trusted executor
   // must write a separate non-personal maintenance receipt.
   verify(next);
   mutations.push({path:row.path,operation:'replace',data:next});continue;
  }
  // Unknown batch attendance/CDC schema must never be guessed.
  reject();
 }
 if(mutations.length>400)throw Error('Atomic mutation batch exceeds safe bound');
 assertNoResidualDeleteReference({schoolId,targetId:studentId,records,mutations});
 return {schoolId,studentId,mutations,inventoryComplete:false,writeAuthorized:false,permanentDeletion:true};
}
