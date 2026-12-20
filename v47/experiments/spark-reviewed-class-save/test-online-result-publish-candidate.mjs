// Emulator only: V47 Online Result publication with secret Result Codes.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {onlineResultCandidateRules} from '../../diagnostics/online-result-candidate-rules.mjs';
import {publishClassOnlineResult,unpublishClassOnlineResult,ensureResultCodes} from '../../online-result-publish.mjs';
import {openSealedSheet,resultDocumentId} from '../../online-result-seal.mjs';
import {prepareConfiguredGradeReview} from '../../configured-grade-review.mjs';
import {iemisEntrySchema} from '../../iemis-entry.js';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const rules=onlineResultCandidateRules();
assert.equal(rules,readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8'),'canonical Rules must equal the Online Result candidate');
const schoolId='300160003',classId='7',term='1st',year='2083',scopeId=year+'_'+classId+'_'+term;
const env=await initializeTestEnvironment({projectId:'demo-v47-online-result',firestore:{rules}});
const p=(db,...x)=>api.doc(db,'schools',schoolId,...x);
const adminDb=env.authenticatedContext('admin').firestore(),teacherDb=env.authenticatedContext('teacherA').firestore(),publicDb=env.unauthenticatedContext().firestore();
const admin={uid:'admin',schoolId,role:'school_admin',active:true},auth={currentUser:{uid:'admin'}};
const students=['s1','s2','s3'].map((id,i)=>({id,schoolId,class:classId,active:true,name:'Student '+id,nameEnglish:'Student '+id.toUpperCase(),symbolNo:String(100+i)}));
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

 stage='Result Codes are private to School Admin';
 const {codes}=await ensureResultCodes({db:adminDb,api,auth,actor:admin,schoolId,studentIds:students.map(s=>s.id)});
 assert.equal(codes.size,3);assert.ok([...codes.values()].every(c=>/^[0-9A-HJKMNP-TV-Z]{12}$/.test(c)));
 assert.equal(new Set(codes.values()).size,3);
 await assertFails(api.getDoc(p(teacherDb,'result_codes','s1')));
 await assertFails(api.getDoc(p(publicDb,'result_codes','s1')));
 await assertFails(api.updateDoc(p(adminDb,'result_codes','s1'),{code:'AAAAAAAAAAAA'}));
 await assertFails(api.setDoc(p(adminDb,'result_codes','ghost'),{schoolId,studentId:'ghost',code:'ABCDEFGHJKMN',createdBy:'admin',createdAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(p(adminDb,'result_codes','s9'),{schoolId,studentId:'s9',code:'abc',createdBy:'admin',createdAt:api.serverTimestamp()}));
 const again=await ensureResultCodes({db:adminDb,api,auth,actor:admin,schoolId,studentIds:students.map(s=>s.id)});
 assert.equal(again.created.length,0);assert.deepEqual([...again.codes],[...codes]);
 console.log('PASS Result Codes: random, unique, Admin-only, immutable, existing students only');

 stage='Admin publishes the verified class Grade Sheets';
 const r1=await publish();
 assert.deepEqual([r1.scopeId,r1.version,r1.published,r1.newCodes,r1.skipped.length],[scopeId,'v1',3,0,0]);
 const cat=await publicCatalog();
 assert.deepEqual(cat.versions,{[scopeId]:'v1'});assert.equal(cat.exams[0].name,'First Term');
 assert.ok(!JSON.stringify(cat).includes(codes.get('s1')),'catalog never holds a code');
 stage='Public opens only its own sheet with its own code';
 const exam1=cat.exams[0];
 const sheet=await openSealedSheet(exam1,codes.get('s1').toLowerCase().replace(/(.{4})/g,'$1-'),publicRead);
 assert.equal(sheet.kind,'html');assert.match(sheet.html,/Student S1/);assert.doesNotMatch(sheet.html,/Student S2|UNAPPROVED|NOT VALID FOR OFFICIAL USE|PREVIEW ONLY/);
 assert.match(sheet.html,/GRADE SHEET/);
 await assert.rejects(openSealedSheet(exam1,'ZZZZZZZZZZZZ',publicRead));
 await assert.rejects(openSealedSheet({...exam1,classId:'8'},codes.get('s1'),publicRead));
 await assertFails(api.getDocs(api.collection(publicDb,'schools',schoolId,'released_sheets')));
 const id1=await resultDocumentId(exam1,codes.get('s1'));
 const stored=(await api.getDoc(p(publicDb,'released_sheets',id1))).data();
 assert.ok(!JSON.stringify(Object.keys(stored)).includes('code'));
 console.log('PASS Online Result: public catalog, own sheet by own code only, no listing, official layout without preview watermark');

 stage='Rules reject forged or altered sheets';
 const fake=(examId,version)=>({schoolId,examId,version,active:true,expiresAt:api.Timestamp.fromDate(expiresAt),iv:api.Bytes.fromUint8Array(new Uint8Array(12)),ciphertext:api.Bytes.fromUint8Array(new Uint8Array(40))});
 await assertFails(api.setDoc(p(adminDb,'released_sheets','a'.repeat(64)),fake(scopeId,'v9')));          // version not in catalog
 await assertFails(api.setDoc(p(teacherDb,'released_sheets','b'.repeat(64)),fake(scopeId,'v1')));        // not Admin
 await assertFails(api.updateDoc(p(adminDb,'released_sheets',id1),{active:false}));                       // immutable
 await assertFails(api.setDoc(p(teacherDb,'released_exam_catalog','current'),{...cat,updatedBy:'teacherA',updatedAt:api.serverTimestamp()}));

 stage='Republish creates a new version; old sheets stop opening';
 const r2=await publish();
 assert.equal(r2.version,'v2');
 const cat2=await publicCatalog();
 await assertFails(api.getDoc(p(publicDb,'released_sheets',id1)));
 assert.match((await openSealedSheet(cat2.exams[0],codes.get('s2'),publicRead)).html,/Student S2/);
 console.log('PASS republish as v2 (correction) and old version unreadable; forged/altered sheets and non-Admin writes denied');

 stage='Unpublish hides the class result';
 const u=await unpublishClassOnlineResult({db:adminDb,api,auth,actor:admin,schoolId,year,classId,term});
 assert.equal(u.removed,true);
 await assertFails(api.getDoc(p(publicDb,'released_exam_catalog','current')));                               // inactive catalog
 await assertFails(api.getDoc(p(publicDb,'released_sheets',await resultDocumentId(cat2.exams[0],codes.get('s2')))));
 console.log('PASS unpublish removes public access');
 console.log('PASS V47 Online Result publication candidate (emulator only)');
}catch(error){console.error('FAILED STAGE:',stage,error);process.exitCode=1}finally{await env.cleanup()}
