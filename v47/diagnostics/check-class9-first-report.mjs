// Bounded target-only diagnosis for the actual Class 9 First Term report.
// No credentials printed, no pupil names, scores, IDs, source access or writes.
import {createRequire} from 'node:module';
import {reviewElectiveRosters} from '../elective-roster-review.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003',classId='9',term='1st';
if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_WORKFLOW_REF!=='Babu3211/School-Exam-Portal/.github/workflows/v47-class9-first-report-check.yml@refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact target-only diagnostic context required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-class9-report-check');
try{
 const db=getFirestore(app);if(db.projectId!==projectId)throw Error('Wrong project');
 const root=db.doc('schools/'+schoolId);
 const result=await db.runTransaction(async tx=>{
  const school=await tx.get(root);
  if(!school.exists||school.data().id!==schoolId||school.data().active!==true)throw Error('Active school required');
  const query=(name,cap)=>root.collection(name).where('class','==',classId).orderBy('__name__').limit(cap+1);
  const students=await tx.get(query('students',100).select('schoolId','class','active','status','isActive','enrollmentStatus','optionalSubject1','optionalSubject2'));
  const subjects=await tx.get(query('subjects',30).select('schoolId','class','active','name','creditHour'));
  const marks=await tx.get(root.collection('marks').where('class','==',classId).where('term','==',term).orderBy('__name__').limit(401).select('schoolId','class','term','examId','studentId','subjectId','subject'));
  if(students.size<1||students.size>100||subjects.size<1||subjects.size>30||marks.size>400)throw Error('Diagnostic bounds exceeded');
  const roster=students.docs.map(d=>({...d.data(),id:d.id})),catalog=subjects.docs.map(d=>({...d.data(),id:d.id}));
  if([...roster,...catalog].some(r=>r.schoolId!==schoolId||r.class!==classId)||catalog.some(r=>typeof r.active!=='boolean'))throw Error('Unexpected school/class identity');
  const active=catalog.filter(r=>r.active===true),review=reviewElectiveRosters({schoolId,classId,students:roster,subjects:active});
  const pairs=new Set(review.rows.flatMap(r=>r.studentIds.map(id=>JSON.stringify([id,r.subjectId]))));
  const byStudent=new Set(roster.map(r=>r.id)),bySubject=new Map(catalog.map(r=>[r.id,r]));
  const exams=new Map();
  for(const doc of marks.docs){
   const m=doc.data();
   if(m.schoolId!==schoolId||m.class!==classId||m.term!==term)throw Error('Unexpected mark scope');
   const exam=typeof m.examId==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(m.examId)?m.examId:'[invalid]';
   if(!exams.has(exam))exams.set(exam,{seen:new Set(),records:0,missingIdentity:0,duplicatePairs:0,outsideEnrollment:0,subjectLabelMismatch:0});
   const e=exams.get(exam);e.records++;
   if(!byStudent.has(m.studentId)||!bySubject.has(m.subjectId)){e.missingIdentity++;continue}
   const pair=JSON.stringify([m.studentId,m.subjectId]);
   if(e.seen.has(pair))e.duplicatePairs++;
   e.seen.add(pair);
   if(!pairs.has(pair))e.outsideEnrollment++;
   if(m.subject!==bySubject.get(m.subjectId).name)e.subjectLabelMismatch++;
  }
  const summary=[...exams.values()].map(({seen,...e})=>({...e,expectedPairs:pairs.size,missingExpectedPairs:[...pairs].filter(p=>!seen.has(p)).length}));
  return {schoolId,classId,term,students:roster.length,registeredSubjects:catalog.length,activeSubjects:active.length,selectionFieldsPresent:roster.filter(s=>typeof s.optionalSubject1==='string'&&typeof s.optionalSubject2==='string').length,selectionReview:review.summary,subjectEnrollmentCounts:review.rows.map(r=>({slot:r.slot,count:r.count})),expectedPairs:pairs.size,marks:marks.size,examGroups:summary,readOnly:true,writeAuthorized:false};
 },{readOnly:true});
 console.log('CLASS9 FIRST TERM REPORT DIAGNOSIS: '+JSON.stringify(result));
 console.log('ZERO WRITES; V47 ONLY; NO PUPIL IDENTITIES, MARKS VALUES OR SOURCE ACCESS');
}catch(e){console.error('Report diagnostic stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}finally{await deleteApp(app)}
