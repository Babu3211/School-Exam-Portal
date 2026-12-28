// Classes 9/10 elective (optional) subject roster manifest — V46 parity.
// In V46 an optional subject lists only the students whose optionalSubject1/2
// choice names it. V47 stores that list per subject so Firestore Rules can
// require a Main Ledger save to contain exactly those students.
// Path: schools/{schoolId}/elective_roster_manifests/{classId}_{subjectId}
import {MAX_CLASS_STUDENTS} from './class-size-limit.mjs';
import {electiveSlotForSubject,reviewElectiveRosters,mayHaveSubjectList} from './elective-roster-review.mjs';
import {isUpperClass} from './class-scope.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
const idOk=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export const ELECTIVE_MANIFEST_KEYS=Object.freeze(['schoolId','classId','subjectId','classVersion','version','ids','updatedBy','updatedAt']);
export function electiveManifestId(classId,subjectId){
 if(!['9','10'].includes(classId)&&!isUpperClass(classId)||!idOk(subjectId))throw Error('Subject student list is for Classes 9–12 only');
 return classId+'_'+subjectId;
}
export function isElectiveSubject(classId,subjectName){
 return ['9','10'].includes(String(classId))&&!!electiveSlotForSubject(subjectName);
}
export function electiveManifestRef(api,db,schoolId,classId,subjectId){
 return api.doc(db,'schools',schoolId,'elective_roster_manifests',electiveManifestId(classId,subjectId));
}
const nepaliStale='ऐच्छिक विषयको विद्यार्थी सूची पुरानो वा छैन। Admin ले Mark Entry मा "ऐच्छिक सूची अद्यावधिक" थिच्नुपर्छ।';
// Returns the sorted student ids of the elective roster, or throws (fail closed).
export function verifyElectiveManifest({schoolId,classId,subjectId,manifest,elective}){
 if(manifest?.schoolId!==schoolId||manifest.classId!==classId||!Number.isSafeInteger(manifest.version)||!Array.isArray(manifest.ids))throw Error('Verified class roster required');
 if(!elective||elective.schoolId!==schoolId||elective.classId!==classId||elective.subjectId!==subjectId||elective.classVersion!==manifest.version&&!isUpperClass(classId))
  throw Object.assign(Error(nepaliStale),{code:'smss/elective-roster-stale'});
 const ids=elective.ids;
 if(!Array.isArray(ids)||!ids.length||ids.length>MAX_CLASS_STUDENTS||ids.some(x=>!idOk(x))||new Set(ids).size!==ids.length||!Number.isSafeInteger(elective.version)||elective.version<1)throw Error('Invalid elective roster');
 const cls=new Set(manifest.ids);
 // Classes 11/12: the list says who takes the subject; a student who left the class is simply not in it any more.
 if(isUpperClass(classId))return ids.filter(x=>cls.has(x)).sort();
 if(ids.some(x=>!cls.has(x)))throw Object.assign(Error(nepaliStale),{code:'smss/elective-roster-stale'});
 return [...ids].sort();
}
// Expected Main Ledger roster for a subject: elective list for 9/10 optional subjects, else the class roster.
export function expectedLedgerRoster({schoolId,classId,subjectId,subjectName,manifest,elective}){
 if(isElectiveSubject(classId,subjectName)||mayHaveSubjectList(classId,subjectName)&&elective)return verifyElectiveManifest({schoolId,classId,subjectId,manifest,elective});
 if(manifest?.schoolId!==schoolId||manifest.classId!==classId||!Array.isArray(manifest.ids))throw Error('Verified class roster required');
 return [...manifest.ids].sort();
}
// Pure plan from the complete class students and active subject catalogue.
export function planElectiveRosterManifests({schoolId,classId,manifest,students,subjects,existing=new Map(),openChoices=false}){
 if(!['9','10'].includes(classId))throw Error('Elective rosters are for Classes 9/10 only');
 if(manifest?.schoolId!==schoolId||manifest.classId!==classId||!Number.isSafeInteger(manifest.version)||!Array.isArray(manifest.ids)||!manifest.ids.length||manifest.ids.length>MAX_CLASS_STUDENTS)throw Error('Verified class roster required');
 const ids=[...manifest.ids].sort(),got=students.map(s=>s.id).sort();
 if(ids.length!==got.length||ids.some((x,i)=>x!==got[i]))throw Error('Class roster changed; reload');
 if(students.some(s=>!isActiveEnrolledStudent(s)))throw Error('Inactive student in class roster');
 const active=subjects.filter(s=>s.active===true);
 const review=reviewElectiveRosters({schoolId,classId,students,subjects:active});
 let incomplete=null;
 if(!review.summary.complete){
  const err=Error('केही विद्यार्थीको ऐच्छिक विषय छनोट छुटेको वा नमिलेको छ (छुटेको '+review.summary.missingSelections+', नमिलेको '+(review.summary.unmatchedSelections+review.summary.ambiguousSelections+review.summary.selectionWithoutSlot)+')। Students > Optional Subjects मा विषय मिलाएर फेरि प्रयास गर्नुहोस्।');
  err.code='smss/elective-selection-incomplete';err.summary=review.summary;if(!openChoices)throw err;
  incomplete=err;
 }
 const plan=[];
 for(const row of review.rows){
  if(!row.slot)continue;
  const prior=existing.get(row.subjectId)??null;
  const unchanged=!!prior&&prior.classVersion===manifest.version&&Array.isArray(prior.ids)&&prior.ids.length===row.studentIds.length&&[...prior.ids].sort().every((x,i)=>x===row.studentIds[i]);
  plan.push({subjectId:row.subjectId,name:row.name,slot:row.slot,count:row.count,ids:row.studentIds,priorVersion:prior?.version??0,unchanged,empty:row.count===0});
 }
 return openChoices?{plan,incomplete}:plan;
}
// School Admin: rebuild every optional-subject roster of one class from student choices.
export async function refreshElectiveRosterManifests({db,api,auth,actor,schoolId,classId,check=()=>{}}){
 const uid=auth?.currentUser?.uid;
 if(!uid||actor?.uid!==uid||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)throw Error('School Admin required');
 const verify=()=>{check();if(auth.currentUser?.uid!==uid||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)throw Error('School session changed')};
 const path=(...p)=>api.doc(db,'schools',schoolId,...p);
 const data=async ref=>{const s=await api.getDocFromServer(ref);verify();return s.exists()?s.data():null};
 const school=await data(path());
 if(school?.id!==schoolId||school.active!==true||school.rosterManifestMode!=='ready')throw Error('Ready class roster required');
 if(school.academicWriteFrozen!==undefined&&school.academicWriteFrozen!==false)throw Error('Term Lock: academic writes frozen');
 const manifest=await data(path('class_roster_manifests',classId));
 if(!manifest)throw Error('Verified class roster required');
 const subjectSnap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'subjects'),api.where('class','==',classId),api.limit(101)));verify();
 if(subjectSnap.docs.length>100)throw Error('Too many subjects');
 const subjects=subjectSnap.docs.map(d=>({...d.data(),id:d.id})).filter(s=>s.schoolId===schoolId&&s.class===classId);
 // One class query (not one request per student): same document reads, far fewer
 // requests and Rules lookups on the Spark quota.
 const studentSnap=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'students'),api.where('class','==',classId),api.limit(MAX_CLASS_STUDENTS+1)));verify();
 const inManifest=new Set(manifest.ids);
 const students=studentSnap.docs.filter(d=>inManifest.has(d.id)).map(d=>({...d.data(),id:d.id}));
 if(students.length!==manifest.ids.length)throw Error('Class roster changed; reload');
 const electives=subjects.filter(s=>s.active===true&&isElectiveSubject(classId,s.name));
 const existing=new Map();
 const saved=await Promise.all(electives.map(s=>data(electiveManifestRef(api,db,schoolId,classId,s.id))));
 for(const [i,s] of electives.entries())if(saved[i])existing.set(s.id,saved[i]);
 // A choice still missing is reported, but only after the lists of those who did choose are up to date.
 const {plan,incomplete}=planElectiveRosterManifests({schoolId,classId,manifest,students,subjects,existing,openChoices:true});
 const writes=plan.filter(p=>!p.unchanged&&!p.empty);
 // Lists of the other subjects (classes with a Technical stream) are only carried on to today's class list.
 const others=subjects.filter(s=>s.active===true&&!isElectiveSubject(classId,s.name)),lists=await Promise.all(others.map(s=>data(electiveManifestRef(api,db,schoolId,classId,s.id))));
 for(const [i,s] of others.entries()){
  const old=lists[i];if(!Array.isArray(old?.ids)||old.classVersion===manifest.version)continue;
  const ids=old.ids.filter(id=>inManifest.has(id));if(ids.length)writes.push({subjectId:s.id,name:s.name,ids,priorVersion:old.version});
 }
 if(writes.length){
  await api.runTransaction(db,async tx=>{
   const m=await tx.get(path('class_roster_manifests',classId));verify();
   if(!m.exists()||m.data().version!==manifest.version)throw Error('Class roster changed; try again');
   for(const p of writes){
    const [sub,cur]=await Promise.all([tx.get(path('subjects',p.subjectId)),tx.get(electiveManifestRef(api,db,schoolId,classId,p.subjectId))]);verify();
    if(!sub.exists()||sub.data().active!==true||sub.data().name!==p.name)throw Error('Subject changed; try again');
    if((cur.exists()?cur.data().version:0)!==p.priorVersion)throw Error('Elective roster changed; try again');
   }
   for(const p of writes)tx.set(electiveManifestRef(api,db,schoolId,classId,p.subjectId),{schoolId,classId,subjectId:p.subjectId,classVersion:manifest.version,version:p.priorVersion+1,ids:p.ids,updatedBy:uid,updatedAt:api.serverTimestamp()});
  },{maxAttempts:1});
 }
 verify();
 if(incomplete)throw incomplete;
 return Object.freeze({classVersion:manifest.version,subjects:plan.map(p=>Object.freeze({subjectId:p.subjectId,name:p.name,count:p.count,written:!p.unchanged&&!p.empty,empty:p.empty}))});
}
// A corrected name or a deleted student raises the class roster version, but nobody's optional
// subject changed. Carry every list that was current (fromVersion) on to the new version, without
// the deleted student, so the class marks stay usable. An already stale list is left for review.
export async function restampElectiveRosters({db,api,auth,actor,schoolId,classId,fromVersion,removedId=null,check=()=>{}}){
 const upper=isUpperClass(classId);
 if(!['9','10'].includes(classId)&&!upper||!Number.isSafeInteger(fromVersion)||fromVersion<1)return 0;
 const uid=auth?.currentUser?.uid;
 const verify=()=>{check();if(!uid||auth.currentUser?.uid!==uid||actor?.uid!==uid||actor.role!=='school_admin'||actor.active!==true||actor.schoolId!==schoolId)throw Error('School session changed')};
 verify();
 const found=await api.getDocsFromServer(api.query(api.collection(db,'schools',schoolId,'subjects'),api.where('class','==',classId)));verify();
 const subjects=found.docs.filter(d=>d.data().schoolId===schoolId&&d.data().active===true&&(upper||typeof d.data().name==='string'));
 if(!subjects.length)return 0;
 return api.runTransaction(db,async tx=>{
  const roster=await tx.get(api.doc(db,'schools',schoolId,'class_roster_manifests',classId));
  const refs=subjects.map(d=>electiveManifestRef(api,db,schoolId,classId,d.id)),lists=await Promise.all(refs.map(r=>tx.get(r)));verify();
  // One step only: if the class changed again meanwhile, the lists need the usual review.
  if(!roster.exists()||!upper&&roster.data().version!==fromVersion+1)return 0;
  const members=new Set(roster.data().ids);let n=0;
  for(const [i,snap] of lists.entries()){
   const old=snap.exists()?snap.data():null;
   if(!Array.isArray(old?.ids)||!upper&&old.classVersion!==fromVersion)continue;
   const ids=old.ids.filter(id=>id!==removedId&&(!upper||members.has(id)));
   if(upper&&ids.length===old.ids.length)continue;
   if(!ids.length)tx.delete(refs[i]);
   else if(ids.every(id=>members.has(id)))tx.set(refs[i],{schoolId,classId,subjectId:subjects[i].id,classVersion:roster.data().version,version:old.version+1,ids,updatedBy:uid,updatedAt:api.serverTimestamp()});
   else continue;
   n++;
  }
  return n;
 });
}
// After a student joins Class 9 or 10: rebuild the optional-subject lists from the choices, so the
// class marks stay open. If a choice is still missing, carry the current lists on unchanged.
export async function followNewStudentElectives({classId,fromVersion,...args}){
 if(!['9','10'].includes(classId))return;
 try{await refreshElectiveRosterManifests({...args,classId})}
 catch(e){if(e?.code!=='smss/elective-selection-incomplete')throw e;await restampElectiveRosters({...args,classId,fromVersion})}
}
// Read the elective manifest of one subject (or null when the subject is not elective).
export async function readElectiveManifestFor({db,api,schoolId,classId,subjectId,subjectName,get=r=>api.getDocFromServer(r)}){
 if(!isElectiveSubject(classId,subjectName))return null;
 const snap=await get(electiveManifestRef(api,db,schoolId,classId,subjectId));
 return snap.exists()?snap.data():null;
}
// Read one elective manifest (null when missing). Caller already knows the subject is elective.
export async function readElectiveManifest({db,api,schoolId,classId,subjectId,get=r=>api.getDocFromServer(r)}){
 const snap=await get(electiveManifestRef(api,db,schoolId,classId,subjectId));
 return snap.exists()?snap.data():null;
}
