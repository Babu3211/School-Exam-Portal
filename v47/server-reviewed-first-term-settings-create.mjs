import {assertAcademicWritesOpen} from './server-academic-write-fence.mjs';
// Trusted operator only; never imported by browser or automatic deployment.
// All inventory reads and create-only writes share a single transaction.
// The caller must separately authorize exact school, reviewed digest and scope.
import {prepareExactFirstTermSettingsCreation} from './diagnostics/first-term-history-evidence.mjs';
export async function createReviewedFirstTermSettings({firestore,projectId,schoolId,expectedDigest,expectedScopes,approval}){
 if(!['smss-v47-marks-local-ci','smss-exam-portal-v47'].includes(projectId)||firestore?.projectId!==projectId||!/^\d{5,20}$/.test(schoolId)||approval!=='CREATE REVIEWED FIRST TERM SETTINGS ONLY')throw Error('Exact trusted settings scope required');
 const local=projectId==='smss-v47-marks-local-ci';
 if(local?!['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST):Boolean(process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)||schoolId!=='300160003')throw Error('Wrong execution environment');
 if(!Array.isArray(expectedScopes)||expectedScopes.length<1||expectedScopes.length>5||expectedScopes.some(s=>!s||!['6','7','8','9','10'].includes(s.classId)||typeof s.subject!=='string'||!s.subject.trim())||new Set(expectedScopes.map(s=>JSON.stringify([s.classId,s.subject]))).size!==expectedScopes.length)throw Error('Exact reviewed subject scopes required');
 const root=firestore.doc('schools/'+schoolId);
 return firestore.runTransaction(async tx=>{
  const school=await tx.get(root);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.rosterManifestMode!=='ready')throw Error('Active ready school required');
  assertAcademicWritesOpen(school.data());
  const list=async(name,cap,fields,term=false)=>{
   let q=root.collection(name);
   if(term)q=q.where('term','==','1st');
   const snap=await tx.get(q.limit(cap+1).select(...fields));
   if(snap.size>cap)throw Error('Inventory cap');
   return snap.docs.map(d=>({id:d.id,fields:d.data()}));
  };
  const [subjects,settings,manifests,marks,exams]=await Promise.all([
   list('subjects',1000,['schoolId','class','name','active']),
   list('mark_settings',4000,['schoolId','id','classId','subjectId','examId','active','components','classGroup','className','subject','totalFullMarks','term','examName']),
   list('class_roster_manifests',15,['schoolId','classId','ids']),
   list('marks',3000,['schoolId','class','subject','subjectId','term','termKey','academicYear','examId','studentId','isAbsent','scores','totalObtained','totalFullMarks'],true),
   list('exams',500,['schoolId','class','term','termKey','academicYear','active'])
  ]);
  const plan=await prepareExactFirstTermSettingsCreation({schoolId,subjects,settings,manifests,marks,exams,expectedDigest,expectedCount:expectedScopes.length});
  const scopeKey=s=>JSON.stringify([s.classId,s.subject]);
  const actual=plan.createOnly.map(s=>({classId:s.classId,subject:subjects.find(r=>r.id===s.subjectId)?.fields.name}));
  if(actual.map(scopeKey).sort().join('\n')!==expectedScopes.map(scopeKey).sort().join('\n'))throw Error('Reviewed subject scope changed');
  // Explicit create preconditions; no set/update/delete, no pupil or marks writes.
  for(const s of plan.createOnly)tx.create(root.collection('mark_settings').doc(s.id),s);
  return {schoolId,term:'1st',createdCount:plan.count,digest:plan.digest,scopes:actual,sourceV46Compared:false,publicationAuthorized:false,productionApproved:false};
 });
}
