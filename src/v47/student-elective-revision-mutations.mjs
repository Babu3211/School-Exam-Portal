// Trusted mutation candidate, never a live write authorization. A change in
// enrollment may invalidate an entire subject's saved class draft, even if the
// affected student is not yet in that draft. No marks or histories are moved.
import {validateSchoolId} from '../../v47/school-paths.mjs';
import {isActiveEnrolledStudent} from '../../v47/student-enrollment-status.mjs';
import {electiveOptionsForClass,validateElectiveChoices} from '../../v47/student-elective-options.mjs';
const slots=['optionalSubject1','optionalSubject2'];
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
const scopedHistory=new Set(['class_mark_drafts','teacher_mark_drafts','class_mark_draft_reviews','marks_staging','official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views','public_results','public_result_exams','public_result_lookup']);
const individual=new Set(['marks','component_marks','subject_attendance','subject_assignments','teacher_assessment_drafts','cdc_observations','cdc_serofero_indicators','certificates','audit_logs']);
const unrelated=new Set(['students','subjects','staff','members','dashboard_activity','attendance','class_roster_manifests','classes','exams','school_settings','school_public_branding','school_gallery','teacher_assignments','mark_settings','primary_local_curricula','user_roles']);
export function buildStudentElectiveRevision({schoolId,classId,studentId,expected,selected,records,confirmation}){
 validateSchoolId(schoolId);
 if(!['9','10'].includes(classId)||!id(studentId)||confirmation!=='UPDATE ELECTIVES '+schoolId+'/'+studentId)throw Error('Explicit elective correction confirmation required');
 if(!Array.isArray(records)||records.length>10000||!expected||!selected||typeof expected!=='object'||typeof selected!=='object'||slots.some(k=>typeof expected[k]!=='string'||typeof selected[k]!=='string')||Object.keys(selected).some(k=>!slots.includes(k)))throw Error('Reviewed selections and bounded inventory required');
 const root='schools/'+schoolId+'/',target=root+'students/'+studentId,seen=new Set();
 for(const r of records){
  const p=typeof r?.path==='string'?r.path.split('/'):[];
  if(p.length<4||p.length%2||p[0]!=='schools'||p[1]!==schoolId||p.some(k=>!k||k==='.'||k==='..')||r.data?.schoolId!==schoolId||seen.has(r.path))throw Error('Foreign or duplicate record');
  seen.add(r.path);
 }
 const student=records.find(r=>r.path===target)?.data;
 if(!student||student.class!==classId||!isActiveEnrolledStudent(student)||slots.some(k=>(student[k]??'')!==expected[k]))throw Error('Student selection changed; reload');
 const rows=records.filter(r=>r.path.startsWith(root+'subjects/')&&r.data.class===classId).map(r=>({...r.data,id:r.path.split('/').at(-1)}));
 const options=electiveOptionsForClass(classId,rows),next=validateElectiveChoices(classId,options,selected);
 const affected=new Set(),patch={};
 for(const slot of slots){
  const old=expected[slot],value=next[slot]??'';
  if(old===value)continue;
  if(old){const matches=options[slot].filter(x=>norm(x.name)===norm(old));if(matches.length!==1)throw Error('Existing elective requires separate review');affected.add(matches[0].id);}
  if(value)affected.add(options[slot].find(x=>x.name===value).id);
  patch[slot]=value;
 }
 const result=mutations=>({schoolId,classId,studentId,mutations,affectedSubjectIds:[...affected].sort(),inventoryComplete:false,writeAuthorized:false,publicationAllowed:false});
 if(!Object.keys(patch).length)return result([]);
 for(const {path,data:d} of records){
  const p=path.split('/'),c=p[2],n=d.draft??d,klass=n.classId??n.class??n.grade;
  if(unrelated.has(c)||c.startsWith('accounting_'))continue;
  if(scopedHistory.has(c)){
   // A new or removed student changes the subject roster, not just their row.
   if((klass===undefined||klass===classId)&&(n.subjectId===undefined||affected.has(n.subjectId)))throw Error('Existing class draft or historical report requires separate review');
   if(affected.has(n.subjectId)&&klass!==classId)throw Error('Ambiguous historical subject scope');
   continue;
  }
  if(individual.has(c)){
   const student=n.studentId??(c==='subject_attendance'?p[9]:c==='teacher_assessment_drafts'?p[9]:undefined);
   const sub=n.subjectId??(c==='subject_attendance'?p[5]:c==='teacher_assessment_drafts'?p[7]:undefined);
   const embedded=[d.entries,d.students,d.draft?.entries].filter(Array.isArray).some(a=>a.some(x=>x?.studentId===studentId));
   if((student===studentId||embedded||student===undefined)&&(sub===undefined||affected.has(sub)))throw Error('Existing student marks, assignment or history requires separate review');
   continue;
  }
  throw Error('Unreviewed school collection');
 }
 return result([{path:target,operation:'replace',data:{...student,...patch}}]);
}
