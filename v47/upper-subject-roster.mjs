// Classes 11 and 12, and Classes 9 and 10 with a Technical stream: who takes a subject. One small list per subject,
// made in Subject Management. (Optional I/II of Classes 9/10 follow the student's own choice instead.)
// No list: every student of the class takes the subject, new students included.
// Path: schools/{schoolId}/elective_roster_manifests/{classId}_{subjectId}
import {isUpperClass,hasSubjectLists} from './class-scope.mjs';
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export const upperRosterRef=(api,db,schoolId,classId,subjectId)=>api.doc(db,'schools',schoolId,'elective_roster_manifests',classId+'_'+subjectId);
export function upperRosterIds(data,{schoolId,classId,subjectId}){
 if(!data)return null;
 if(!hasSubjectLists(classId)||data.schoolId!==schoolId||data.classId!==classId||data.subjectId!==subjectId||!Array.isArray(data.ids)||!data.ids.length||data.ids.length>MAX_CLASS_STUDENTS||data.ids.some(id=>!idOk(id))||new Set(data.ids).size!==data.ids.length)throw Error('Subject student list is invalid; save it again in Subject Management');
 return [...data.ids].sort();
}
export async function readUpperSubjectRoster({db,api,schoolId,classId,subjectId,get=r=>api.getDocFromServer(r)}){
 const snap=await get(upperRosterRef(api,db,schoolId,classId,subjectId));
 return upperRosterIds(snap.exists()?snap.data():null,{schoolId,classId,subjectId});
}
// Does this student take the subject? (whole class without a list)
export const takesSubject=(ids,studentId)=>!ids||ids.includes(studentId);
// What to write when the school saves the choices. chosen: subject id -> student ids.
// keep: technical subjects, whose list stays also when all take them, so that the choice is remembered.
// A subject taken by all goes back to "whole class", so later students are included by themselves.
export function planUpperRosters({classId,manifest,subjects,chosen,existing=new Map(),keep=new Set()}){
 if(!hasSubjectLists(classId)||!Array.isArray(manifest?.ids)||!manifest.ids.length)throw Error('Verified class roster required');
 const all=new Set(manifest.ids),plan=[];
 for(const s of subjects){
  const ids=[...new Set(chosen.get(s.id)??[])].filter(id=>all.has(id)).sort(),prior=existing.get(s.id)??null;
  if(!ids.length)throw Object.assign(Error(s.name+' मा कम्तीमा एक जना विद्यार्थी चाहिन्छ। कसैले नपढ्ने विषय भए सूचीबाट हटाउनुहोस्।'),{code:'smss/upper-subject-empty'});
  if(ids.length===all.size&&!keep.has(s.id)){if(prior)plan.push({subjectId:s.id,remove:true});continue}
  if(prior&&(isUpperClass(classId)||prior.classVersion===manifest.version)&&prior.ids.length===ids.length&&[...prior.ids].sort().every((id,i)=>id===ids[i]))continue;
  plan.push({subjectId:s.id,ids,version:(prior?.version??0)+1});
 }
 return plan;
}
