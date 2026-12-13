// Read-only current school settings inventory for the three required terms.
// Never infer maxima, publish grades, log personal details or write Firestore.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {selectConfiguredSubjects} from '../configured-subject-scope.mjs';
import {laterTermSettingsForm} from '../later-term-settings-form.mjs';
import {createHash} from 'node:crypto';
const schoolId='300160003',projectId='smss-exam-portal-v47';
const terms=['1st','2nd','3rd','final'];
function review(subjects,settings){
 if(subjects.some(s=>s.schoolId!==schoolId||typeof s.active!=='boolean')||settings.some(s=>s.schoolId!==schoolId))throw Error('School scope');
 const classes=[...new Set(subjects.map(s=>s.class))].sort((a,b)=>String(a).localeCompare(String(b),undefined,{numeric:true}));
 const rows=[],totals=Object.fromEntries(terms.map(t=>[t,{required:0,configured:0,missing:0,invalidScopes:0}]));
 for(const classId of classes){
  const catalog=subjects.filter(s=>s.class===classId);
  const required=catalog.filter(s=>s.active===true);
  if(!required.length)continue;
  for(const examId of terms){
   const configs=settings.filter(s=>s.active===true&&s.classId===classId&&s.examId===examId);
   totals[examId].required+=required.length;
   try{
    const selected=selectConfiguredSubjects({schoolId,classId,examId,subjects:catalog,settings:configs});
    const ids=new Set(selected.subjects.map(s=>s.id));
    const missing=required.filter(s=>!ids.has(s.id)).map(s=>s.name).sort();
    rows.push({classId,examId,required:required.length,configured:ids.size,missing});
    totals[examId].configured+=ids.size;totals[examId].missing+=missing.length;
   }catch{rows.push({classId,examId,required:required.length,invalidScope:true});totals[examId].invalidScopes++}
  }
 }
 const catalogIds=new Set(subjects.map(s=>s.id));
 const orphanActiveSettings=settings.filter(s=>s.active===true&&terms.includes(s.examId)&&!catalogIds.has(s.subjectId)).length;
 return {rows,totals,orphanActiveSettings,writeAuthorized:false};
}
// Prepare the same editable proposals as the Admin class-wise settings screen.
// Existing/inactive/colliding settings are protected. This is metadata-only
// review, not a term-maxima inference or a permission to create documents.
function laterProposals(subjects,settings){
 const proposals=[],held=[],counts={};
 for(const examId of ['2nd','3rd','final']){
  const term=counts[examId]={readyForReview:0,existingProtected:0,manualReview:0};
  for(const subject of subjects.filter(s=>s.active===true&&/^(?:[1-9]|10)$/.test(s.class))){
   const classId=subject.class,subjectId=subject.id,info={classId,subject:subject.name,examId};
   const matching=t=>settings.filter(s=>s.id===classId+'_'+subjectId+'_'+t||(s.classId===classId&&s.subjectId===subjectId&&s.examId===t));
   if(matching(examId).length){term.existingProtected++;continue;}
   try{
    const first=matching('1st');
    if(first.length!==1)throw Error('Missing or ambiguous First Term');
    const p=laterTermSettingsForm({schoolId,classId,subject,first:first[0],examId});
    proposals.push({...info,settings:p.settings,theorySuggested:p.theorySuggested,requiresManualApproval:true});
    term.readyForReview++;
   }catch{held.push({...info,reason:'missing_or_incompatible_first_term'});term.manualReview++}
  }
 }
 proposals.sort((a,b)=>a.settings.id.localeCompare(b.settings.id));
 const digest=createHash('sha256').update(JSON.stringify(proposals.map(p=>p.settings))).digest('hex');
 return {counts,proposals,held,digest,writeAuthorized:false,termMaximaVerified:false};
}
if(process.argv[2]==='--self-test'){
 const subjects=[{id:'math',schoolId,class:'6',name:'Mathematics',active:true},{id:'local',schoolId,class:'6',name:'Local',active:true}];
 const config={id:'6_math_1st',schoolId,classId:'6',subjectId:'math',examId:'1st',active:true,components:[{key:'a',name:'Assessment',fullMarks:40}]};
 const r=review(subjects,[config]);
 assert.equal(r.totals['1st'].configured,1);assert.equal(r.totals['2nd'].missing,2);
 assert.deepEqual(r.rows[0].missing,['Local']);
 assert.equal(review(subjects,[{...config,id:'invalid'}]).totals['1st'].invalidScopes,1);
 assert.equal(r.writeAuthorized,false);
 console.log('PASS three-term inventory, exact IDs, missing Settings and invalid scope guards');
 const first={...config,components:[{key:'p',name:'Participation',fullMarks:4},{key:'pr',name:'Practical/Project',fullMarks:36},{key:'t',name:'First Term Examination',fullMarks:10}]};
 const p=laterProposals(subjects,[first]);
 assert.equal(p.proposals.length,3);
 assert.equal(p.held.length,3);
 assert.equal(p.writeAuthorized,false);
 assert.equal(p.termMaximaVerified,false);
 assert.deepEqual(p.proposals.find(x=>x.examId==='2nd').settings.components.map(c=>c.fullMarks),[4,36,10]);
 assert.equal(p.proposals.find(x=>x.examId==='final').theorySuggested,true);
 assert.equal(laterProposals(subjects,[first,{...first,id:'6_math_2nd',examId:'2nd',active:false}]).counts['2nd'].existingProtected,1);
 assert.equal(laterProposals(subjects,[first,{...first,id:'duplicate'}]).proposals.length,0);
 console.log('PASS later-term review proposals: explicit review, all three terms, missing and ambiguous sources and protected existing targets');
}else{
 if(process.env.GITHUB_ACTIONS!=='true'||process.env.GITHUB_REPOSITORY!=='Babu3211/School-Exam-Portal'||process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||process.env.FIRESTORE_EMULATOR_HOST||process.env.FIREBASE_AUTH_EMULATOR_HOST)throw Error('Exact V47 scope required');
 const raw=JSON.parse(process.env.V47_TARGET_AUDIT_CREDENTIAL??'null');delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 if(raw?.project_id!==projectId||raw.type!=='service_account')throw Error('Dedicated V47 credential required');
 const req=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
 const {cert,initializeApp,deleteApp}=req('firebase-admin/app'),{getFirestore}=req('firebase-admin/firestore');
 const app=initializeApp({projectId,credential:cert(raw)},'three-term-settings-review');
 try{
  const db=getFirestore(app),school=db.collection('schools').doc(schoolId);
  const result=await db.runTransaction(async tx=>{
   const registry=await tx.get(school);
   if(registry.data()?.id!==schoolId||registry.data()?.active!==true)throw Error('School scope');
   const list=async(name,cap,fields)=>{const snap=await tx.get(school.collection(name).limit(cap+1).select(...fields));if(snap.size>cap)throw Error('Inventory cap');return snap.docs.map(d=>({...d.data(),id:d.id}))};
   const [subjects,settings]=await Promise.all([list('subjects',300,['schoolId','class','name','active']),list('mark_settings',1000,['schoolId','classId','subjectId','examId','active','components'])]);
   return {...review(subjects,settings),later:laterProposals(subjects,settings)};
  },{readOnly:true});
  console.log('THREE TERM SETTINGS COVERAGE: '+JSON.stringify(result.totals));
  console.log('ORPHAN ACTIVE SETTINGS: '+result.orphanActiveSettings);
  for(const row of result.rows)if(row.invalidScope||row.missing.length)console.log('MISSING OR INVALID SETTINGS: '+JSON.stringify(row));
  console.log('LATER TERM EDITABLE PROPOSAL COUNTS: '+JSON.stringify(result.later.counts));
  for(const p of result.later.proposals)console.log('TERM PROPOSAL — NOT APPROVED: '+JSON.stringify({classId:p.classId,subject:p.subject,examId:p.examId,components:p.settings.components,theorySuggested:p.theorySuggested}));
  for(const h of result.later.held)console.log('TERM MANUAL REVIEW: '+JSON.stringify(h));
  console.log('LATER TERM PROPOSAL DIGEST: '+result.later.digest+'; writeAuthorized=false; termMaximaVerified=false');
  console.log('READ ONLY: no student records, marks, writes, or automatic maxima. Missing settings require school confirmation.');
 }catch(e){console.error('Settings audit blocked: '+String(e?.code??'guard').replace(/[^A-Za-z0-9_-]/g,'').slice(0,60));process.exitCode=1}
 finally{await deleteApp(app)}
}
