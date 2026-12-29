import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const ui=readFileSync(new URL('./teacher-assigned-class-console.mjs',import.meta.url),'utf8');
const html=readFileSync(new URL('./teacher-assigned-class.html',import.meta.url),'utf8');
const hub=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const indexes=JSON.parse(readFileSync(new URL('./firestore.indexes.json',import.meta.url),'utf8'));
assert.ok(indexes.indexes.some(index=>index.collectionGroup==='teacher_assignments'&&index.fields[0]?.fieldPath==='uid'&&index.fields[1]?.fieldPath==='__name__'));
assert.match(hub,/href="\.\/teacher-assigned-class\.html"/);
assert.match(html,/सिधै साझा Main Mark Ledger मा सुरक्षित र सम्पादन गर्न सक्छन्/);
assert.match(html,/id="students"/);
assert.match(html,/id="loadAssignments"/);
assert.match(html,/id="loadAttendance" disabled/);
assert.match(html,/button\{background:#1764b2;color:white/);
assert.match(html,/id="saveTeacherDraft"[^>]*>Save</);
assert.match(html,/<select id="subjectId">/);
const firebaseClient=readFileSync(new URL('./school-firebase-client.mjs',import.meta.url),'utf8');
assert.match(ui,/connectSchoolFirebase/);
assert.match(firebaseClient,/V47_FIREBASE_CONFIG\.projectId!=='smss-exam-portal-v47'/);
assert.match(firebaseClient,/browserSessionPersistence/);
assert.match(firebaseClient,/IDLE_LIMIT=60\*60\*1000/);
assert.match(ui,/authSdk\.onAuthStateChanged\(auth,user=>/);
assert.match(ui,/if\(actor&&user\?\.uid!==actor\.uid\)\{clear\(\)/);
assert.match(ui,/\['login','logout','load','loadAttendance','loadAssignments','classId','subjectId','schoolId','email','password'\]/);
assert.match(ui,/School selection changed/);
assert.match(ui,/selectionEpoch\+\+/);
assert.match(ui,/selection!==selectionEpoch/);
assert.match(ui,/if\(!busy\)lock\(false\)/);
assert.equal((ui.match(/finally\{lock\(false\)\}/g)||[]).length,1);
assert.ok((ui.match(/finally\{if\(request===epoch\)lock\(false\)\}/g)||[]).length>=4);
assert.match(ui,/\$\('schoolId'\)\.disabled=!!actor/);
assert.doesNotMatch(ui,/textContent='';epoch\+\+\}\);/);
assert.match(ui,/session\.role!=='teacher'/);
assert.match(ui,/verifyTeacherSubjectAssignment/);
assert.match(ui,/loadCompleteClassRoster/);
assert.match(ui,/verifyTeacherAttendanceDuty/);
assert.match(ui,/\$\('loadAttendance'\)\.onclick=async/);
assert.equal((ui.match(/await verifyTeacherAttendanceDuty/g)||[]).length,2);
assert.match(ui,/await revalidate\(\)/);
assert.ok((ui.match(/await verifyTeacherSubjectAssignment/g)||[]).length>=4,'Teacher Draft must reverify assignment');
assert.match(ui,/api\.where\('uid','==',uid\)/);
const emulator=readFileSync(new URL('../scripts/test-v47-emulator-isolation.mjs',import.meta.url),'utf8');
assert.match(emulator,/await assertSucceeds\(getDocs\(ownAssignments\)\)/);
assert.match(emulator,/await assertFails\(getDocs\(query\(collection\(db\('teacher-a'\)/);
assert.match(emulator,/where\('uid','==','other-teacher'\)/);
assert.match(ui,/data\.uid!==uid\|\|data\.schoolId!==id/);
assert.match(ui,/if\(data\.active!==true\)continue/);
assert.match(ui,/duties\.filter\(d=>d\.classId===classId&&d\.subjectId!=='attendance'\)/);
assert.match(ui,/api\.startAfter\(cursor\)/);
assert.match(ui,/snap\.docs\.length>100/);
assert.match(ui,/pages>20/);
assert.match(ui,/document\.id!==id\+':'\+uid\+':'\+data\.classId\+':'\+data\.subjectId/);
assert.match(ui,/pagination stalled/);
assert.match(ui,/Select a verified subject/);
assert.match(ui,/\$\('load'\)\.disabled=true/);
assert.match(ui,/await Promise\.all\(subjects\.map\(async subjectId=>\{/);
assert.match(ui,/d\.subjectId!=='attendance'/);
assert.match(ui,/name:subject\.subjectName/);
assert.match(ui,/option\.textContent=subject\.name/);
assert.match(ui,/studentDisplayName\(student\)/);
assert.match(ui,/import \{studentDisplayName\} from '\.\/student-display-name\.mjs'/);
assert.doesNotMatch(ui,/setDoc\(|addDoc\(|updateDoc\(|deleteDoc\(|runTransaction\(|writeBatch\(/);
assert.match(ui,/const failedEpoch=epoch;try\{if\(!connection\)await authSdk\.signOut\(auth\)\}catch\{\}if\(epoch===failedEpoch\)\{lock\(false\)/);
for(const id of ['teacherDraftArea','draftTerm','loadTeacherDraft','inspectTeacherDraft',
 'saveTeacherDraft','teacherDraftRows','teacherDraftHeader','teacherDraftStatus'])
 assert.match(html,new RegExp('id="'+id+'"'),'Missing teacher marks Draft element '+id);
for(const term of ['weekly','monthly','1st','2nd','3rd','final'])
 assert.match(html,new RegExp('<option value="'+term+'"(?: selected)?>'),'Teacher draft missing term '+term);
for(const name of ['saveTeacherMarksToMainLedger','verifyReviewedClassSnapshot',
 'discoverVerifiedSubjectExamSettings','inspectConfiguredClassMarks',
 'verifyTeacherSubjectAssignment','loadCompleteClassRoster','enforceSchoolIdle'])
 assert.ok(ui.includes(name),'Teacher draft requires '+name);
assert.match(ui,/draftInspected=false/);
assert.match(ui,/saveTeacherMarksToMainLedger/);
assert.match(ui,/draftContext\.students\.length>MAX_CLASS_STUDENTS/,'Teacher single-subject Save must be disabled above the 100-student class cap');
assert.match(ui,/अधिकतम १०० विद्यार्थी मात्र Save गर्न मिल्छ/,'Teacher single-subject UI must explain the active Rules limit');
assert.match(ui,/साझा Main Mark Ledger मा सुरक्षित भयो/);
assert.match(ui,/sharedLedgerEnabled/,'IEMIS direct Save must use the guarded shared-ledger scope');
assert.match(ui,/if\(!directLedger\)/,'Non-eligible scopes must use the separate fallback');
assert.match(ui,/teacher_mark_drafts/,'NEB and other guarded scopes must restore their verified private Draft');
assert.match(ui,/verifyStoredTeacherClassDraft/,'Fallback Draft must be verified against the exact roster and Settings');
assert.doesNotMatch(ui,/TeacherDraftPostSaveReviewError/);
assert.match(ui,/clearTeacherDraft\(\)/);
assert.match(ui,/draftEpoch\+\+/);
assert.doesNotMatch(ui,/\b(?:setDoc|addDoc|updateDoc|deleteDoc|runTransaction|writeBatch)\s*\(/,
 'Browser teacher page must use verified service, not direct writes');
console.log('PASS V47 Teacher roster and assigned complete-class draft UI: verified subject, session and non-official saves');

const loadStart=ui.indexOf("$('loadTeacherDraft').onclick=async()=>"),loadEnd=ui.indexOf('// Reuse the existing Admin XLSX',loadStart);
const load=ui.slice(loadStart,loadEnd);
assert.ok(loadStart>=0&&loadEnd>loadStart);
assert.match(load,/const serverApi=\{\.\.\.api,getDoc:api\.getDocFromServer,getDocs:api\.getDocsFromServer\}/);
assert.match(load,/const verifyLive=async\(\)=>/);
assert.match(load,/session\.role!=='teacher'/);
assert.ok((load.match(/await verifyLive\(\)/g)||[]).length===2);
assert.ok((load.match(/await verifyTeacherSubjectAssignment\(/g)||[]).length===2);

assert.ok(html.indexOf('id="draftTerm"')<html.indexOf('id="subjectId"'),'Choose Term before loading configured assigned subjects');
assert.match(ui,/settings=await discoverVerifiedSubjectExamSettings\(\{db,api:serverApi,schoolId:id,classId,subjectId,examId,revalidate\}\)/);
assert.match(ui,/e\?\.code==='smss\/assigned-subject-closed'/);assert.match(ui,/if\(subjectFault\(e\)\)return \{withoutSettings:\{id:subjectId,name:subject\.subjectName\}\}/);
assert.match(ui,/settings\.settingsId!==completeClassDraftId/);
assert.match(ui,/\$\('draftTerm'\)\.onchange=\(\)=>\{clearTeacherDraft\(\);selectionEpoch\+\+;\$\('subjectId'\)\.replaceChildren\(\)/);
console.log('PASS assigned subjects intersect verified school term Settings; missing term excluded; stale selection cleared');

assert.match(ui,/if\(request===epoch&&actor\)await loadAssignedSubjects\(true\)/);
assert.match(ui,/SCHOOL_CLASSES\.find\(cls=>duties\.some/);
assert.match(ui,/api\.getDocsFromServer\(api\.query\(api\.collection\(db,'schools',id,'teacher_assignments'\)/);
assert.match(ui,/if\(verified\.length===1\)\$\('subjectId'\)\.value=verified\[0\]\.id/);
assert.match(html,/<option value="1st" selected>First Term/);
console.log('PASS initial teacher duty loading and verified single-subject selection');

const classChange=ui.split("$('classId').addEventListener('change',")[1]?.split('\n')[0]??'';
const termChange=ui.split("$('draftTerm').onchange=")[1]?.split('\n')[0]??'';
for(const handler of [classChange,termChange]){assert.ok(handler.includes('selectionEpoch++'));assert.ok(handler.includes('clearTeacherDraft()'));assert.ok(handler.includes('void loadAssignedSubjects(false)'));}
console.log('PASS teacher class and term selection automatically rechecks assigned configured subjects');

// Any unconfirmed Save preserves typed marks and blocks accidental retry.
const saveHandler=ui.slice(ui.indexOf("$('saveTeacherDraft').onclick=async()=>"));
assert.ok(saveHandler.includes("!draftInspected||draftRecoveryRequired"));
const catchBlock=saveHandler.slice(saveHandler.indexOf("}catch(e){"),saveHandler.indexOf("}finally{"));
assert.ok(catchBlock.includes("draftRecoveryRequired=true;draftInspected=false;"));
assert.ok(catchBlock.includes("भरेका अङ्क यहीँ सुरक्षित राखिएका छन्"));
assert.ok(catchBlock.includes("पुनः Save नगर्नुहोस्"));
assert.ok(!catchBlock.includes("clearTeacherDraft()"));
assert.ok(ui.includes("draftInspected=false;draftRecoveryRequired=false;savedFormSnapshot=null"));
assert.ok(ui.includes("input.readOnly=draftRecoveryRequired"));
assert.ok(ui.includes("!draftInspected||draftRecoveryRequired"));
assert.ok(ui.includes("!draftContext||draftRecoveryRequired||!actor"));
assert.ok(ui.includes("draftRecoveryRequired||!event.target"));
assert.ok(ui.includes("draftRecoveryRequired||savedFormSnapshot!==null"));
console.log('PASS quota failure retains local marks, distinguishes unknown quota and blocks repeat Save until reload');

// Teacher subject-list discovery: retain fresh server reads and four live
// membership boundaries, not five school/member re-reads per subject.
const listStart=ui.indexOf('async function loadAssignedSubjects(chooseInitialClass)'),listEnd=ui.indexOf("$('load').onclick=async()=>{",listStart);
assert.ok(listStart>=0&&listEnd>listStart);
const list=ui.slice(listStart,listEnd);
assert.match(list,/const verifyLive=async\(\)=>\{await revalidate\(\);await verifiedSession\(uid,id\);await revalidate\(\)\}/);
assert.equal((list.match(/await verifyLive\(\)/g)||[]).length,4);
assert.equal((list.match(/await verifiedSession\(uid,id\)/g)||[]).length,1);
assert.match(list,/if\(!active\(\)\|\|request!==epoch\|\|selection!==selectionEpoch/);
assert.match(list,/actor\?\.role!=='teacher'\|\|actor\?\.active!==true\|\|actor\?\.schoolId!==id/);
assert.match(list,/getDoc:api\.getDocFromServer,getDocs:api\.getDocsFromServer/);
assert.match(list,/verifyTeacherSubjectAssignment\(\{db,api:serverApi,actor,schoolId:id,classId,subjectId,revalidate\}\)/);
assert.match(list,/discoverVerifiedSubjectExamSettings\(\{db,api:serverApi,schoolId:id,classId,subjectId,examId,revalidate\}\)/);
assert.match(list,/await verifyLive\(\);\s*if\(classId!==\$\('classId'\)\.value\)/);
assert.match(list,/\}while\(cursor\);\s*await verifyLive\(\)/);
console.log('PASS teacher subject-list Spark read consolidation: server reads retained, four live membership boundaries, local scope checks throughout, no Save changes');

// Primary derived FM is a read-only display column, never a third stored input.
const {teacherDisplayColumns,displayedPrimaryFullMarks,refreshTeacherRowFullMarks,entryComponentLabel}=await import('./teacher-mark-display.mjs');
const primary=[{key:'count',name:'No. of Learning Achievement',fullMarks:37},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:148}];
for(const c of ['1','2','3','4','5'])assert.deepEqual(teacherDisplayColumns(primary,c).map(x=>x.label),['LA','Full Marks','Obtained LA']);
assert.equal(displayedPrimaryFullMarks('12',37,false),'48');
assert.equal(displayedPrimaryFullMarks('37',37,false),'148');
for(const value of ['',0,38,1.5,-1,'NaN'])assert.equal(displayedPrimaryFullMarks(value,37,false),'—');
assert.equal(displayedPrimaryFullMarks('12',37,true),'—');
assert.equal(teacherDisplayColumns([{key:'theory',name:'Theory',fullMarks:75}],'6').length,1);
const output={textContent:''},count={dataset:{component:'count'},value:'25'},absent={checked:false};
const fakeRow={querySelector:s=>s==='[data-derived-full-marks]'?output:absent,querySelectorAll:()=>[count]};
refreshTeacherRowFullMarks(fakeRow,primary,'3');assert.equal(output.textContent,'100');
absent.checked=true;refreshTeacherRowFullMarks(fakeRow,primary,'3');assert.equal(output.textContent,'—');
assert.ok(ui.includes("value.dataset.derivedFullMarks='1'"));
assert.ok(ui.includes('refreshTeacherRowFullMarks(absent.closest'));
const native=readFileSync(new URL('./native-teacher-assigned-class-view.mjs',import.meta.url),'utf8');
assert.ok(native.includes('position:sticky;left:0'));
assert.ok(native.includes("work.append($('loadAssignments'))"));
assert.ok(native.includes("compatibility.hidden=true;compatibility.inert=true"));
assert.ok(native.includes("$('loadAssignments').textContent='Refresh'"));
assert.ok(!native.includes("details('More options'"));
assert.ok(!native.includes("details('Previous Marks (Read-only)'"));
assert.ok(native.includes("details('Excel Import / Export'"));
console.log('PASS compact teacher presentation; primary derived FM, blank/absent, Excel refresh and unchanged component count');

assert.equal(entryComponentLabel(primary[0]),'No. of Learning Achievement');
assert.equal(entryComponentLabel(primary[1]),'Obtained Learning Achievement');
assert.equal(entryComponentLabel({name:'Theory',fullMarks:75}),'Theory / 75');
const {configuredGridSchema}=await import('./configured-v46-entry-grid.mjs');
const identity={schoolId:'11111001',classId:'3',subjectId:'math',examId:'1st'};
const schema=configuredGridSchema({...identity,settings:{...identity,active:true,components:primary}});
assert.deepEqual(schema.map(c=>c.label),['No. of Learning Achievement','Full Marks','Obtained Learning Achievement']);
assert.equal(schema[0].max,37);assert.equal(schema[2].max,148);

const teacherGrid=readFileSync(new URL('./teacher-v46-grid-workspace.mjs',import.meta.url),'utf8');
assert.match(teacherGrid,/new ConfiguredV46Grid\(/);
assert.match(teacherGrid,/verifyTeacherSubjectAssignment/);
assert.match(teacherGrid,/saveTeacherMarksToMainLedger/);
assert.doesNotMatch(teacherGrid,/saveVerifiedCompleteClassDraft|saveReviewedClass|savePrivateClassReview|['"]class_mark_drafts['"]/);
assert.match(teacherGrid,/spark_reviewed_class_saves/);
assert.doesNotMatch(teacherGrid,/teacher_mark_drafts/);
assert.match(teacherGrid,/grid\.prepareSubject|current\.prepareSubject/);
assert.match(teacherGrid,/scope\.classRosterCount>MAX_CLASS_STUDENTS/,'Teacher all-subject Save must be disabled above the full-class canonical Rules cap');
assert.match(teacherGrid,/plan\.scope\.classRosterCount>MAX_CLASS_STUDENTS/,'Teacher grid Save handler must fail closed above 100');
assert.ok(native.includes('mountTeacherV46Grid'));
console.log('PASS teacher uses the same configured IEMIS renderer with teacher-only data and save service');
