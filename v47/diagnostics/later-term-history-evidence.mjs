// Read-only evidence: exact saved historical component maxima by term.
// Never use first-term maxima as a substitute for a later term. Primary
// individual achievement maxima do not establish the school's setting cap.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {createHash} from 'node:crypto';
import {iemisComponentKey} from '../iemis-ledger.js';
import {legacySettingsSubjectKey} from '../preview-v46-mark-settings-migration.mjs';
import {prepareNewSubjectExamSettings} from '../create-subject-exam-settings.mjs';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {resolveScopedReportExam} from '../scoped-legacy-report-exam.mjs';
import {configuredReportEnrollment} from '../elective-roster-display.mjs';
const schoolId='300160003',projectId='smss-exam-portal-v47',terms=['2nd','final'];
const termKeys={'2nd':'second',final:'annual'};
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
function componentsFromHistory(rows,examId){
 const required=examId==='final'?['participation','practical','term','theory']:['participation','practical','term'];
 const names={participation:'Participation',practical:'Practical/Project',term:examId==='final'?'Total of Term':'Second Term Examination',theory:'TH (Theory)'};
 if(!rows.length)throw Error('No historical marks');
 let baseline;
 for(const r of rows){
  if(!Array.isArray(r.scores)||r.scores.length!==required.length)throw Error('Incomplete component schema');
  const map=new Map();
  for(const score of r.scores){
   const key=iemisComponentKey(score.name);
   if(!required.includes(key)||map.has(key)||typeof score.fullMarks!=='number'||!Number.isFinite(score.fullMarks)||score.fullMarks<=0)throw Error('Invalid historical component');
   map.set(key,score.fullMarks);
  }
  const values=required.map(key=>map.get(key));
  if(baseline&&!same(values,baseline))throw Error('Conflicting historical maxima');
  baseline=values;
 }
 return required.map((key,i)=>({key,name:names[key],fullMarks:baseline[i]}));
}
async function plan({subjects,settings,students,marks,exams}){
 if([subjects,settings,students,marks,exams].some(rows=>rows.some(r=>r.schoolId!==schoolId)))throw Error('Foreign school record');
 const proposals=[],counts={},held=[];
 for(const term of terms){
  counts[term]={missing:0,primaryManual:0,completeHistory:0,partialHistory:0,noHistory:0,conflict:0,rosterUnverified:0,existingProtected:0};
  const c=counts[term];
  for(const subject of subjects.filter(s=>s.active===true&&/^(?:[1-9]|10)$/.test(s.class))){
   const classId=subject.class,subjectId=subject.id,id=classId+'_'+subjectId+'_'+term;
   if(settings.some(s=>s.id===id||(s.classId===classId&&s.subjectId===subjectId&&s.examId===term))){c.existingProtected++;continue}
   c.missing++;
   const info={classId,subject:subject.name,term};
   if(Number(classId)<=5){c.primaryManual++;continue}
   const rows=marks.filter(r=>r.class===classId&&r.subjectId===subjectId&&r.term===term);
   if(!rows.length){c.noHistory++;continue}
   let ids;
   try{
    const roster=students.filter(s=>s.class===classId);
    const catalog=subjects.filter(s=>s.class===classId&&s.active===true);
    if(!roster.length||roster.some(s=>s.active!==true))throw Error('Roster');
    ids=configuredReportEnrollment({schoolId,classId,students:roster,subjects:[subject],registeredSubjects:catalog}).get(subjectId);
    if(!ids?.length)throw Error('Roster');
   }catch{c.rosterUnverified++;held.push({...info,reason:'roster_unverified'});continue}
   try{
    const nameKey=legacySettingsSubjectKey(subject.name,classId);
    if(!nameKey||rows.some(r=>String(r.academicYear)!=='2083'||r.termKey!==termKeys[term]||legacySettingsSubjectKey(r.subject,classId)!==nameKey))throw Error('Historical identity');
    await resolveScopedReportExam({schoolId,classNo:classId,term,records:rows,readDocument:async path=>exams.find(e=>e.id===path.split('/').pop())??null,assertCurrent:()=>{}});
    const components=componentsFromHistory(rows,term);
    const config=prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId:term,components});
    const checked=prepareLegacyDraftPrefill({settings:config,studentIds:ids,history:{schoolId,classId,subjectId,term,readOnly:true,publicationAllowed:false,rows}});
    if(checked.skipped||checked.loaded!==rows.length)throw Error('Historical values or enrollment conflict');
    if(checked.loaded!==ids.length){c.partialHistory++;held.push({...info,reason:'partial_history',recordCount:checked.loaded,rosterCount:ids.length});continue}
    c.completeHistory++;
    proposals.push({config,review:{...info,components:components.map(({name,fullMarks})=>({name,fullMarks})),rosterCount:ids.length}});
   }catch{c.conflict++;held.push({...info,reason:'history_conflict'})}
  }
 }
 proposals.sort((a,b)=>a.config.id.localeCompare(b.config.id));
 const digest=createHash('sha256').update(JSON.stringify(proposals.map(p=>p.config))).digest('hex');
 return {counts,reviewCandidates:proposals.map(p=>p.review),held,digest,writeAuthorized:false,sourceV46Compared:false};
}
if(process.argv[2]==='--self-test'){
 const rows=[{scores:[{name:'Participation',fullMarks:4},{name:'Practical/Project',fullMarks:36},{name:'Second Term Examination',fullMarks:10}]}];
 assert.deepEqual(componentsFromHistory(rows,'2nd').map(c=>c.fullMarks),[4,36,10]);
 assert.throws(()=>componentsFromHistory(rows,'final'),/Incomplete/);
 assert.throws(()=>componentsFromHistory([...rows,{scores:rows[0].scores.map((s,i)=>({...s,fullMarks:i===0?3:s.fullMarks}))}],'2nd'),/Conflicting/);
 const empty=await plan({subjects:[{id:'math',schoolId,class:'6',name:'Math',active:true}],settings:[],students:[],marks:[],exams:[]});
 assert.equal(empty.counts['2nd'].noHistory,1);assert.equal(empty.counts.final.noHistory,1);assert.equal(empty.writeAuthorized,false);
 console.log('PASS exact later-term historical maxima, conflict and missing final theory guards');
}else{
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 scope required');
 const raw=JSON.parse(process.env.V47_TARGET_AUDIT_CREDENTIAL??'null');delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 if(raw?.project_id!==projectId||raw.type!=='service_account')throw Error('Dedicated credential required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const app=initializeApp({projectId,credential:cert(raw)},'later-term-history-evidence');
 try{
  const db=getFirestore(app),school=db.collection('schools').doc(schoolId);
  const result=await db.runTransaction(async tx=>{
   const registry=await tx.get(school);
   if(registry.data()?.id!==schoolId||registry.data()?.active!==true)throw Error('School scope');
   const list=async(q,cap,fields)=>{const snap=await tx.get(q.limit(cap+1).select(...fields));if(snap.size>cap)throw Error('Inventory cap');return snap.docs.map(d=>({...d.data(),id:d.id}))};
   const [subjects,settings,students,exams,...history]=await Promise.all([
    list(school.collection('subjects'),300,['schoolId','class','name','active']),
    list(school.collection('mark_settings'),1000,['schoolId','classId','subjectId','examId','active']),
    list(school.collection('students'),300,['schoolId','class','active','optionalSubject1','optionalSubject2']),
    list(school.collection('exams'),500,['schoolId','class','term','termKey','academicYear','active']),
    ...terms.map(t=>list(school.collection('marks').where('term','==',t),2500,['schoolId','class','subject','subjectId','term','termKey','academicYear','examId','studentId','isAbsent','scores','totalObtained','totalFullMarks']))
   ]);
   return plan({subjects,settings,students:students.map(s=>({...s,active:s.active===undefined?true:s.active})),marks:history.flat(),exams});
  },{readOnly:true});
  console.log('LATER TERM HISTORY COVERAGE: '+JSON.stringify(result.counts));
  for(const candidate of result.reviewCandidates)console.log('LATER TERM REVIEW CANDIDATE: '+JSON.stringify(candidate));
  for(const held of result.held)console.log('LATER TERM HELD: '+JSON.stringify(held));
  console.log('LATER TERM PLAN: '+JSON.stringify({count:result.reviewCandidates.length,digest:result.digest,writeAuthorized:false,sourceV46Compared:false}));
  console.log('READ ONLY: historical component evidence; no grades or settings written; primary settings and all term assignments require school confirmation.');
 }catch(e){console.error('Later term history audit blocked: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
 finally{await deleteApp(app)}
}
