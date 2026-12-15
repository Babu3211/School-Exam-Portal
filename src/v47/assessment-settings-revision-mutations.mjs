// Trusted-server mutation candidate, not a browser or production write API.
// One shared class/subject Settings record governs every term. Any safe full-marks
// correction must validate and revision-bump every dependent term Draft atomically.
import {planAssessmentSettingsRevision} from '../../v47/academic-dependency-review.mjs';
import {verifyStoredCompleteClassDraft} from '../../v47/restore-complete-class-draft.mjs';
import {verifyStoredTeacherClassDraft} from '../../v47/teacher-class-draft.mjs';
import {sameMarkJson} from '../../v47/mark-json-equality.mjs';
import {completeClassDraftId} from '../../v47/complete-class-draft-document.mjs';
const terms=new Set(['weekly','monthly','1st','2nd','3rd','final']);
export function buildAssessmentSettingsRevisionMutations({schoolId,classId,subjectId,examId,expected,components,records,confirmation}){
 const id=classId+'_'+subjectId;
 if(confirmation!=='UPDATE SETTINGS '+schoolId+'/'+id)throw Error('Explicit shared Subject Settings revision confirmation required');
 const plan=planAssessmentSettingsRevision({schoolId,classId,subjectId,examId,expected,components,records});
 const prefix='schools/'+schoolId+'/';
 const result=mutations=>({schoolId,settingsId:id,mutations,inventoryComplete:false,writeAuthorized:false,publicationAllowed:false});
 if(!plan.changed)return result([]);
 const source=records.find(r=>r.path===prefix+'subjects/'+subjectId)?.data;
 if(!source||source.schoolId!==schoolId||source.class!==classId||source.active!==true)throw Error('Verified active subject required');
 const mutations=[{path:prefix+'mark_settings/'+id,operation:'replace',data:plan.next}];
 const byPath=new Map(records.map(r=>[r.path,r.data]));
 for(const row of plan.rows){
  const p=row.path.split('/'),stored=byPath.get(row.path),teacher=p[2]==='teacher_mark_drafts';
  if(row.action!=='dependent_record_review'||!['class_mark_drafts','teacher_mark_drafts'].includes(p[2]))throw Error('Published, legacy or ambiguous dependencies require review; common Settings unchanged');
  if(stored?.schoolId!==schoolId||stored.classId!==classId||stored.subjectId!==subjectId||!terms.has(stored.examId))throw Error('Term-specific Draft identity required');
  const draftId=completeClassDraftId({classId,subjectId,examId:stored.examId});
  if(teacher?(p.length!==6||p[4]!=='class_drafts'||p[5]!==draftId||p[3]!==stored.updatedBy):(p.length!==4||p[3]!==draftId))throw Error('Draft scope mismatch');
  if(stored.settingsId!==id||!Array.isArray(stored.entries)||!Number.isSafeInteger(stored.revision)||stored.revision<1||stored.revision>=1000000000)throw Error('Invalid shared Settings pointer or Draft revision');
  if(!sameMarkJson(expected.components.map(c=>[c.key,c.name]),plan.next.components.map(c=>[c.key,c.name])))throw Error('Saved marks require unchanged component identity and order');
  const draftScope={schoolId,classId,subjectId,examId:stored.examId};
  const verify=(settings,draft)=>{
   const args={...draftScope,settings:{...settings,settingsId:id},expectedStudentIds:draft.entries.map(e=>e.studentId),stored:draft};
   return teacher?verifyStoredTeacherClassDraft({...args,actor:{uid:p[3],role:'teacher',schoolId,active:true}}):verifyStoredCompleteClassDraft(args);
  };
  verify(expected,stored);
  const revised={...stored,revision:stored.revision+1};
  verify(plan.next,revised);
  mutations.push({path:row.path,operation:'replace',data:revised});
 }
 if(mutations.length>400)throw Error('Atomic revision exceeds safe bound');
 return result(mutations);
}
