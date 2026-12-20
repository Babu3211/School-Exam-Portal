import {MAX_CLASS_STUDENTS,classLimitMessage} from './class-size-limit.mjs';
import {assertAcademicWritesOpen} from './server-academic-write-fence.mjs';
// Trusted Admin SDK only. No migration, update or overwrite. Review and
// commit use the same authoritative transaction; caller verifies the ID token.
import {createHash} from 'node:crypto';
import {validateSchoolId} from './school-paths.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {mapV46StudentExcelRows} from './v46-student-import-mapping.mjs';
import {isActiveEnrolledStudent} from './student-enrollment-status.mjs';
import {buildDisplayRosterCandidate,materializeDisplayRoster} from './display-roster-candidate.mjs';
import {studentDisplayName} from './student-display-name.mjs';

export const MAX_ATOMIC_STUDENT_IMPORT=100;
const MAX_EXISTING=5000;
const segment=/^[A-Za-z0-9_-]{1,128}$/;
const sha=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const normalized=v=>{
 if(v==null)return '';
 if(typeof v!=='string'&&!(typeof v==='number'&&Number.isSafeInteger(v)))throw Error('Invalid existing student identity');
 return String(v).normalize('NFC').trim();
};
const idKeys=['studentIemisId','studentIEMISId','iemisId','studentIemisNo','iemisStudentNo'];
const admissionKeys=['admissionNo','admissionNumber'];
const identities=(record,keys)=>[...new Set(keys.map(k=>normalized(record[k])).filter(Boolean))].sort();
const getValue=s=>s?.exists===true?s.data():null;

export async function reviewOrImportStudents({firestore,schoolId,actorUid,cells,reviewDigest=null}){
 validateSchoolId(schoolId);
 if(typeof actorUid!=='string'||!segment.test(actorUid))throw Error('Verified actor required');
 if(reviewDigest!==null&&(typeof reviewDigest!=='string'||!/^[a-f0-9]{64}$/.test(reviewDigest)))throw Error('Invalid review digest');
 if(!Array.isArray(cells)||cells.length<2||cells.length>MAX_ATOMIC_STUDENT_IMPORT+1)throw Error('Review 1–100 Excel rows at a time');
 if(typeof firestore?.runTransaction!=='function'||typeof firestore?.collection!=='function'||typeof firestore?.doc!=='function')throw Error('Trusted Firestore required');
 const report=mapV46StudentExcelRows({headers:cells[0],rows:cells.slice(1),schoolId});
 if(!report.ready||!report.accepted.length)throw Error('Correct all Excel errors before import');
 const requested=report.accepted.map(({student})=>{
  const id=normalized(student.studentIemisId),admission=normalized(student.admissionNo);
  if(!id&&!admission)throw Error('Each imported student requires IEMIS ID or Admission Number');
  // Deterministic IDs additionally prevent a repeat create after a lost response.
  return {id:'import_'+sha(id?['iemis',id]:['admission',admission]),data:{...student,schoolId,active:true}};
 });
 const ref=(...parts)=>firestore.doc(['schools',schoolId,...parts].join('/'));
 const classes=[...new Set(requested.map(r=>r.data.class))].sort();
 return firestore.runTransaction(async tx=>{
  const school=getValue(await tx.get(ref())),member=getValue(await tx.get(ref('members',actorUid)));
  if(school?.id!==schoolId||school.active!==true||member?.uid!==actorUid||member.schoolId!==schoolId||member.active!==true||member.role!=='school_admin')throw Error('Active School Admin required');
  assertAcademicWritesOpen(school);
  const mode=school.rosterManifestMode??'legacy';
  if(!['legacy','ready'].includes(mode))throw Error('Roster setup is locked');
  const query=firestore.collection('schools/'+schoolId+'/students').orderBy('__name__').limit(MAX_EXISTING+1);
  const snapshot=await tx.get(query);
  if(!Array.isArray(snapshot?.docs)||snapshot.docs.length+requested.length>MAX_EXISTING)throw Error('Complete roster unavailable or school import limit exceeded');
  const usedIds=new Set(),usedAdmissions=new Set(),existing=new Map(),identityState=[];
  for(const doc of snapshot.docs){
   const data=doc.data();
   if(typeof doc.id!=='string'||!segment.test(doc.id)||doc.ref?.path!==ref('students',doc.id).path||data?.schoolId!==schoolId||!validSchoolClass(data.class)||existing.has(doc.id))throw Error('Foreign or invalid student roster');
   const ids=identities(data,idKeys),admissions=identities(data,admissionKeys);
   ids.forEach(id=>usedIds.add(id));admissions.forEach(id=>usedAdmissions.add(id));
   existing.set(doc.id,{...data,id:doc.id});
   identityState.push([doc.id,data.class,isActiveEnrolledStudent(data),ids,admissions]);
  }
  const newIds=new Set();
  for(const {id,data} of requested){
   const studentId=normalized(data.studentIemisId),admission=normalized(data.admissionNo);
   if(existing.has(id)||newIds.has(id)||studentId&&usedIds.has(studentId)||admission&&usedAdmissions.has(admission))throw Error('Duplicate student identity; no import');
   newIds.add(id);if(studentId)usedIds.add(studentId);if(admission)usedAdmissions.add(admission);
  }
  const manifests=[];
  for(const cls of classes){
   const active=[...existing.values()].filter(s=>s.class===cls&&isActiveEnrolledStudent(s));
   const added=requested.filter(s=>s.data.class===cls).map(s=>({...s.data,id:s.id}));
   if(active.length+added.length>MAX_CLASS_STUDENTS)throw Error(classLimitMessage()+' (Class '+cls+': '+(active.length+added.length)+')');
   if(mode==='ready'){
    const target=ref('class_roster_manifests',cls),current=getValue(await tx.get(target));
    if(!current||current.schoolId!==schoolId||current.classId!==cls||!Number.isSafeInteger(current.version)||current.version<1||current.version>=Number.MAX_SAFE_INTEGER||!Array.isArray(current.ids)||JSON.stringify(current.ids)!==JSON.stringify(active.map(s=>s.id).sort()))throw Error('Verified roster manifest mismatch; no import');
    const named=Object.hasOwn(current,'names');
    if(named){
     if(active.length){
      materializeDisplayRoster({schoolId,classId:cls,manifest:current,expectedIds:active.map(s=>s.id),expectedVersion:current.version});
      if(active.some(s=>current.names[s.id]!==studentDisplayName(s)))throw Error('Verified roster names changed');
     }else if(!current.names||typeof current.names!=='object'||Array.isArray(current.names)||Object.keys(current.names).length)throw Error('Invalid empty roster names');
    }
    const next=named?buildDisplayRosterCandidate({schoolId,classId:cls,students:[...active,...added],version:current.version+1}):{schoolId,classId:cls,version:current.version+1,ids:[...active,...added].map(s=>s.id).sort()};
    manifests.push({target,current,next});
   }
  }
  const digest=sha({schoolId,actorUid,mode,requested,existing:identityState.sort((a,b)=>a[0].localeCompare(b[0])),manifests:manifests.map(m=>m.current)});
  if(reviewDigest===null)return {schoolId,count:requested.length,classes,committed:false,reviewDigest:digest};
  if(reviewDigest!==digest)throw Error('School roster changed after review; review again');
  // All reads above are in the same Admin SDK transaction. Create-only
  // student writes and affected roster manifests commit together or not at all.
  for(const {id,data} of requested)tx.create(ref('students',id),data);
  for(const {target,next} of manifests)tx.set(target,next);
  return {schoolId,count:requested.length,classes,committed:true};
 });
}
