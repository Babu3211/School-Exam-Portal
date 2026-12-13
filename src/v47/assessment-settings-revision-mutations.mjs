// Trusted-server mutation candidate, not a browser or production write API.
// Canonical private drafts may survive an FM correction ONLY if every stored
// mark is still valid. Published/legacy/ambiguous dependencies remain blocked.
import {planAssessmentSettingsRevision} from '../../v47/academic-dependency-review.mjs';
import {verifyStoredCompleteClassDraft} from '../../v47/restore-complete-class-draft.mjs';
import {verifyStoredTeacherClassDraft} from '../../v47/teacher-class-draft.mjs';
import {sameMarkJson} from '../../v47/mark-json-equality.mjs';
export function buildAssessmentSettingsRevisionMutations({schoolId,classId,subjectId,examId,expected,components,records,confirmation}){
 const id=classId+'_'+subjectId+'_'+examId;
 if(confirmation!=='UPDATE SETTINGS '+schoolId+'/'+id)throw Error('Explicit settings revision confirmation required');
 const plan=planAssessmentSettingsRevision({schoolId,classId,subjectId,examId,expected,components,records});
 const prefix='schools/'+schoolId+'/',scope={schoolId,classId,subjectId,examId};
 const result=mutations=>({schoolId,settingsId:id,mutations,inventoryComplete:false,writeAuthorized:false,publicationAllowed:false});
 if(!plan.changed)return result([]);
 const source=records.find(r=>r.path===prefix+'subjects/'+subjectId)?.data;
 if(!source||source.schoolId!==schoolId||source.class!==classId||source.active!==true)throw Error('Verified active subject required');
 const mutations=[{path:prefix+'mark_settings/'+id,operation:'replace',data:plan.next}];
 const byPath=new Map(records.map(r=>[r.path,r.data]));
 for(const row of plan.rows){
  const p=row.path.split('/'),stored=byPath.get(row.path),teacher=p[2]==='teacher_mark_drafts';
  if(row.action!=='dependent_record_review'||!['class_mark_drafts','teacher_mark_drafts'].includes(p[2]))throw Error('Published, legacy or other dependent records require review; settings unchanged');
  if(teacher?(p.length!==6||p[4]!=='class_drafts'||p[5]!==id||p[3]!==stored.updatedBy):(p.length!==4||p[3]!==id))throw Error('Draft scope mismatch');
  if(!Array.isArray(stored.entries)||!Number.isSafeInteger(stored.revision)||stored.revision<1||stored.revision>=1000000000)throw Error('Invalid draft revision');
  // Do not silently change component keys, order or interpretation when
  // marks exist. Full marks corrections may preserve existing values.
  if(!sameMarkJson(expected.components.map(c=>[c.key,c.name]),plan.next.components.map(c=>[c.key,c.name])))throw Error('Saved marks require unchanged component identity and order');
  const verify=(settings,draft)=>{
   const args={...scope,settings:{...settings,settingsId:id},expectedStudentIds:draft.entries.map(e=>e.studentId),stored:draft};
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
