// Server-side candidate. Numeric subject defaults are NOT term settings.
// Preserve every existing term configuration and obtained mark. No live API.
import {validateSchoolSubject} from '../../v47/subject-validation.mjs';
import {validateSchoolId} from '../../v47/school-paths.mjs';
import {sameMarkJson} from '../../v47/mark-json-equality.mjs';
import {planSubjectCascadeReview} from '../../v47/academic-dependency-review.mjs';
const fields=['creditHour','theoryFullMarks','practicalFullMarks'];
export function buildSubjectSettingsRevisionMutations({schoolId,classId,subjectId,expected,values,records,confirmation}){
 validateSchoolId(schoolId);
 if(confirmation!=='UPDATE SUBJECT '+schoolId+'/'+subjectId)throw Error('Explicit subject settings confirmation required');
 if(!values||Object.keys(values).sort().join(',')!==[...fields].sort().join(','))throw Error('All three numeric settings required');
 const scope={schoolId,classId,subjectId,records};
 const plan=planSubjectCascadeReview(scope);
 const path='schools/'+schoolId+'/subjects/'+subjectId;
 const current=records.find(r=>r.path===path)?.data;
 if(!current||current.active!==true||!sameMarkJson(current,expected))throw Error('Subject settings changed; reload');
 const normalized=validateSchoolSubject({id:subjectId,class:classId,name:current.name,...values});
 const patch=Object.fromEntries(fields.map(k=>[k,normalized[k]]));
 if(patch.theoryFullMarks>100000||patch.practicalFullMarks>100000)throw Error('Full marks exceed safe limit');
 const result=mutations=>({schoolId,subjectId,mutations,inventoryComplete:false,writeAuthorized:false,publicationAllowed:false});
 if(fields.every(k=>current[k]===patch[k]))return result([]);
 // Credit hours enter grade/GPA calculations even when term components
 // are immutable. Do not reinterpret already published or historical
 // results, or guess the format of a migrated record.
 const byPath=new Map(records.map(r=>[r.path,r.data]));
 for(const row of plan.rows){
  if(row.path===path)continue;
  const collection=row.path.split('/')[2],d=byPath.get(row.path);
  if(row.action!=='subject_owned_record_review')throw Error('Historical or ambiguous subject dependencies require review');
  if(['mark_settings','teacher_assignments','subject_assignments','subject_attendance','teacher_assessment_drafts','primary_local_curricula','class_mark_drafts','teacher_mark_drafts'].includes(collection))continue;
  if(collection==='marks'){
   // Legacy raw TH/PR rows use catalogue defaults; do not change their
   // interpretation. Even a numerically valid mark is not sufficient.
   if(current.theoryFullMarks!==patch.theoryFullMarks||current.practicalFullMarks!==patch.practicalFullMarks||current.creditHour!==patch.creditHour)throw Error('Legacy marks require separate settings correction');
  }else throw Error('Unreviewed subject history requires separate correction');
 }
 return result([{path,operation:'replace',data:{...current,...patch}}]);
}
