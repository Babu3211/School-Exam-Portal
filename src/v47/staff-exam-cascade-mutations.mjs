import {planUnpublishedStagingExamDeletion} from './unpublished-staging-redaction.mjs';
// Trusted maintenance candidates only. Never read or change finance records,
// never delete a Firebase Auth identity, never activate a production endpoint.
import {validateSchoolId} from '../../v47/school-paths.mjs';
import {validateExamTerm} from '../../v47/term-catalog.mjs';
import {completeClassDraftId} from '../../v47/complete-class-draft-document.mjs';
import {validateHistoricalPrivateReview} from './private-review-redaction.mjs';
import {validSchoolClass} from '../../v47/class-catalog.mjs';
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const exact=(d,k)=>Object.keys(d).sort().join(',')===[...k].sort().join(',');
const blocked=()=>{throw Error('Unreviewed or shared dependency; no mutation batch generated')};
const finish=(schoolId,mutations)=>{
 if(mutations.length>400)throw Error('Atomic mutation batch exceeds safe bound');
 return {schoolId,mutations,permanentDeletion:true,inventoryComplete:false,writeAuthorized:false,publicationAllowed:false};
};
function inventory(schoolId,records){
 validateSchoolId(schoolId);
 if(!Array.isArray(records)||records.length>10000)blocked();
 const seen=new Set();
 return records.map(r=>{
  const p=typeof r?.path==='string'?r.path.split('/'):[];
  if(p[0]!=='schools'||p[1]!==schoolId||p.length<4||p.length%2||p.some(x=>!x)||seen.has(r.path)||!r.data||r.data.schoolId!==schoolId)throw Error('Foreign, duplicate or unverified dependency');
  seen.add(r.path);
  if(p[2].startsWith('accounting_'))throw Error('Finance inventory excluded; separate review required');
  return {...r,p,c:p[2]};
 });
}
export function buildStaffCascadeMutations({schoolId,staffId,records,confirmation}){
 if(!safe(staffId)||confirmation!=='DELETE STAFF '+schoolId+'/'+staffId)throw Error('Explicit staff deletion confirmation required');
 const all=inventory(schoolId,records),target='schools/'+schoolId+'/staff/'+staffId;
 const staff=all.find(r=>r.path===target)?.data;
 if(!staff)throw Error('Verified staff record required');
 if(['authUid','firebaseUid','userUid','uid'].some(k=>String(staff[k]??'').trim()))throw Error('Linked account and staff require separate identity review');
 // Academic records are historical evidence: retain them byte-for-byte even
 // when their author is a legacy staff ID rather than a Firebase UID.
 const academic=new Set(['marks','component_marks','attendance','subject_attendance','cdc_observations','cdc_serofero_indicators','class_mark_drafts','teacher_mark_drafts','teacher_assessment_drafts','admin_assessment_drafts','class_mark_draft_reviews','official_marks_publications','official_marks_audit','official_read_views','official_marks_pointers','marks_staging','public_results','public_result_lookup','public_result_exams','audit_logs','certificates']);
 const refs=new Set([staffId,...[staff.staffId,staff.employeeId,staff.email,staff.emailId].filter(v=>typeof v==='string'&&v.trim())]);
 const hasReference=v=>{
  if(typeof v==='string')return refs.has(v);
  if(Array.isArray(v))return v.some(hasReference);
  if(v&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))return Object.entries(v).some(([k,x])=>refs.has(k)||hasReference(x));
  return false;
 };
 const mutations=[{path:target,operation:'delete'}];
 for(const r of all){
  if(r.path===target||academic.has(r.c))continue;
  const isCurrentDuty=r.c==='teacher_assignments'&&r.data.schoolId===schoolId&&
    (r.data.staffId===staffId||r.data.employeeId===staffId||r.data.teacherId===staffId);
  if(isCurrentDuty){
   if(r.p.length!==4||!safe(r.data.classId??r.data.class)||!safe(r.data.subjectId))blocked();
   mutations.push({path:r.path,operation:'delete'});continue;
  }
  if(r.p.slice(3).some(x=>refs.has(x))||hasReference(r.data))blocked();
 }
 return {...finish(schoolId,mutations),staffId,requiresFinanceReview:true,globalAuthDeletionAuthorized:false};
}
const aliases={first:'1st',second:'2nd',third:'3rd',annual:'final',weekly:'weekly',monthly:'monthly','1st':'1st','2nd':'2nd','3rd':'3rd',final:'final'};
const termOf=v=>typeof v==='string'&&Object.hasOwn(aliases,v)?aliases[v]:null;
const termCollections=new Set(['mark_settings','marks','component_marks','class_mark_drafts','teacher_mark_drafts','class_mark_draft_reviews','marks_staging','official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views','public_results','public_result_lookup','public_result_exams','audit_logs']);
export function buildExamCascadeMutations({schoolId,term,records,confirmation}){
 validateExamTerm(term);
 if(confirmation!=='DELETE EXAM '+schoolId+'/'+term)throw Error('Explicit exam deletion confirmation required');
 const all=inventory(schoolId,records),target='schools/'+schoolId+'/exams/'+term;
 const exam=all.find(r=>r.path===target)?.data;
 if(!exam||exam.term!==term||!exact(exam,['schoolId','term']))throw Error('Verified canonical exam term required');
 const staging=planUnpublishedStagingExamDeletion({schoolId,examId:term,records}),handled=new Set(staging.handledPaths);
 const mutations=[{path:target,operation:'delete'},...staging.mutations];
 for(const r of all){
  if(r.path===target||handled.has(r.path))continue;
  const {data:d,c,p,path}=r,n=d.draft??d;
  // Migrated exam history may use a specific historical exam ID. Never
  // conflate a canonical term with all archived years of that term.
  if(c==='exams'){
   if(termOf(d.term??d.termKey)===term)blocked();
   continue;
  }
  const declared=[n.examId,n.term,n.termKey].filter(x=>x!==undefined&&x!==null);
  const matching=declared.some(x=>termOf(x)===term);
  if(!matching){
   if(termCollections.has(c)&&(!declared.length||declared.some(x=>!termOf(x))))blocked();
   continue;
  }
  if(declared.some(x=>termOf(x)!==term))blocked();
  if(c==='mark_settings'||c==='class_mark_drafts'||c==='teacher_mark_drafts'){
   const scope={classId:n.classId,subjectId:n.subjectId,examId:term};
   const docId=completeClassDraftId(scope);
   if(n.examId!==term||n.schoolId!==schoolId)blocked();
   if(c==='teacher_mark_drafts'){
    if(p.length!==6||p[4]!=='class_drafts'||p[5]!==docId||p[3]!==n.updatedBy||n.settingsId!==docId)blocked();
   }else if(p.length!==4||p[3]!==docId||(c==='mark_settings'?n.id:n.settingsId)!==docId)blocked();
  }else if(c==='class_mark_draft_reviews'){
   const draft=validateHistoricalPrivateReview(path,d,schoolId);
   if(draft.examId!==term)blocked();
  }else if(c==='marks'||c==='component_marks'){
   if(p.length!==4||!safe(d.studentId)||!safe(d.subjectId)||!validSchoolClass(d.classId??d.class)||['entries','students','draft','studentIds','subjects'].some(k=>Object.hasOwn(d,k)))blocked();
  }else blocked(); // published, staged, shared or unrecognized data
  mutations.push({path,operation:'delete'});
 }
 return {...finish(schoolId,mutations),term};
}
