// Private Draft validation only. The authoritative class manifest determines
// which student documents must be read. No browser-supplied subset is trusted.
// Publication still requires the independent trusted server transaction.
import {verifiedSubjectRosterCandidate,electiveSlotForSubject} from './elective-roster-review.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const exact=(a,b)=>sameMarkJson(a,b);
function identity(data,id,schoolId,classId){
 if(!data||!validId(id)||data.schoolId!==schoolId||data.class!==classId||typeof data.active!=='boolean'||typeof data.name!=='string'||!data.name.trim())throw Error('Invalid elective catalogue identity');
 return {id,schoolId,class:classId,active:data.active,name:data.name};
}
export async function readElectiveDraftCatalogue({db,api,schoolId,classId,check}){
 check();
 const root='schools/'+schoolId+'/subjects/';
 const q=api.query(api.collection(db,'schools',schoolId,'subjects'),api.where('class','==',classId),api.orderBy('__name__'),api.limit(101));
 const snap=await api.getDocsFromServer(q);check();
 if(!Array.isArray(snap?.docs)||!snap.docs.length||snap.docs.length>100)throw Error('Complete elective catalogue required');
 const seen=new Set(),rows=[];
 for(const doc of snap.docs){
  if(seen.has(doc.id)||doc.ref?.path!==undefined&&doc.ref.path!==root+doc.id)throw Error('Duplicate or foreign elective subject');
  seen.add(doc.id);rows.push(identity(doc.data(),doc.id,schoolId,classId));
 }
 return rows.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
}
export async function recheckElectiveDraftRoster({db,api,get,schoolId,classId,subjectId,roster,catalogue,check}){
 if(!['9','10'].includes(classId)||roster.mode!=='ready'||!Array.isArray(catalogue)||!catalogue.length)throw Error('Verified compact elective roster required');
 const path=(collection,id)=>api.doc(db,'schools',schoolId,collection,id);
 const read=async(collection,id)=>{
  const snap=await get(path(collection,id));check();
  if(!snap?.exists?.()||snap.id!==undefined&&snap.id!==id||snap.ref?.path!==undefined&&snap.ref.path!=='schools/'+schoolId+'/'+collection+'/'+id)throw Error('Elective enrollment record missing or changed');
  return snap.data();
 };
 // Sequential bounded chunks avoid flooding the SDK on large classes.
 const collect=async(items,fn)=>{const result=[];for(let i=0;i<items.length;i+=50){result.push(...await Promise.all(items.slice(i,i+50).map(fn)));check()}return result};
 const actual=await collect(catalogue,async row=>identity(await read('subjects',row.id),row.id,schoolId,classId));
 if(!exact(actual,catalogue))throw Error('Elective catalogue changed; reload');
 const selected=actual.find(s=>s.id===subjectId);
 if(!selected?.active||!electiveSlotForSubject(selected.name))throw Error('Selected elective changed');
 const students=await collect(roster.studentIds,async id=>{
  const d=await read('students',id);
  if(d.schoolId!==schoolId||d.class!==classId||Object.hasOwn(d,'active')&&d.active!==true)throw Error('Elective enrollment changed');
  return {id,schoolId,class:classId,active:true,optionalSubject1:d.optionalSubject1??'',optionalSubject2:d.optionalSubject2??''};
 });
 const candidate=verifiedSubjectRosterCandidate({schoolId,classId,subjectId,expectedStudentIds:roster.studentIds,students,subjects:actual.filter(s=>s.active)});
 if(!candidate.count||!candidate.slot)throw Error('No verified elective students');
 return {studentIds:candidate.studentIds,students,catalogue:actual};
}
