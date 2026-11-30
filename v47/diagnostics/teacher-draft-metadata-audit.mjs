// Metadata only. Never load entries, marks, student IDs, or private review
// contents. This counts existing drafts, not complete or approved results.
import {completeClassDraftId} from '../complete-class-draft-document.mjs';
const terms=['1st','2nd','3rd','final'];
const segment=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const inScope=v=>typeof v==='string'&&/^(?:[1-9]|10)$/.test(v);
function index(rows,cap){
 if(!Array.isArray(rows)||rows.length>cap||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Bounded unique inventory required');
 return new Map(rows.map(r=>[r.id,r.fields]));
}
export function planTeacherDraftMetadata({schoolId,school,assignments,members,subjects,manifests}){
 if(typeof schoolId!=='string'||!/^\d{5,20}$/.test(schoolId)||school?.id!==schoolId||school.active!==true||school.rosterManifestMode!=='ready')throw Error('Exact active ready school required');
 const duty=index(assignments,200),member=index(members,300),subject=index(subjects,1000),manifest=index(manifests,15);
 const counts={assignments:duty.size,activeSubjectDuties:0,excludedAttendance:0,excludedOutsideClass:0,excludedInactive:0,invalidDuty:0};
 const rows=[];
 for(const [id,a] of duty){
  if(!a||a.schoolId!==schoolId||!segment(a.uid)||!segment(a.subjectId)||typeof a.classId!=='string'||id!==[schoolId,a.uid,a.classId,a.subjectId].join(':')){counts.invalidDuty++;continue}
  if(a.active!==true){counts.excludedInactive++;continue}
  if(a.subjectId==='attendance'){counts.excludedAttendance++;continue}
  if(!inScope(a.classId)){counts.excludedOutsideClass++;continue}
  const m=member.get(a.uid),s=subject.get(a.subjectId),roster=manifest.get(a.classId);
  if(m?.uid!==a.uid||m.schoolId!==schoolId||m.active!==true||m.role!=='teacher'||s?.schoolId!==schoolId||s.class!==a.classId||s.active!==true||
     roster?.schoolId!==schoolId||roster.classId!==a.classId||!Array.isArray(roster.ids)||roster.ids.length>1500){counts.invalidDuty++;continue}
  counts.activeSubjectDuties++;
  for(const examId of terms){
   const scope={schoolId,classId:a.classId,subjectId:a.subjectId,examId},draftId=completeClassDraftId(scope);
   rows.push({...scope,uid:a.uid,draftId,rosterCount:roster.ids.length,path:'schools/'+schoolId+'/teacher_mark_drafts/'+a.uid+'/class_drafts/'+draftId});
  }
 }
 return {rows,counts};
}
export function summarizeTeacherDraftMetadata(plan,read){
 if(!Array.isArray(read)||read.length!==plan.rows.length)throw Error('Exact metadata response required');
 const byPath=new Map(read.map(r=>[r.path,r.fields]));
 if(byPath.size!==read.length)throw Error('Duplicate metadata response');
 const groups=new Map(),seen=new Set(),savedScopes=new Set();
 for(const row of plan.rows){
  if(seen.has(row.path)||!byPath.has(row.path))throw Error('Metadata scope mismatch');
  seen.add(row.path);
  const key=row.classId+'|'+row.examId;
  if(!groups.has(key))groups.set(key,{classId:row.classId,term:row.examId,checked:0,missing:0,savedMetadata:0,invalidMetadata:0,rosterCountMismatch:0});
  const g=groups.get(key),x=byPath.get(row.path);g.checked++;
  if(x===null){g.missing++;continue}
  if(!x||x.format!=='smss-v47-teacher-class-draft-v1'||x.state!=='draft'||x.schoolId!==row.schoolId||x.classId!==row.classId||x.subjectId!==row.subjectId||x.examId!==row.examId||x.updatedBy!==row.uid||x.settingsId!==row.draftId||!Number.isSafeInteger(x.revision)||x.revision<1||!Number.isSafeInteger(x.rosterCount)||x.rosterCount<1||x.rosterCount>1500){g.invalidMetadata++;continue}
  g.savedMetadata++;
  if(x.rosterCount!==row.rosterCount)g.rosterCountMismatch++;
  savedScopes.add(JSON.stringify([row.classId,row.subjectId,row.examId]));
 }
 const byClassTerm=[...groups.values()].sort((a,b)=>Number(a.classId)-Number(b.classId)||terms.indexOf(a.term)-terms.indexOf(b.term));
 const totals=Object.fromEntries(['checked','missing','savedMetadata','invalidMetadata','rosterCountMismatch'].map(k=>[k,byClassTerm.reduce((n,x)=>n+x[k],0)]));
 return {...plan.counts,...totals,distinctSavedScopes:savedScopes.size,byClassTerm,metadataOnly:true,marksInspected:false,studentIdentitiesLogged:false,publicationAuthorized:false,writeAuthorized:false};
}
