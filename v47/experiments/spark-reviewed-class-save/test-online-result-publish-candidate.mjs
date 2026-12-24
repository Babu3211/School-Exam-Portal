// Emulator only: V47 Online Result publication with secret Result Codes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {accountsBookCandidateRules as onlineResultCandidateRules} from '../../diagnostics/accounts-book-candidate-rules.mjs';
import {publishClassOnlineResult,unpublishClassOnlineResult,ensureResultCodes,withdrawStudentsOnlineResult} from '../../online-result-publish.mjs';
import {openSealedSheet,resultDocumentId} from '../../online-result-seal.mjs';
import {prepareConfiguredGradeReview} from '../../configured-grade-review.mjs';
import {iemisEntrySchema} from '../../iemis-entry.js';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const rules=onlineResultCandidateRules();
assert.equal((await import('../../diagnostics/assessment-delete-candidate-rules.mjs')).assessmentDeleteCandidateRules(),readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8'),'canonical Rules must equal the candidate chain head');
const schoolId='300160003',classId='7',term='1st',year='2083',scopeId=year+'_'+classId+'_'+term;
const env=await initializeTestEnvironment({projectId:'demo-v47-online-result',firestore:{rules}});
const p=(db,...x)=>api.doc(db,'schools',schoolId,...x);
const adminDb=env.authenticatedContext('admin').firestore(),teacherDb=env.authenticatedContext('teacherA').firestore(),publicDb=env.unauthenticatedContext().firestore();
const admin={uid:'admin',schoolId,role:'school_admin',active:true},auth={currentUser:{uid:'admin'}};
const names={s1:'Babukrishna Khanal',s2:'Bal Bahadur Khatri',s3:'Gita Rai'};
const students=['s1','s2','s3'].map((id,i)=>({id,schoolId,class:classId,active:true,name:names[id],nameEnglish:names[id],rollNo:i+1,symbolNo:String(100+i)}));
const subjects=[['Nepali',5],['English',5],['Mathematics',5]].map(([name,creditHour],i)=>({id:'sub'+i,name,creditHour,schoolId,class:classId,active:true}));
const bySubject=new Map(subjects.map((sub,j)=>{
 const comps=iemisEntrySchema(classId,'first',sub.name).filter(x=>!x.readonly).map(x=>({key:x.key,name:x.name,fullMarks:x.max}));
 return [sub.id,{components:comps,entries:students.map((st,i)=>{const values=Object.fromEntries(comps.map(c=>[c.key,Math.round(c.fullMarks*(0.6+0.1*i+0.05*j)*2)/2]));return {studentId:st.id,isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}})}];
}));
const report=prepareConfiguredGradeReview({schoolId,school:{nameEnglish:'Online Result Test School'},classNo:classId,term,students,subjects,bySubject});
assert.equal(report.summary.complete,true);
const expiresAt=new Date(Date.now()+86400000*30);
const publicRead=async(sid,collection,id)=>{const s=await api.getDoc(api.doc(publicDb,'schools',sid,collection,id));return s.exists()?s.data():null};
const publicCatalog=async()=>(await api.getDoc(p(publicDb,'released_exam_catalog','current'))).data();
const publish=()=>publishClassOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,report,expiresAt});
let stage='seed';
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore(),set=(x,d)=>api.setDoc(p(db,...x),d);
  await set([],{id:schoolId,active:true,rosterManifestMode:'ready',academicWriteFrozen:false});
  for(const [uid,role] of [['admin','school_admin'],['teacherA','teacher'],['viewer','viewer']])await set(['members',uid],{uid,schoolId,role,active:true});
  for(const st of students)await set(['students',st.id],st);
 });

 stage='Publication stays closed until Super Admin enables the school flag';
 await assert.rejects(publish(),/Super Admin/);
 await assertFails(api.setDoc(p(adminDb,'released_exam_catalog','current'),{schoolId,active:true,expiresAt:api.Timestamp.fromDate(expiresAt),exams:[],versions:{},updatedBy:'admin',updatedAt:api.serverTimestamp()}));
 await env.withSecurityRulesDisabled(c=>api.updateDoc(p(c.firestore()),{onlineResultPublishingEnabled:true}));

 stage='Result Codes (name letters + class) are private to School Admin';
 const {codes}=await ensureResultCodes({db:adminDb,api,auth,actor:admin,schoolId,classId,students});
 assert.deepEqual(Object.fromEntries(codes),{s1:'BAKH-7',s2:'BAKH-7-2',s3:'GIRA-7'});
 const codeDoc=c=>({schoolId,classId:c,codes:{s1:'BAKH-7'},updatedBy:'admin',updatedAt:api.serverTimestamp()});
 await assertFails(api.getDoc(p(teacherDb,'result_codes',classId)));
 await assertFails(api.getDoc(p(publicDb,'result_codes',classId)));
 await assertFails(api.setDoc(p(teacherDb,'result_codes',classId),{...codeDoc(classId),updatedBy:'teacherA'}));
 await assertFails(api.setDoc(p(adminDb,'result_codes','11'),codeDoc('11')));                     // not Class 1–10
 await assertFails(api.setDoc(p(adminDb,'result_codes','6'),codeDoc('7')));                       // class mismatch
 await assertFails(api.getDocs(api.collection(adminDb,'schools',schoolId,'result_codes')));       // no listing
 assert.deepEqual((await api.getDoc(p(adminDb,'result_codes',classId))).data().codes,{s1:'BAKH-7',s2:'BAKH-7-2',s3:'GIRA-7'});
 const again=await ensureResultCodes({db:adminDb,api,auth,actor:admin,schoolId,classId,students});
 assert.equal(again.created.length,0);assert.deepEqual([...again.codes],[...codes]);
 console.log('PASS Result Codes: BAKH-7 style, clash gets -2, one Admin-only document per class, stable');

 stage='Admin publishes the verified class Grade Sheets';
 const r1=await publish();
 assert.deepEqual([r1.scopeId,r1.published,r1.newCodes,r1.skipped.length],[scopeId,3,0,0]);assert.match(r1.version,/^v[1-9]\d{0,8}$/);
 const cat=await publicCatalog();
 assert.deepEqual(cat.versions,{[scopeId]:r1.version});assert.equal(cat.exams[0].students.length,3);assert.ok(!/s1|s2|s3/.test(JSON.stringify(cat.exams[0].students)),'no student id in the public catalog');assert.equal(cat.exams[0].name,'First Term');
 assert.ok(!JSON.stringify(cat).includes(codes.get('s1')),'catalog never holds a code');
 stage='Public opens only its own sheet with its own code';
 const exam1=cat.exams[0];
 const sheet=await openSealedSheet(exam1,'bakh 7',publicRead);
 assert.equal(sheet.kind,'html');assert.match(sheet.html,/Babukrishna Khanal/);assert.doesNotMatch(sheet.html,/Bal Bahadur|UNAPPROVED|NOT VALID FOR OFFICIAL USE|PREVIEW ONLY/);
 assert.match(sheet.html,/PROGRESS REPORT CARD/); // terminal exams use the school's report card head
 await assert.rejects(openSealedSheet(exam1,'ZZZZ-7',publicRead));
 assert.match((await openSealedSheet(exam1,'BAKH-7-2',publicRead)).html,/Bal Bahadur Khatri/);
 await assert.rejects(openSealedSheet({...exam1,classId:'8'},codes.get('s1'),publicRead));
 await assertFails(api.getDocs(api.collection(publicDb,'schools',schoolId,'released_sheets')));
 const id1=await resultDocumentId(exam1,codes.get('s1'));
 const stored=(await api.getDoc(p(publicDb,'released_sheets',id1))).data();
 assert.ok(!JSON.stringify(Object.keys(stored)).includes('code'));
 console.log('PASS Online Result: public catalog, own sheet by own code only, no listing, official layout without preview watermark');

 stage='Rules reject forged or altered sheets';
 const fake=(examId,version)=>({schoolId,examId,version,active:true,expiresAt:api.Timestamp.fromDate(expiresAt),iv:api.Bytes.fromUint8Array(new Uint8Array(12)),ciphertext:api.Bytes.fromUint8Array(new Uint8Array(40))});
 await assertFails(api.setDoc(p(adminDb,'released_sheets','a'.repeat(64)),fake(scopeId,'v9')));          // version not in catalog
 await assertFails(api.setDoc(p(teacherDb,'released_sheets','b'.repeat(64)),fake(scopeId,r1.version)));        // not Admin
 await assertFails(api.updateDoc(p(adminDb,'released_sheets',id1),{active:false}));                       // immutable
 await assertFails(api.setDoc(p(teacherDb,'released_exam_catalog','current'),{...cat,updatedBy:'teacherA',updatedAt:api.serverTimestamp()}));

 stage='Republish creates a new version; old sheets stop opening';
 const r2=await publish();
 assert.equal(r2.version,'v'+(Number(r1.version.slice(1))+1));
 const cat2=await publicCatalog();
 await assertFails(api.getDoc(p(publicDb,'released_sheets',id1)));
 assert.match((await openSealedSheet(cat2.exams[0],codes.get('s2'),publicRead)).html,/Bal Bahadur Khatri/);
 stage='Withdraw and re-publish one student in the same version';
 assert.equal((await withdrawStudentsOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,classId,term,studentIds:['s3']})).removed,1);
 await assert.rejects(openSealedSheet(cat2.exams[0],'GIRA-7',publicRead));
 const one=await publishClassOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,report,expiresAt,studentIds:['s3']});
 assert.deepEqual([one.version,one.published],[r2.version,1]);
 assert.match((await openSealedSheet(cat2.exams[0],'GIRA-7',publicRead)).html,/Gita Rai/);
 assert.match((await openSealedSheet(cat2.exams[0],'BAKH-7',publicRead)).html,/Babukrishna Khanal/);
 await publishClassOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,report,expiresAt,studentIds:['s3']}); // overwrite same student
 console.log('PASS individual student publish/withdraw inside the current version; others unaffected');
 console.log('PASS republish as a new version (correction) and old version unreadable; forged/altered sheets and non-Admin writes denied');

 stage='Unpublish hides the class result';
 const u=await unpublishClassOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,classId,term});
 assert.equal(u.removed,true);
 await assertFails(api.getDoc(p(publicDb,'released_exam_catalog','current')));                               // inactive catalog
 await assertFails(api.getDoc(p(publicDb,'released_sheets',await resultDocumentId(cat2.exams[0],codes.get('s2')))));
 console.log('PASS unpublish removes public access');

 stage='Publishing one student after a withdrawal never brings the others back';
 await publishClassOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,report,expiresAt,studentIds:['s3']});
 const cat3=await publicCatalog();assert.equal(cat3.exams[0].students.length,1);
 assert.match((await openSealedSheet(cat3.exams[0],'GIRA-7',publicRead)).html,/Gita Rai/);
 for(const c of ['BAKH-7','BAKH-7-2'])await assert.rejects(openSealedSheet(cat3.exams[0],c,publicRead));
 await assertFails(api.getDoc(p(publicDb,'released_sheets',await resultDocumentId(cat2.exams[0],codes.get('s1')))));
 assert.equal((await withdrawStudentsOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,classId,term,studentIds:['s1','s3']})).removed,1);
 await assertFails(api.getDoc(p(publicDb,'released_exam_catalog','current'))); // nobody left: exam gone
 console.log('PASS one-by-one publish after unpublish shows only that student; withdrawing the last one closes the exam');
 console.log('PASS V47 Online Result publication candidate (emulator only)');
}catch(error){console.error('FAILED STAGE:',stage,error);process.exitCode=1}finally{await env.cleanup()}
