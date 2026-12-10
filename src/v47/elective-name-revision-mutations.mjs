// Trusted candidate only: preserve name-based elective links on a rename.
// No Firestore access, authorization or production execution.
import {validateSchoolId} from '../../v47/school-paths.mjs';
import {electiveSlotForSubject} from '../../v47/elective-roster-review.mjs';
import {reviewSubjectElectiveLinks} from '../../v47/subject-elective-dependency.mjs';
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';
export function buildElectiveNameRevision({schoolId,classId,subjectId,expectedName,name,records,confirmation}){
 validateSchoolId(schoolId);
 if(!['9','10'].includes(classId)||typeof subjectId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(subjectId)||confirmation!=='UPDATE SUBJECT NAME '+schoolId+'/'+subjectId)throw Error('Explicit elective name confirmation required');
 if(typeof name!=='string'||name.trim().length<2||name.trim().length>160||/[\u0000-\u001f\u007f]/.test(name))throw Error('Invalid subject name');
 const clean=name.trim(),root='schools/'+schoolId+'/',path=root+'subjects/'+subjectId,seen=new Set();
 if(!Array.isArray(records)||records.length>10000)throw Error('Bounded school inventory required');
 for(const r of records){
  const parts=typeof r?.path==='string'?r.path.split('/'):[];
  if(parts.length<4||parts.length%2||parts[0]!=='schools'||parts[1]!==schoolId||parts.some(p=>!p)||r.data?.schoolId!==schoolId||seen.has(r.path))throw Error('Foreign or duplicate record');
  seen.add(r.path);
 }
 const current=records.find(r=>r.path===path)?.data,slot=electiveSlotForSubject(current?.name);
 if(!current||current.class!==classId||current.active!==true||current.name!==expectedName)throw Error('Subject changed; reload');
 if(!slot||electiveSlotForSubject(clean)!==slot)throw Error('Elective slot must stay unchanged');
 const result=mutations=>({schoolId,subjectId,mutations,inventoryComplete:false,writeAuthorized:false,publicationAllowed:false});
 if(clean===current.name)return result([]);
 if(records.some(r=>r.path!==path&&r.path.startsWith(root+'subjects/')&&r.data.class===classId&&norm(r.data.name)===norm(clean)))throw Error('Duplicate elective name');
 const links=reviewSubjectElectiveLinks({schoolId,classId,subjectId,records});
 // Preserve historical report interpretation until publication review is available.
 const history=new Set(['official_read_views','official_marks_publications','official_marks_pointers','official_marks_audit','public_results','public_result_exams','public_result_lookup','class_mark_draft_reviews']);
 if(records.some(r=>history.has(r.path.split('/')[2])&&(r.data.classId??r.data.class??r.data.draft?.classId??classId)===classId))throw Error('Historical report requires review');
 const mutations=[{path,operation:'replace',data:{...current,name:clean}}];
 for(const link of links){
  const d=records.find(r=>r.path===link.path).data;
  mutations.push({path:link.path,operation:'replace',data:{...d,[link.field]:clean}});
 }
 if(mutations.length>400)throw Error('Atomic mutation batch exceeds safe bound');
 return result(mutations);
}
