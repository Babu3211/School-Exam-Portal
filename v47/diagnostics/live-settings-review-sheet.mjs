// Bounded V47 subject/settings metadata only. No student, marks, Auth,
// drafts or roster reads; no database writes. Independent V46 parity pending.
import {createRequire} from 'node:module';
import {appendFileSync} from 'node:fs';
import {firstTermSettingsReviewSheet,unresolvedFirstTermSettings} from './first-term-settings-proposal.mjs';
const projectId='smss-exam-portal-v47',schoolId='300160003';
if(process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 scope required');
const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
const key=JSON.parse(raw??'null');
if(key?.type!=='service_account'||key.project_id!==projectId)throw Error('Dedicated V47 credential required');
const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,cert,deleteApp}=requireAdmin('firebase-admin/app');
const {getFirestore}=requireAdmin('firebase-admin/firestore');
const app=initializeApp({projectId,credential:cert(key)},'v47-settings-review-sheet');
try{
 const db=getFirestore(app),registry=db.doc('schools/'+schoolId);
 if(db.projectId!==projectId)throw Error('Wrong project');
 const sheet=await db.runTransaction(async tx=>{
  const school=await tx.get(registry);
  if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true)throw Error('Active school required');
  const list=async(name,cap,fields)=>{
   const snap=await tx.get(registry.collection(name).limit(cap+1).select(...fields));
   if(snap.size>cap)throw Error('Inventory cap');
   return snap.docs.map(d=>({id:d.id,fields:d.data()}));
  };
  const [subjects,settings]=await Promise.all([list('subjects',1000,['schoolId','class','name','active']),list('mark_settings',4000,['schoolId','id','classId','subjectId','examId','active','components','classGroup','className','subject','totalFullMarks','term','examName'])]);
  const args={schoolId,subjects,settings};
  return {full:firstTermSettingsReviewSheet(args),unresolved:unresolvedFirstTermSettings(args)};
 },{readOnly:true});
 const {full,unresolved}=sheet;
 console.log('FULL SETTINGS REVIEW: '+JSON.stringify({...full,rows:undefined}));
 for(const row of full.rows)console.log('SUBJECT REVIEW: '+JSON.stringify(row));
 console.log('UNRESOLVED SETTINGS REVIEW: '+JSON.stringify({...unresolved,rows:undefined}));
 for(const row of unresolved.rows)console.log('UNRESOLVED SUBJECT: '+JSON.stringify(row));
 // Markdown cells contain school configuration labels only; escape HTML,
 // Markdown delimiters and control characters. No marks or pupil identities.
 const cell=value=>String(value??'—').replace(/[\u0000-\u001f\u007f]/g,' ').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/\|/g,'&#124;').replace(/\[/g,'&#91;').replace(/\]/g,'&#93;').replace(/`/g,'&#96;').replace(/\*/g,'&#42;').replace(/_/g,'&#95;').slice(0,2000);
 const totals=Object.fromEntries(['existing_protected','review_candidate','manual_review_required'].map(status=>[status,full.rows.filter(r=>r.status===status).length]));
 if(process.env.GITHUB_STEP_SUMMARY){
  const lines=['# First Term 2083 — Settings review only','School: '+schoolId,'','Existing protected: '+totals.existing_protected+'; review candidates: '+totals.review_candidate+'; unresolved: '+totals.manual_review_required,'','Proposal digest: `'+full.proposalDigest+'`','','**No writes. No V46 source comparison. Not approved for installation or official results.**','','| Class | Subject | Status | Existing source | Components | Achievement count | Proposed full marks |','| --- | --- | --- | --- | --- | --- | --- |'];
  for(const row of full.rows)lines.push('| '+[row.classId,row.subject,row.status,[row.sourceScope,row.sourceSubject].filter(Boolean).join(' / '),row.components?.map(c=>c.name+': '+c.fullMarks).join('; '),row.learningAchievementCount,row.totalFullMarks].map(cell).join(' | ')+' |');
  lines.push('','## Unresolved subjects','| Class | Subject | Reason |','| --- | --- | --- |');
  for(const row of unresolved.rows)lines.push('| '+[row.classId,row.subject,row.reason].map(cell).join(' | ')+' |');
  lines.push('','Existing protected Settings are not modified. Unresolved maxima are not guessed. Review the proposed full marks against the school-approved term configuration before any create-only action.');
  appendFileSync(process.env.GITHUB_STEP_SUMMARY,lines.join('\n')+'\n');
 }
 console.log('ZERO WRITES; NO STUDENT OR MARK READS; V46 SOURCE COMPARISON AND APPROVAL PENDING');
}catch(e){console.error('Settings review stopped: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
finally{await deleteApp(app)}
