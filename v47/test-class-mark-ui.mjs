import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./marks-entry.html',import.meta.url),'utf8');
const js=readFileSync(new URL('./marks-entry-console.mjs',import.meta.url),'utf8');
import {EXAM_TERMS} from './term-catalog.mjs';
import {buildClassMarksExcelSample} from './class-marks-excel-sample.mjs';
assert.throws(()=>buildClassMarksExcelSample({students:Array.from({length:71},(_,i)=>({id:String(i)}))}),/1–70 students/,'Excel sample must reject more than 70 students before settings validation');
const marksTermSelect=html.match(/<select id="term">([\s\S]*?)<\/select>/)?.[1];
assert.ok(marksTermSelect,"Marks Entry term selector must exist");
const termOptions=[...marksTermSelect.matchAll(/<option value="([^"]+)">[^<]*<\/option>/g)].map(match=>match[1]);
assert.deepEqual([...termOptions].sort(),[...EXAM_TERMS].sort(),'Legacy supported terms remain available');
assert.deepEqual(termOptions.slice(0,3),['1st','2nd','final'],'Current school terms first, First Term default');
assert.match(marksTermSelect,/<optgroup label="Additional \/ historical terms">/);
const examsHtml=readFileSync(new URL('./exams.html',import.meta.url),'utf8');
const examsJs=readFileSync(new URL('./exams-console.mjs',import.meta.url),'utf8');
const examsTermSelect=examsHtml.match(/<select id="term">([\s\S]*?)<\/select>/)?.[1];
assert.ok(examsTermSelect,"Exam Management term selector must exist");
const examOptions=[...examsTermSelect.matchAll(/<option value="([^"]+)"(?: selected)?>[^<]*<\/option>/g)].map(match=>match[1]);
const defaults=[...examsTermSelect.matchAll(/<option value="([^"]+)" selected>/g)].map(match=>match[1]);
assert.deepEqual(defaults,["1st"],"First Term must be the single initial selection");
const newExamTerms=['1st','2nd','3rd','final'];
assert.deepEqual(examOptions,newExamTerms,'New Exam Management dropdown must expose First, Second, optional Third and Final terms');
assert.ok(newExamTerms.every(term=>EXAM_TERMS.includes(term)),'New terms must remain supported by the shared catalogue');
const {VIEW_MARKUP}=await import('./native-exams-view.mjs');
const nativeSelect=VIEW_MARKUP.match(/<select id="term">([\s\S]*?)<\/select>/)?.[1];
assert.ok(nativeSelect,'Native Exam Management selector must exist');
assert.deepEqual([...nativeSelect.matchAll(/<option value="([^"]+)"(?: selected)?>[^<]*<\/option>/g)].map(match=>match[1]),newExamTerms,'Native and standalone new exam selectors must match');
assert.deepEqual([...nativeSelect.matchAll(/<option value="([^"]+)" selected>/g)].map(match=>match[1]),['1st'],'Native default must be First Term');
const examHistory=readFileSync(new URL('./exam-history.mjs',import.meta.url),'utf8');
assert.ok(examsJs.includes("import {partitionSchoolExams,availableSchoolExamTerms} from './exam-history.mjs'"),'Exam Management must use scoped term and history partition');
assert.ok(examHistory.includes("term-catalog.mjs")&&examHistory.includes('EXAM_TERMS'),'Exam Management must share term catalog');
assert.ok(examHistory.includes('EXAM_TERMS.includes(id)'),'Exam Management must list all configured terms');
assert.ok(examsJs.includes('partitionSchoolExams(requested,snap.docs)'),'Exam Management must partition only the captured school exams');

for(const id of ['classSaveArea','loadClassMarks','classMarkRows','classMarkCount','saveClassMarks'])assert.ok(html.includes('id="'+id+'"'),'Missing full-class UI: '+id);
for(const snippet of [
 "import {loadCompleteClassRoster} from './complete-class-roster.mjs'",
 "classMarkRoster.map(student=>",
 "for(const component of classMarkSettings.components)",
 "row.querySelectorAll('input[data-field]')",
 "if(!auth?.currentUser?.uid||auth.currentUser.uid!==actor.uid)",
])assert.ok(js.includes(snippet),'Missing full-class mark safeguard: '+snippet);
assert.ok(js.includes("classMarkRoster=[...roster.students].sort("),'Class mark rows must be alphabetically sorted');
assert.ok(js.includes('for(const student of classMarkRoster)'),'Rendered rows must use sorted roster');
assert.ok(js.includes('document.createDocumentFragment()'),'Large class roster must use batched DOM rendering');
assert.ok(js.includes('fragment.append(row)')&&js.includes('body.append(fragment)'),'Class rows must be appended in one batch');
assert.ok(html.includes('अपूर्ण विषय सुरक्षित गर्न मिल्दैन।'),'Incomplete-class warning missing');
assert.ok(html.includes('Official publication unavailable'),'Save button must disclose unavailability');
assert.ok(js.includes("$('saveClassMarks').disabled=true"),'Save button must always remain disabled');
assert.ok(!js.includes('saveVerifiedSmallClassMarks'),'Marks editor must not invoke blocked Firestore writes');
assert.ok(html.includes('Individual Save disabled'),'Legacy individual mark button must be disabled');
assert.ok(js.includes("$('save').disabled=true"),'Legacy individual mark save must remain disabled');
assert.ok(!js.includes('createSchoolMarkOnly'),'Legacy mark create must not be invoked by class editor');
for(const id of ['inspectClassMarks','draftCheckResult'])assert.ok(html.includes('id="'+id+'"'),'Missing large-class draft checker: '+id);
for(const snippet of [
 "import {inspectClassMarkDraft} from './class-mark-draft-inspector.mjs'",
 "$('inspectClassMarks').onclick=async()=>",
 "for(const input of $('classMarkRows').querySelectorAll('input'))input.disabled=value"
])assert.ok(js.includes(snippet),'Missing draft validation or row lock: '+snippet);
assert.ok(js.includes("for(const row of page)if(row.schoolId!==selectedSchoolId||row.class!==schoolClass)throw new Error('Cross-school"),'Marks selector must reject foreign records');
assert.ok(js.includes("({...doc.data(),id:doc.id})"),'Document ID must override payload ID');
assert.ok(js.includes("if(!auth?.currentUser?.uid||auth.currentUser.uid!==actor.uid){status('प्रमाणीकरण परिवर्तन भयो। फेरि लगइन गर्नुहोस्।');return}"),'Roster load must check authenticated user and stop');
assert.ok(js.includes("$('schoolClass').onchange=()=>{optionRequest++;invalidateClassMarks();"),'Class change must invalidate old roster, draft and inspection');
assert.ok(js.includes("$('draftCheckResult').textContent='';$('inspectClassMarks').disabled=true;"),'Invalidation must clear draft and disable inspection');
assert.ok(js.includes("subjectId=$('subjectId').value,uid=actor.uid,selectedSchoolId=schoolId"),'Roster load must capture original user and school');
assert.ok(js.includes("if(auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId||actor?.schoolId!==selectedSchoolId)throw new Error('Authentication or school changed during roster load')"),'Roster completion must recheck user and school identity');
assert.ok(js.includes("const request=++optionRequest,attempt=epoch,schoolClass=$('schoolClass').value,uid=actor.uid,selectedSchoolId=schoolId"),'Options load must bind its school and user identity');
assert.ok(js.includes("if(auth?.currentUser?.uid!==uid||actor.uid!==uid||schoolId!==selectedSchoolId)throw new Error('Authentication changed during options load')"),'Paginated options must recheck session after each fetch');
assert.ok(js.includes("if(request!==optionRequest||attempt!==epoch||schoolClass!==$('schoolClass').value||auth?.currentUser?.uid!==uid||actor?.uid!==uid||schoolId!==selectedSchoolId)throw new Error('Options selection changed during load')"),'Options must recheck session before populating selectors');
assert.ok(js.includes("$('classMarkRows').addEventListener('input',event=>"),'Draft inspection must be invalidated on edited marks');
assert.ok(js.includes("Marks changed. Save will validate the complete class again."),'Old draft inspection must not appear current after edits');
assert.ok(js.includes('rosterRequest++;classMarkRoster=[]'),'Session reset and draft invalidation must revoke stale roster requests');
assert.ok(js.includes('invalidateClassMarks();const request=rosterRequest;lock(true)'),'Roster load must capture its invalidation token');
assert.ok(js.includes('if(request!==rosterRequest||attempt!==epoch||classId!=='),'Stale roster responses must not render after selection changes');
assert.ok(js.includes('if(request===rosterRequest&&attempt===epoch){invalidateClassMarks();lock(false);'),'Current roster failures must unlock editor without clearing a newer request');
assert.ok(js.includes('finally{if(request===rosterRequest&&attempt===epoch)lock(false)}'),'Old roster requests must not unlock a newer load');
assert.ok(js.includes('function reset(){')&&js.includes('optionRequest++;rosterRequest++'),'Reset must invalidate option loads');
assert.ok(js.includes("if(request!==optionRequest||attempt!==epoch||schoolClass!=="),'Old paginated options must be ignored');
assert.ok(js.includes("if(request===optionRequest&&attempt===epoch)lock(false)"),'Old option loads must not unlock newer loads');
assert.ok(js.includes("$('schoolClass').onchange=()=>{optionRequest++;invalidateClassMarks();"),'Class change must revoke pending options');
assert.ok(js.includes("api.collection(db,'schools',selectedSchoolId,collection)"),'Paginated selectors must query the captured school, not mutable current school');
assert.ok(js.includes("if(request!==optionRequest||attempt!==epoch||schoolClass!==$('schoolClass').value||auth?.currentUser?.uid!==uid"),'Selectors must recheck class, session and request token before rendering');
assert.ok(js.includes("for(const row of page)if(row.schoolId!==selectedSchoolId||row.class!==schoolClass)"),'Each selector page must validate records against the captured school and class');
assert.ok(js.includes("if(rendered.length!==expected.size)throw new Error('Class roster changed"),'Missing class rows must fail closed');
assert.ok(js.includes("if(!expected.has(id)||seen.has(id))throw new Error('Unexpected or duplicate student"),'Duplicate or foreign rendered students must fail closed');
assert.ok(js.includes("inputs.length!==1)throw new Error('Component fields changed; reload')"),'Each configured component must appear exactly once for each student');
assert.ok(js.includes("row.querySelectorAll('input[data-field]').length!==classMarkSettings.components.length"),'No unconfigured component input may appear');
assert.ok(js.includes("for(const component of classMarkSettings.components)"),'Computer and all other subjects must use configured Examination Settings components');
assert.ok(js.includes('saveAdminMarksToMainLedger('),'Mark Entry Save must write directly to the Main Ledger');
assert.ok(js.includes('saved.mainLedgerSaved!==true'),'UI must require verified Main Ledger read-back');
assert.ok(js.includes('classMarkContext?.internalSaveEnabled'),'Direct Save must remain gated by the explicit school rollout flag');
assert.ok(html.includes('Validate all marks (up to 70)'),'The hidden validation control must retain the 70-student cap');
assert.ok(html.includes('id="inspectClassMarks" disabled hidden'),'No separate inspection stage is visible before Save');
assert.ok(!html.includes('up to 1500'),'Old 1500-student UI cap must be removed');
assert.ok(js.includes("classDraftRevision=null;"),'Unknown Draft state must disable a blind retry');
assert.ok(html.includes('पुनः प्रयास गर्नुअघि कक्षा लोड गरी सुरक्षित संस्करण जाँच्नुहोस्।'),'Draft post-save instructions missing');
console.log('V47 full-class marks UI contract passed');

assert.ok(js.includes("$('schoolClass').onchange=()=>{optionRequest++;invalidateClassMarks();clearSettingsAudit();"),'Class change must also clear settings audit');
assert.ok(js.includes("$('term').onchange=()=>{clearSettingsAudit();invalidateClassMarks();"),'Term change must clear audit and marks');

assert.match(html,/id="prefillAdminLegacy"/);
assert.match(js,/loadAdminLegacyMarks\(/);
assert.match(js,/prepareLegacyDraftPrefill\(/);
assert.match(js,/target\.exists\(\)\|\|!sameMarkJson/);
assert.match(js,/if\(!blank\(\)\)/);

assert.match(html,/id="loadSetupSubjects"[^>]*hidden/);
assert.match(js,/readConfiguredSubjectScope\(\{db,api,schoolId:selectedSchoolId,classId:schoolClass,examId/);
assert.match(js,/if\(!setupSubjectMode\)\{optionRequest\+\+;subjectsLoaded=false;loadedSubjectClass=null/);

const {dashboardAcademicURL,readAcademicWorkspaceHint}=await import('./academic-workspace-route.mjs');
const base='https://example.test/';
for(const page of ['subjects.html','exams.html','marks-entry.html','mark-ledger.html','mark-entry-ledger.html','grade-ledger.html','grade-sheet.html']){
 const target=new URL(dashboardAcademicURL(base+page));
 assert.equal(target.pathname,'/index.html');
 assert.equal(readAcademicWorkspaceHint(target.href).workspace,page);
 assert.equal(dashboardAcademicURL(base+page+'?schoolId=12345'),null,'Explicit compatibility link unchanged');
}
const settings=readAcademicWorkspaceHint(dashboardAcademicURL(base+'marks-entry.html?classId=5#settingsCreateArea'));
assert.deepEqual(settings,{workspace:'marks-entry.html#settingsCreateArea',classId:'5',term:null});
assert.equal(dashboardAcademicURL(base+'marks-entry.html#unexpected'),null);
assert.equal(dashboardAcademicURL(base+'accounting/dashboard-preview.html'),null);
for(const bad of ['https://evil.test/subjects.html','../subjects.html','admin.html','marks-entry.html#bad','subjects.html#settingsCreateArea']){
 const url=new URL(base+'index.html');url.searchParams.set('workspace',bad);assert.equal(readAcademicWorkspaceHint(url.href),null);
}
const {VIEW_MARKUP:nativeMarks}=await import('./native-marks-entry-view.mjs');
const nativeTerms=nativeMarks.match(/<select id="term">([\s\S]*?)<\/select>/)?.[1];
assert.equal(nativeTerms,marksTermSelect,'Native and standalone term controls match');
const dashboard=readFileSync(new URL('./dashboard-console.mjs',import.meta.url),'utf8');
assert.match(dashboard,/const link=workspaceLinkForURL\(url,verified\)/);
assert.match(dashboard,/try\{link\.click\(\);\}finally/);
assert.match(dashboard,/if\(!hint\|\|!verified\|\|auth\?\.currentUser\?\.uid!==verified\.uid\)return/);
console.log('PASS academic bookmark routing, legacy explicit links, role-checked workspace and First Term default');

assert.ok(examsJs.includes('availableTerms=availableSchoolExamTerms(configured)'),'Only verified unconfigured terms may be created');
