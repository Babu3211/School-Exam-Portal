import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
// Compact roster is available only for a privileged ready registry. It is
// authoritative only after a complete bootstrap and atomic enrollment writer
// audit. Keep the existing legacy scans and existing Draft document schema.
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {materializeDisplayRoster} from './display-roster-candidate.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function mode(snapshot,schoolId){
 if(!snapshot?.exists?.()||snapshot.data()?.id!==schoolId||snapshot.data()?.active!==true)throw Error('School unavailable');
 const value=snapshot.data().rosterManifestMode??'legacy';
 if(!['legacy','ready'].includes(value))throw Error('Roster setup is locked; reload class');
 return value;
}
export function compactDraftRoster(snapshot,schoolId,classId){
 const d=snapshot?.data?.();
 if(Array.isArray(d?.ids)&&d.ids.length>MAX_CLASS_STUDENTS)throw new RangeError('A class may have at most 100 students. Nothing was saved.');
 if(!snapshot?.exists?.()||d?.schoolId!==schoolId||d.classId!==classId||!Number.isSafeInteger(d.version)||d.version<1||!Array.isArray(d.ids)||d.ids.length<1||d.ids.length>MAX_CLASS_STUDENTS||d.ids.some(id=>!idOK(id))||new Set(d.ids).size!==d.ids.length)throw Error('Verified roster manifest missing or invalid');
 const studentIds=[...d.ids].sort();
 return {mode:'ready',version:d.version,studentIds,students:studentIds.map(id=>({id,schoolId,class:classId,active:true})),count:studentIds.length};
}
export async function loadDraftRoster({db,api,actor,schoolId,classId}){
 // Asked for side by side (one trip). The class list counts only after the school record says it is ready;
 // in a legacy school its answer, even a refusal, is not looked at.
 const list=typeof api.getDocFromServer==='function'?Promise.resolve(api.getDocFromServer(api.doc(db,'schools',schoolId,'class_roster_manifests',classId))):null;
 list?.catch(()=>{});
 const registry=await (api.getDocFromServer??api.getDoc)(api.doc(db,'schools',schoolId));
 if(mode(registry,schoolId)==='legacy'){
  const rosterApi={...api,getDocs:api.getDocsFromServer??api.getDocs};
  return {...await loadCompleteClassRoster({db,api:rosterApi,actor,schoolId,classId,maxStudents:1500}),mode:'legacy'};
 }
 if(!list)throw Error('Server roster read required');
 return compactDraftRoster(await list,schoolId,classId);
}
export function sameDraftRoster(a,b){
 return a.mode===b.mode&&a.version===b.version&&a.studentIds.length===b.studentIds.length&&a.studentIds.every((id,i)=>id===b.studentIds[i]);
}
export async function recheckDraftRosterTransaction({tx,api,db,school,schoolId,classId,roster}){
 if(mode(school,schoolId)!==roster.mode)throw Error('Roster mode changed; reload class');
 if(roster.mode==='ready'){
  const fresh=compactDraftRoster(await tx.get(api.doc(db,'schools',schoolId,'class_roster_manifests',classId)),schoolId,classId);
  if(!sameDraftRoster(roster,fresh))throw Error('Class roster changed before Draft commit');
 }
 else{
  // Legacy mode has no pinned manifest. The browser Firestore SDK cannot run a query inside a
  // transaction, so: re-read the bounded class roster from the server just before commit (detects
  // enrollments/withdrawals), then read every rostered student document through the SAME
  // transaction as the Draft write, so a concurrent change to any of them aborts the commit.
  for(const method of ['collection','query','where','orderBy','limit','doc'])if(typeof api?.[method]!=='function')throw Error('Server roster query required');
  const serverDocs=api.getDocsFromServer??api.getDocs;
  if(typeof serverDocs!=='function')throw Error('Server roster query required');
  const q=api.query(api.collection(db,'schools',schoolId,'students'),api.where('class','==',classId),api.orderBy('__name__'),api.limit(MAX_CLASS_STUDENTS+1));
  const snap=await serverDocs(q),docs=snap?.docs;
  if(!Array.isArray(docs)||docs.length>MAX_CLASS_STUDENTS)throw Error('Class roster changed or exceeds the 100-student class limit');
  const ids=[];let previous=null;
  for(const doc of docs){
   if(!doc||typeof doc.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(doc.id)||previous!==null&&doc.id<=previous||typeof doc.data!=='function')throw Error('Invalid transactional class roster');
   const student=doc.data();
   if(!student||student.schoolId!==schoolId||student.class!==classId||!isActiveEnrolledStudent({...student,id:doc.id}))throw Error('Inactive or cross-school student in transactional class roster');
   ids.push(doc.id);previous=doc.id;
  }
  if(ids.length!==roster.studentIds.length||ids.some((id,i)=>id!==roster.studentIds[i]))throw Error('Class roster changed before Draft commit');
  for(const id of ids){
   const pinned=await tx.get(api.doc(db,'schools',schoolId,'students',id)),student=pinned?.exists?.()?pinned.data():null;
   if(!student||student.schoolId!==schoolId||student.class!==classId||!isActiveEnrolledStudent({...student,id}))throw Error('Class roster changed before Draft commit');
  }
 }
}

// Mark Entry and its Excel templates need exact display names, not full
// student profiles. Never invent names from IDs or use a cached named map.
export async function loadDisplayClassRoster({db,api,actor,schoolId,classId}){
 const args={db,api,actor,schoolId,classId};
 const registry=await (api.getDocFromServer??api.getDoc)(api.doc(db,'schools',schoolId));
 const current=mode(registry,schoolId);
 if(current==='legacy'){
  // Admin Mark Entry must read the authoritative live roster, not a stale
  // cache snapshot, when the dashboard reuses its authenticated connection.
  const rosterApi={...api,getDocs:api.getDocsFromServer??api.getDocs};
  return {...await loadCompleteClassRoster({...args,api:rosterApi,maxStudents:1500}),mode:'legacy'};
 }
 if(typeof api.getDocFromServer!=='function')throw Error('Server roster read required');
 const ref=api.doc(db,'schools',schoolId,'class_roster_manifests',classId);
 const snap=await api.getDocFromServer(ref),identity=compactDraftRoster(snap,schoolId,classId),manifest=snap.data();
 if(Object.hasOwn(manifest,'names')){
  const display=materializeDisplayRoster({schoolId,classId,manifest,expectedIds:identity.studentIds,expectedVersion:identity.version});
  return {...display,mode:'ready',compactDisplay:true};
 }
 // Older ID-only ready manifests still need a verified profile scan.
 const roster=await loadCompleteClassRoster({...args,api:{...api,getDocs:api.getDocsFromServer??api.getDocs},maxStudents:1500});
 const fresh=compactDraftRoster(await api.getDocFromServer(ref),schoolId,classId);
 if(!sameDraftRoster(identity,fresh)||roster.studentIds.length!==identity.count||roster.studentIds.some((id,i)=>id!==identity.studentIds[i]))throw Error('Class roster changed during display load');
 return {...roster,mode:'ready',version:identity.version,compactDisplay:false};
}
