// Compact roster is available only for a privileged ready registry. It is
// authoritative only after a complete bootstrap and atomic enrollment writer
// audit. Keep the existing legacy scans and existing Draft document schema.
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
const idOK=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
function mode(snapshot,schoolId){
 if(!snapshot?.exists?.()||snapshot.data()?.id!==schoolId||snapshot.data()?.active!==true)throw Error('School unavailable');
 const value=snapshot.data().rosterManifestMode??'legacy';
 if(!['legacy','ready'].includes(value))throw Error('Roster setup is locked; reload class');
 return value;
}
function compact(snapshot,schoolId,classId){
 const d=snapshot?.data?.();
 if(!snapshot?.exists?.()||d?.schoolId!==schoolId||d.classId!==classId||!Number.isSafeInteger(d.version)||d.version<1||!Array.isArray(d.ids)||d.ids.length<1||d.ids.length>1500||d.ids.some(id=>!idOK(id))||new Set(d.ids).size!==d.ids.length)throw Error('Verified roster manifest missing or invalid');
 const studentIds=[...d.ids].sort();
 return {mode:'ready',version:d.version,studentIds,students:studentIds.map(id=>({id,schoolId,class:classId,active:true})),count:studentIds.length};
}
export async function loadDraftRoster({db,api,actor,schoolId,classId}){
 const registry=await (api.getDocFromServer??api.getDoc)(api.doc(db,'schools',schoolId));
 if(mode(registry,schoolId)==='legacy')return {...await loadCompleteClassRoster({db,api,actor,schoolId,classId}),mode:'legacy'};
 if(typeof api.getDocFromServer!=='function')throw Error('Server roster read required');
 return compact(await api.getDocFromServer(api.doc(db,'schools',schoolId,'class_roster_manifests',classId)),schoolId,classId);
}
export function sameDraftRoster(a,b){
 return a.mode===b.mode&&a.version===b.version&&a.studentIds.length===b.studentIds.length&&a.studentIds.every((id,i)=>id===b.studentIds[i]);
}
export async function recheckDraftRosterTransaction({tx,api,db,school,schoolId,classId,roster}){
 if(mode(school,schoolId)!==roster.mode)throw Error('Roster mode changed; reload class');
 if(roster.mode==='ready'){
  const fresh=compact(await tx.get(api.doc(db,'schools',schoolId,'class_roster_manifests',classId)),schoolId,classId);
  if(!sameDraftRoster(roster,fresh))throw Error('Class roster changed before Draft commit');
 }
}
