// Unified staff/membership departure candidate. No Auth account deletion,
// finance mutation, real data write, or production authorization.
import {validateSchoolId} from '../../v47/school-paths.mjs';
import {buildStaffCascadeMutations} from './staff-exam-cascade-mutations.mjs';
import {buildMemberCascadeMutations} from './subject-member-cascade-mutations.mjs';
const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const links=['authUid','firebaseUid','userUid','uid'];
const academic=new Set(['marks','component_marks','attendance','subject_attendance','cdc_observations','cdc_serofero_indicators','class_mark_drafts','teacher_mark_drafts','teacher_assessment_drafts','admin_assessment_drafts','class_mark_draft_reviews','official_marks_publications','official_marks_audit','official_read_views','official_marks_pointers','marks_staging','public_results','public_result_lookup','public_result_exams','audit_logs','certificates']);
function identity(record){
 const values=links.map(k=>record[k]).filter(v=>v!==undefined&&v!==null&&v!=='');
 if(values.some(v=>!safe(v))||new Set(values).size>1)throw Error('Conflicting Staff account identity');
 return values[0]??null;
}
export function buildStaffDepartureMutations({schoolId,staffId,actorUid,records,confirmation}){
 validateSchoolId(schoolId);
 if(!safe(staffId)||confirmation!=='DELETE STAFF '+schoolId+'/'+staffId)throw Error('Explicit staff deletion confirmation required');
 if(!Array.isArray(records)||records.length>10000)throw Error('Invalid departure inventory');
 const root='schools/'+schoolId+'/',seen=new Set();
 for(const r of records){
  const p=typeof r?.path==='string'?r.path.split('/'):[];
  if(!r?.path?.startsWith(root)||p.length<4||p.length%2||p.some(x=>!x||x==='.'||x==='..')||r.data?.schoolId!==schoolId||seen.has(r.path))throw Error('Foreign, duplicate or unverified dependency');
  if(p[2].startsWith('accounting_'))throw Error('Finance inventory excluded; separate review required');
  seen.add(r.path);
 }
 const target=root+'staff/'+staffId,staff=records.find(r=>r.path===target)?.data;
 if(!staff)throw Error('Verified staff record required');
 const uid=identity(staff);
 if(!uid)return buildStaffCascadeMutations({schoolId,staffId,records,confirmation});
 if(!safe(actorUid)||uid===actorUid)throw Error('Cannot delete own account');
 const member=records.find(r=>r.path===root+'members/'+uid)?.data;
 if(!member||member.uid!==uid||!['teacher','viewer'].includes(member.role))throw Error('Linked account requires verified Teacher or Viewer membership');
 const staffRefs=new Set([staffId,uid,...[staff.staffId,staff.employeeId,staff.email,staff.emailId].filter(v=>typeof v==='string'&&v.trim())]);
 // Never guess which of multiple staff profiles belongs to one login.
 for(const r of records)if(r.path!==target&&r.path.startsWith(root+'staff/')&&identity(r.data)===uid)throw Error('Duplicate Staff account link');
 const role=buildMemberCascadeMutations({schoolId,uid,actorUid,records:records.filter(r=>r.path!==target),confirmation:'DELETE ROLE '+schoolId+'/'+uid});
 const mutations=[...role.mutations,{path:target,operation:'delete'}];
 const removed=new Set(mutations.map(m=>m.path));
 const matches=v=>typeof v==='string'&&(staffRefs.has(v)||v.split(/[/:]/).some(x=>staffRefs.has(x)));
 const references=(v,depth=0)=>{
  if(depth>40)throw Error('Unreviewed reference depth');
  if(typeof v==='string')return matches(v);
  if(Array.isArray(v))return v.some(x=>references(x,depth+1));
  if(v&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null))return Object.entries(v).some(([k,x])=>matches(k)||references(x,depth+1));
  return false;
 };
 for(const r of records){
  if(removed.has(r.path))continue;
  const parts=r.path.split('/'),collection=parts[2];
  if(academic.has(collection))continue; // preserve academic evidence byte-for-byte.
  if(parts.slice(3).some(matches)||references(r.data))throw Error('Unreviewed staff or account dependency');
 }
 if(mutations.length>10000)throw Error('Delete mutation set exceeds verified inventory bound');
 return {schoolId,staffId,uid,mutations,permanentDeletion:true,inventoryComplete:false,writeAuthorized:false,publicationAllowed:false,requiresFinanceReview:true,requiresStudentWorkHandover:role.requiresStudentWorkHandover,requiresCrossSchoolAuthInventory:true,globalAuthDeletionAuthorized:false};
}
