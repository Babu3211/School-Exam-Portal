import {validateAttendance} from './attendance-service.mjs';
import {validateSubjectAttendance} from './subject-attendance-service.mjs';
import {reviewSubjectElectiveLinks} from './subject-elective-dependency.mjs';
// Read-only planning for later trusted, audited mutations. Never deletes,
// writes, publishes, claims completeness, or grants authorization.
import {validateSchoolId} from './school-paths.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {prepareNewSubjectExamSettings} from './create-subject-exam-settings.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const direct=new Set(['marks','component_marks','attendance','cdc_observations','subject_assignments','certificates','subject_attendance','teacher_assessment_drafts','admin_assessment_drafts','cdc_serofero_indicators']);
const shared=new Set(['class_mark_drafts','teacher_mark_drafts','class_roster_manifests','attendance','cdc_observations']);
const immutable=new Set(['class_mark_draft_reviews','official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views','marks_staging','public_results','public_result_exams','public_result_lookup','audit_logs']);
const settingsDependencies=new Set([...direct,...shared,...immutable,'mark_settings','teacher_assignments','cdc_serofero_indicators','primary_local_curricula']);
function inventory(schoolId,records){
 validateSchoolId(schoolId);
 if(!Array.isArray(records)||records.length>10000)throw Error('Incomplete or oversized review inventory');
 const seen=new Set();
 return records.map(record=>{
  const {path,data}=record??{},parts=typeof path==='string'?path.split('/'):[];
  if(parts.length<4||parts.length%2!==0||parts[0]!=='schools'||parts[1]!==schoolId||parts.some(p=>!p)||seen.has(path)||!data||typeof data!=='object'||Array.isArray(data)||data.schoolId!==schoolId)throw Error('Foreign, duplicate or unverified dependency record');
  seen.add(path);return {path,parts,collection:parts[2],data};
 });
}
function summary(rows){
 const counts={};
 for(const row of rows)counts[row.action]=(counts[row.action]??0)+1;
 return {counts,rows,inventoryComplete:false,writeAuthorized:false,publicationAllowed:false};
}
function studentRows(d){
 return [d.entries,d.students,d.draft?.entries].filter(Array.isArray).flat();
}
export function planStudentCascadeReview({schoolId,studentId,classId,records}){
 if(!safeId(studentId)||!validSchoolClass(classId))throw Error('Invalid student scope');
 const all=inventory(schoolId,records),target='schools/'+schoolId+'/students/'+studentId;
 const source=all.find(r=>r.path===target);
 if(!source||source.data.class!==classId)throw Error('Verified student record required');
 const rows=[{path:target,action:'student_record'}];
 for(const r of all){
  if(r.path===target||r.collection==='students')continue;
  const {data:d,collection:c,parts:p,path}=r;
  const directStudent=d.studentId===studentId;
  const embedded=studentRows(d).some(row=>row?.studentId===studentId);
  const roster=c==='class_roster_manifests'&&(Array.isArray(d.ids)&&d.ids.includes(studentId)||d.names&&Object.hasOwn(d.names,studentId));
  const nested=c==='subject_attendance'&&p.length===10&&p[8]==='students'&&p[9]===studentId;
  const worksheet=['teacher_assessment_drafts','admin_assessment_drafts'].includes(c)&&p[8]==='students'&&p[9]===studentId;
  const references=directStudent||embedded||roster||nested||worksheet;
  if(references){
   if(immutable.has(c))rows.push({path,action:'immutable_history_review'});
   else if((embedded||roster)&&shared.has(c))rows.push({path,action:'shared_record_rebuild'});
   else if(directStudent&&direct.has(c)&&!embedded&&(!nested||d.classId===p[3]&&d.subjectId===p[5]&&d.date===p[7]))rows.push({path,action:'individual_record_review'});
   else rows.push({path,action:'ambiguous_reference_review'});
  }else if(settingsDependencies.has(c)&&c!=='mark_settings'&&c!=='teacher_assignments'&&c!=='cdc_serofero_indicators'&&c!=='primary_local_curricula'){
   // A name-only or undocumented legacy record cannot be safely identified.
   if(!('studentId' in d)&&!Array.isArray(d.entries)&&!Array.isArray(d.students)&&!Array.isArray(d.draft?.entries)&&!Array.isArray(d.ids))rows.push({path,action:'unclassified_schema_review'});
  }
 }
 return {...summary(rows),kind:'student_cascade_review',schoolId,studentId,classId};
}
// Only recognized term-independent records can be ignored. In particular,
 // a record with an unexpected term, settingsId or extra fields is not assumed
 // to be unrelated to historical marks.
function termIndependent(r){
 const {collection:c,parts:p,data:d}=r;
 const exactKeys=keys=>Object.keys(d).every(k=>keys.includes(k));
 try{
  if(c==='attendance'&&p.length===4&&exactKeys(['schoolId','date','studentId','class','present'])){
   const a=validateAttendance(d);return p[3]===a.date+'_'+a.studentId;
  }
  if(c==='subject_attendance'&&p.length===10&&exactKeys(['schoolId','date','studentId','classId','subjectId','status','remark','revision','updatedBy'])){
   const a=validateSubjectAttendance({...d,expectedRevision:d.revision});
   return d.revision>=1&&safeId(d.updatedBy)&&p[3]===a.classId&&p[4]==='subjects'&&p[5]===a.subjectId&&p[6]==='days'&&p[7]===a.date&&p[8]==='students'&&p[9]===a.studentId;
  }
  if(c==='teacher_assignments'&&p.length===4&&exactKeys(['schoolId','uid','classId','subjectId','active'])){
   return safeId(d.uid)&&safeId(d.subjectId)&&validSchoolClass(d.classId)&&typeof d.active==='boolean'&&p[3]===[d.schoolId,d.uid,d.classId,d.subjectId].join(':');
  }
  if(c==='subject_assignments'&&p.length===4&&exactKeys(['schoolId','studentId','subjectId','class','active'])){
   return safeId(d.studentId)&&safeId(d.subjectId)&&validSchoolClass(d.class)&&(d.active===undefined||typeof d.active==='boolean')&&p[3]===d.studentId+':'+d.subjectId;
  }
  if(c==='class_roster_manifests'&&p.length===4&&exactKeys(['schoolId','classId','version','ids','names','lastAdded','lastRenamed'])){
   return p[3]===d.classId&&validSchoolClass(d.classId)&&Number.isSafeInteger(d.version)&&d.version>=1&&Array.isArray(d.ids)&&d.ids.length<=1500&&d.ids.every(safeId)&&new Set(d.ids).size===d.ids.length;
  }
 }catch{return false}
 return false;
}
export function planAssessmentSettingsRevision({schoolId,classId,subjectId,examId,expected,components,records}){
 const next=prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId,components});
 const all=inventory(schoolId,records),target='schools/'+schoolId+'/mark_settings/'+next.id;
 const source=all.find(r=>r.path===target);
 if(!source||!sameMarkJson(source.data,expected)||source.data.id!==next.id||source.data.schoolId!==schoolId||source.data.classId!==classId||source.data.subjectId!==subjectId||source.data.examId!==examId||source.data.active!==true)throw Error('Settings changed; reload before editing');
 // Validate the current schema as well. Never silently convert legacy records.
 const old=prepareNewSubjectExamSettings({...source.data});
 if(!sameMarkJson(old,source.data))throw Error('Legacy settings require separate review');
 const rows=[];
 for(const r of all){
  if(r.path===target||!settingsDependencies.has(r.collection)||termIndependent(r))continue;
  const d=r.data,n=d.draft??d,term=n.examId??n.term,klass=n.classId??n.class;
  const exact=n.settingsId===next.id||n.subjectId===subjectId&&term===examId&&klass===classId;
  if(exact)rows.push({path:r.path,action:immutable.has(r.collection)?'immutable_history_review':'dependent_record_review'});
  else if(n.subjectId===subjectId&&(term===undefined||klass===undefined))rows.push({path:r.path,action:'ambiguous_reference_review'});
  else if(!n.subjectId&&!n.settingsId)rows.push({path:r.path,action:'unclassified_schema_review'});
 }
 return {...summary(rows),kind:'settings_revision_review',schoolId,settingsId:next.id,changed:!sameMarkJson(old,next),next};
}

 // Permanent deletion policy: no inactive replacement. These are proposed
 // operations, never execution permission. Unknown references must block.
const subjectOwned=new Set(['mark_settings','marks','component_marks','class_mark_drafts','teacher_mark_drafts','subject_assignments','teacher_assignments','subject_attendance','teacher_assessment_drafts','admin_assessment_drafts','cdc_observations','cdc_serofero_indicators','primary_local_curricula']);
export function planSubjectCascadeReview({schoolId,subjectId,classId,records}){
 if(!safeId(subjectId)||!validSchoolClass(classId))throw Error('Invalid subject scope');
 const all=inventory(schoolId,records),target='schools/'+schoolId+'/subjects/'+subjectId;
 const source=all.find(r=>r.path===target);
 if(!source||source.data.class!==classId)throw Error('Verified subject record required');
 const rows=[{path:target,action:'subject_record'},...reviewSubjectElectiveLinks({schoolId,classId,subjectId,records}).map(link=>({path:link.path,action:'shared_record_rebuild'}))];
 for(const r of all){
  if(r.path===target||r.collection==='subjects')continue;
  const {data:d,collection:c,parts:p,path}=r,n=d.draft??d;
  const nested=c==='subject_attendance'&&p[4]==='subjects'&&p[5]===subjectId||['teacher_assessment_drafts','admin_assessment_drafts'].includes(c)&&p[6]==='subjects'&&p[7]===subjectId;
  const exact=n.subjectId===subjectId;
  const embedded=[d.entries,d.students,d.subjects,d.components,d.draft?.entries].filter(Array.isArray).some(items=>items.some(x=>x?.subjectId===subjectId));
  if(exact||nested||embedded){
   if(immutable.has(c))rows.push({path,action:'immutable_history_review'});
   else if(embedded&&!exact&&!nested)rows.push({path,action:'shared_record_rebuild'});
   else if(subjectOwned.has(c)&&(n.classId??n.class??n.grade)===classId&&(!nested||(['teacher_assessment_drafts','admin_assessment_drafts'].includes(c)?p[5]:p[3])===classId))rows.push({path,action:'subject_owned_record_review'});
   else rows.push({path,action:'ambiguous_reference_review'});
  }else if((subjectOwned.has(c)||immutable.has(c))&&!n.subjectId&&!Array.isArray(d.subjects)&&!Array.isArray(d.entries))rows.push({path,action:'unclassified_schema_review'});
 }
 return {...summary(rows),kind:'subject_cascade_review',schoolId,subjectId,classId,permanentDeletion:true};
}
export function planMemberCascadeReview({schoolId,uid,actorUid,records}){
 if(!safeId(uid)||!safeId(actorUid)||uid===actorUid)throw Error('Cannot delete own membership or invalid member');
 const all=inventory(schoolId,records),target='schools/'+schoolId+'/members/'+uid;
 const source=all.find(r=>r.path===target);
 if(!source||source.data.uid!==uid||!['teacher','viewer'].includes(source.data.role))throw Error('Verified Teacher or Viewer required; administrator deletion needs separate authority');
 const rows=[{path:target,action:'membership_record'}];
 for(const r of all){
  if(r.path===target||r.collection==='members')continue;
  const {data:d,collection:c,parts:p,path}=r;
  const studentWork=['teacher_mark_drafts','teacher_assessment_drafts','admin_assessment_drafts'].includes(c)&&p[3]===uid;
  const owned=c==='dashboard_activity'&&p[3]===uid||c==='teacher_assignments'&&d.uid===uid||c==='user_roles'&&p[3]===uid&&d.uid===uid;
  const linked=c==='staff'&&[d.authUid,d.firebaseUid,d.userUid,d.uid].includes(uid);
  const authored=[d.updatedBy,d.createdBy,d.reviewedBy,d.actorUid,d.draft?.updatedBy].includes(uid);
  if(studentWork)rows.push({path,action:'preserve_student_work'});
  else if(owned)rows.push({path,action:'member_owned_record_review'});
  else if(linked)rows.push({path,action:'staff_identity_link_review'});
  else if(authored)rows.push({path,action:'shared_authorship_review'});
  else if(d.uid===uid||d.teacherUid===uid||d.userUid===uid||c==='user_roles'&&p[3]===uid)rows.push({path,action:'ambiguous_reference_review'});
 }
 return {...summary(rows),kind:'member_cascade_review',schoolId,uid,permanentDeletion:true,globalAuthDeletionAuthorized:false,requiresCrossSchoolAuthInventory:true};
}
