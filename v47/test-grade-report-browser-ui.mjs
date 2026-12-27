import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const get=name=>readFileSync(new URL(name,import.meta.url),'utf8');
const ui=get('./grade-report-console.mjs'),read=get('./verified-legacy-grade-report.mjs'),hub=get('./index.html');
// Keep the optional school Third Term available alongside the three core
// IEMIS 2083 report terms in Grade Ledger and Grade Sheet selectors.
for(const page of ['grade-ledger','grade-sheet']){
 const html=get('./'+page+'.html');
 const term=html.split('<select id="term">')[1]?.split('</select>')[0]??'';
 const options=[...term.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map(m=>[m[1],m[2]]);
 assert.deepEqual(options,[['1st','1st'],['2nd','2nd'],['3rd','3rd'],['final','Final']],page+' must retain First, Second, Third and Final terms');
}
for(const name of ['grade-ledger','grade-sheet','mark-ledger','mark-entry-ledger']){
 const html=get('./'+name+'.html');
 assert.match(html,/INTERNAL COPY — NOT VALID FOR OFFICIAL USE/);
 assert.match(html,/grade-report-console\.mjs/);
 for(const id of ['schoolId','email','password','login','logout','schoolClass','term','reportSource','load','cancel','gradeOutput','exportExcel','student','previewSheet','printSheet','sheetFrame'])
  assert.match(html,new RegExp('id="'+id+'"'));
 assert.match(html,/sandbox="allow-same-origin allow-modals"/);
 assert.doesNotMatch(html,/allow-scripts/);
 assert.doesNotMatch(html,/firebaseConfig|apiKey|password[^>]*value=/);
 assert.match(hub,new RegExp('href="\\./'+name+'\\.html"'));
}
assert.match(ui,/verifySchoolSession\(/);
assert.match(ui,/loadVerifiedLegacyGradeReport\(/);
assert.match(ui,/await verifyAgain\(/);
assert.match(ui,/enforceSchoolIdle\(/);
assert.match(ui,/clearReview\(/);
assert.match(ui,/srcdoc/);
assert.match(ui,/frame\.onload=/);
assert.match(ui,/sheetSeq!==seq/);
assert.match(ui,/frame\.dataset\.loadedStudent!==studentId/);
assert.match(ui,/frame\.contentWindow\.print\(\)/);
assert.match(ui,/legacyGradePreviewExcel\(/);
assert.match(ui,/\.xlsx/);
assert.match(read,/loadCompleteClassRoster\(/);
assert.match(read,/loadAllClassMarks\(/);
assert.match(read,/maxRecords:30000/);
assert.match(read,/after\.role!==before\.role/);
assert.match(read,/prepareLegacyGradeReport\(/);
assert.match(read,/Cross-school profile blocked/);
assert.doesNotMatch(ui,/\.setDoc\(|\.addDoc\(|\.updateDoc\(|\.runTransaction\(|\.writeBatch\(|\.deleteDoc\(/);
assert.doesNotMatch(ui,/\.csv/);
for(const path of ['iemis-v46-ledger-adapter.mjs','iemis-authorized-class-ledger.mjs','iemis-record-compatibility.mjs'])
 assert.doesNotMatch(get('./'+path),/from '\.\.\/iemis-(?:entry|ledger)\.js'/,'Grade preview must only import deployed V47-local V46 parity copy');
assert.match(ui,/const reportMode=\['number','entry'\]\.includes/);
assert.match(ui,/data\.ledgers\?\.\[reportMode\]/);
assert.match(ui,/legacyGradePreviewExcel\(report,reportMode\)/);
for(const [name,type] of [['mark-ledger','number'],['mark-entry-ledger','entry']]){
 const html=get('./'+name+'.html');
 assert.match(html,new RegExp('data-report="'+type+'"'));
 assert.match(html,/INTERNAL COPY — NOT VALID FOR OFFICIAL USE/);
 const links=[...hub.matchAll(new RegExp('<a[^>]+href="\\./'+name+'\\.html"','g'))];
 assert.ok(links.length>=2,'Sidebar and Quick Menu route missing: '+name);
 assert.ok(links.every(m=>m[0].includes('data-school-module')),'School authorization gate missing: '+name);
}
console.log('PASS V46-compatible Mark/Entry/Grade Ledger and Grade Sheet read-only browser routes');

import {loadCommittedReportPreview} from './committed-report-client.mjs';
assert.match(ui,/source==='committed'/);
assert.match(ui,/loadCommittedReportPreview\(/);
assert.match(ui,/reportSource'\)\.onchange=\(\)=>\{automaticSource=false;resetReportFilters\(\)\}/);
assert.match(ui,/const resetReportFilters=\(\)=>\{clearReview\(\);refreshNebSource\(\);[^\n]*resetExamSelection\(\);if\(actor\)reportSelectionHelp\(\)\}/);
assert.match(ui,/source==='nebPrivateDraft'\?await loadSparkDraftReport\(\{nebPrivateGrade:true/);
assert.match(ui,/if\(data\.nebPrivateGradePreview===true\)\{[\s\S]*?member\.role!=='school_admin'[\s\S]*?status\([^\n]+\);return;/);
assert.match(ui,/function refreshNebSource\(\)[^\n]*actor\?\.role!=='school_admin'[^\n]*'final'/);
assert.match(ui,/legacyExam'\)\.onchange=clearReview/);
assert.match(ui,/frame\.dataset\.loadedSelection!==sheetKey\(\)/);
assert.match(ui,/combineTerminalGradeSheets\(/);
assert.match(get('./grade-sheet.html'),/id="terminalSecondStudent" disabled/);
const q={schoolId:'12345',classNo:'1',term:'1st'};
const students=[{id:'s1',schoolId:q.schoolId,class:'1',active:true,nameEnglish:'Alpha'}];
const subjects=[{id:'math',schoolId:q.schoolId,class:'1',active:true,name:'Mathematics',creditHour:4}];
const snapshot={...q,school:{nameEnglish:'Test School'},students,subjects,publications:[
 {published:true,schoolId:q.schoolId,classId:'1',subjectId:'math',examId:q.term,publicationId:'pub_math1',digest:'a'.repeat(64),rosterCount:1,
 components:[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'got',name:'Obtained Learning Achievement',fullMarks:20}],
 entries:[{studentId:'s1',isAbsent:false,values:{count:5,got:18},totalObtained:23}]}]};
const body={snapshot,previewOnly:true,cdcGradeApproved:false};
let requests=0,changed=false;
const options={...q,getIdToken:async()=>'test-token',assertCurrent:()=>{if(changed)throw Error('Session changed')},
 fetchImpl:async(url,opts)=>{requests++;assert.equal(url,'/api/v47/committed-report?schoolId=12345&classId=1&examId=1st');
 assert.equal(opts.headers.Authorization,'Bearer test-token');assert.equal(opts.cache,'no-store');assert.equal(opts.redirect,'error');
 return {ok:true,json:async()=>body}}};
const report=await loadCommittedReportPreview(options);
assert.equal(report.summary.rows[0].gpa,4);assert.equal(report.previewOnly,true);
assert.equal(requests,1);
for(const invalid of [{...body,cdcGradeApproved:true},{...body,snapshot:{...snapshot,schoolId:'99999'}}])
 await assert.rejects(loadCommittedReportPreview({...options,fetchImpl:async()=>({ok:true,json:async()=>invalid})}),/Unexpected or foreign/);
await assert.rejects(loadCommittedReportPreview({...options,fetchImpl:async()=>({ok:false})}),/unavailable/);
await assert.rejects(loadCommittedReportPreview({...options,fetchImpl:async()=>({ok:true,json:async()=>{throw Error('HTML')}})}),/static Hosting/);
await assert.rejects(loadCommittedReportPreview({...options,fetchImpl:async()=>{changed=true;return {ok:true,json:async()=>body}}}),/Session changed/);
console.log('PASS V47 committed report browser client: scoped preview, no fallback, unavailable API, stale session and foreign payload refused');

import {assertLegacyReportGridCount} from './verified-legacy-grade-report.mjs';
import {neError} from './nepali-feedback.mjs';
assert.doesNotThrow(()=>assertLegacyReportGridCount(22,8,176));
for(const [students,subjects,records] of [[11,6,0],[22,8,22],[25,8,24],[1,1,2]]){
 assert.throws(()=>assertLegacyReportGridCount(students,subjects,records),e=>e.code==='smss/incomplete-legacy-grid'&&e.reportCounts.expected===students*subjects&&neError(e).includes(String(records)+' अङ्क अभिलेख'));
}
assert.throws(()=>assertLegacyReportGridCount(22,8,-1),/Invalid report inventory/);
assert.match(read,/if\(after\.role!==before\.role\)/);
assert.match(read,/selectConfiguredLegacyReportSubjects\(/);
assert.match(read,/filterLegacyReportMarksToConfiguredSubjects\(/);
assert.match(read,/assertLegacyReportGridCount\(roster\.count,subjects\.length,records\.length,summarizeLegacyReportSubjectCoverage/);
assert.match(read,/prepareLegacyGradeReport\(\{schoolId,school:branding,classNo:String\(classNo\),term,examId,students:roster\.students,subjects,records\}/);
console.log('PASS real inventory count mismatch blocks report with precise Nepali guidance; no grading or permission changes');

for(const name of ['mark-ledger','mark-entry-ledger'])assert.match(get('./'+name+'.html'),/value="configuredCommitted"/);
for(const name of ['grade-ledger','grade-sheet'])assert.doesNotMatch(get('./'+name+'.html'),/value="configuredCommitted"/);
assert.match(get('./spark-committed-report.mjs'),/configuredMarks===true\?prepareConfiguredMarksReview/);
assert.match(ui,/configuredMarks:source==='configuredCommitted'/);
assert.match(ui,/source==='configuredDraft'&&member.role!=='school_admin'/);
const {prepareConfiguredMarksReview}=await import('./configured-marks-review.mjs');
const custom=prepareConfiguredMarksReview({schoolId:'12345',classNo:'9',term:'1st',students:[{id:'s1',schoolId:'12345',class:'9',active:true}],subjects:[{id:'math',schoolId:'12345',class:'9',active:true,name:'Math'}],bySubject:new Map([['math',{components:[{key:'a',name:'Assessment',fullMarks:137.5},{key:'p',name:'Project',fullMarks:62.5}],entries:[{studentId:'s1',isAbsent:false,values:{a:100,p:50},totalObtained:150}]}]]),committed:true});
assert.deepEqual(custom.tableFor('number').rows[0].slice(-3),[150,200,75]);
assert.match(await custom.excelFor('number').text(),/COMMITTED MARKS PREVIEW/);
assert.equal(custom.publicationAllowed,false);assert.throws(()=>custom.tableFor('grade'));
console.log('PASS configured committed marks preview uses arbitrary stored maxima; no GPA or official export');

for(const name of ['grade-ledger','grade-sheet']){
 assert.match(get('./'+name+'.html'),/value="configuredGradeDraft" disabled/);
 assert.match(get('./'+name+'.html'),/value="configuredGradeCommitted"/);
}
for(const name of ['mark-ledger','mark-entry-ledger'])assert.doesNotMatch(get('./'+name+'.html'),/value="configuredGradeDraft"/);
assert.match(ui,/configuredGrade&&data\.configuredGradePreview!==true/);
assert.match(ui,/source==='configuredGradeDraft'&&member\.role!=='school_admin'/);
for(const name of ['spark-draft-report','spark-committed-report'])assert.match(get('./'+name+'.mjs'),/configuredGrade===true\?prepareConfiguredGradeReview/);

// Settings-based source is selected on login and class change; historical
// V46 remains explicitly selectable and no private Draft is exposed to Viewer.
assert.match(ui,/function selectSettingsReportSource\(\)/);
assert.match(ui,/admin\?'configuredGradeDraft':'configuredGradeCommitted'/);
assert.match(ui,/admin\?'configuredDraft':'configuredCommitted'/);
assert.match(ui,/selectSettingsReportSource\(\);resetExamSelection\(\);/);
assert.match(ui,/schoolClass'\)\.onchange=\(\)=>\{if\(actor&&\(compact&&automaticSource\|\|\$\('reportSource'\)\.value!=='legacy'\|\|isUpperSecondary\(\)\)\)selectSettingsReportSource\(\)/);
assert.match(ui,/function reportSelectionHelp\(\)/);
assert.match(ui,/source==='legacy'\?'Previous Marks':'Saved Marks'/);
console.log('PASS Settings-based report source default; historical reference explicit and role gates retained');

assert.match(ui,/configuredClass=isLedgerClass\(/);

// Explicit historical selection never creates drafts or auto-loads another source.
for(const page of ['mark-entry-ledger.html','mark-ledger.html','grade-ledger.html','grade-sheet.html'])assert.match(readFileSync(new URL('./'+page,import.meta.url),'utf8'),/id="historicalReference" type="button"/);
assert.match(ui,/\$\('historicalReference'\)\.onclick=/);
assert.match(ui,/\$\('reportSource'\)\.value='legacy';\s*\$\('reportSource'\)\.dispatchEvent/);

for(const page of ['mark-ledger','mark-entry-ledger']){
 const html=get('./'+page+'.html');
 assert.match(html,/id="partialHistorical" type="checkbox" disabled/);
 assert.match(html,/id="partialHistoryArea" hidden/);
 assert.match(html,/@media print\{[^}]*#partialHistoryArea[^}]*display:none!important/);
}
for(const page of ['grade-ledger','grade-sheet'])assert.doesNotMatch(get('./'+page+'.html'),/id="partialHistorical"/);
// Both marks-only ledgers may show the incomplete historical inventory;
// grade reports and all other sources remain outside the partial scope.
assert.ok(ui.includes("const partialScope=source==='legacy'&&['number','entry'].includes(reportMode)&&!!$('partialHistorical');"));
assert.match(ui,/const partialOnIncomplete=partialScope;/);
assert.match(read,/partialOnIncomplete!==true\|\|error\.code!=='smss\/incomplete-legacy-grid'/);
assert.match(ui,/if\(!partialScope\|\|\(!partialMarksOnly&&!partialOnIncomplete\)/);
assert.match(ui,/if\(data\.historicalMarksInventory===true\)/);
assert.match(ui,/report\.historicalMarksInventory===true\|\|\$\('exportExcel'\)\.disabled/);
assert.match(read,/if\(partialMarksOnly===true\)/);

// Explicit historical action loads the selected class/term with the existing guarded loader.
assert.match(ui,/\$\('historicalReference'\)\.onclick=\(\)=>\{[\s\S]*?if\(!actor\|\|busy\|\|loading\)return;[\s\S]*?\$\('reportSource'\)\.value='legacy';[\s\S]*?void \$\('load'\)\.onclick\(\);/);
for(const page of ['mark-entry-ledger.html','mark-ledger.html','grade-ledger.html','grade-sheet.html','native-grade-report-view.mjs'])assert.match(get('./'+page),/>Load Previous Marks<\/button>/);
const marks=get('./marks-entry-console.mjs');
assert.doesNotMatch(marks,/Development preview only; mark saving is disabled/);
assert.match(marks,/पूर्ण विषयका अङ्क जाँचेर Save गर्नुहोस्। नतिजा प्रकाशन Online Result Publish बाट हुन्छ/);


 // Standalone and dashboard-native review controls must stay in parity.
 const {VIEWS}=await import('./native-grade-report-view.mjs');
 for(const name of ['mark-ledger','mark-entry-ledger']){
  const {markup,style}=VIEWS[name];
  for(const id of ['partialHistorical','partialHistoryArea','partialHistoryTable','partialHistoryPrevious','partialHistoryNext','partialHistoryPage'])assert.match(markup,new RegExp('id="'+id+'"'));
  assert.match(markup,/id="partialHistoryArea" hidden/);
  assert.match(style,/@media print\{[^}]*#partialHistoryArea[^}]*display:none!important/);
 }
 for(const name of ['grade-ledger','grade-sheet'])assert.doesNotMatch(VIEWS[name].markup,/id="partialHistorical"/);
 console.log('PASS native and standalone historical inventory controls and print restriction');

// Grade XI/XII cannot use V46/IEMIS report fallbacks even if an old source is manually selected.
assert.match(ui,/function nebSourceAllowed\(source\)\{return isUpperSecondary\(\)\?source==='nebPrivateDraft'/);
assert.match(ui,/option\.hidden=isUpperSecondary\(\)\?option!==o:option===o/);
assert.match(ui,/historicalReference'\)\.hidden=isUpperSecondary\(\)/);
assert.match(ui,/if\(!nebSourceAllowed\(\$\('reportSource'\)\.value\)\)\{clearReview\(\);status\(/);
console.log('PASS NEB-only Grade XI/XII report source guard; V46 historical reports remain available for Classes 1–10');

import {prepareConfiguredGradeReview} from './configured-grade-review.mjs';
const partialSchoolId='12345',partialClass='9',partialTerm='1st';
const partialStudents=[
 {id:'s1',schoolId:partialSchoolId,class:partialClass,active:true,nameEnglish:'Alpha Student'},
 {id:'s2',schoolId:partialSchoolId,class:partialClass,active:true,nameEnglish:'Beta Student'}
];
const partialSubjects=[
 {id:'math',schoolId:partialSchoolId,class:partialClass,active:true,name:'Mathematics',creditHour:4},
 {id:'science',schoolId:partialSchoolId,class:partialClass,active:true,name:'Science',creditHour:4}
];
const partialComponents=[{key:'written',name:'Written',fullMarks:50},{key:'oral',name:'Oral',fullMarks:50}];
const partialBySubject=new Map([
 ['math',{components:partialComponents,entries:[{studentId:'s1',isAbsent:false,values:{written:40,oral:45},totalObtained:85}]}],
 ['science',{components:partialComponents,entries:[],missing:true}]
]);
const partial=prepareConfiguredGradeReview({schoolId:partialSchoolId,school:{nameEnglish:'Synthetic School'},classNo:partialClass,term:partialTerm,students:partialStudents,subjects:partialSubjects,bySubject:partialBySubject});
assert.equal(partial.configuredGradePreview,true);
assert.equal(partial.summary.complete,false);
assert.equal(partial.missingSubjectCount,1);
assert.equal(partial.summary.rows[0].gpa,null);
assert.equal(partial.summary.rows[1].gpa,null);
assert.equal(partial.summary.rows[1].subjects[0].summary.missing,true);
// V46 Gradewise layout: marks not yet saved show '—' (as in V46), GPA '—'.
assert.match(partial.ledger.body,/<td>—<\/td>/);
const partialSheet=partial.printFor('s1');
assert.equal(partialSheet.ready,true);
assert.match(partialSheet.html,/INCOMPLETE MARKS/);
assert.match(partialSheet.html,/GPA\)?: Missing/);
assert.match(partialSheet.html,/Missing \/ 100/);
assert.match(partial.printFor('s2').html,/Missing \/ 100/);
assert.match(partialSheet.html,/Internal Grade<\/th>/);
assert.match(partialSheet.html,/Missing<\/td>/);
const emptyBySubject=new Map(partialSubjects.map(s=>[s.id,{components:partialComponents,entries:[],missing:true}]));
const noMarks=prepareConfiguredGradeReview({schoolId:partialSchoolId,school:{nameEnglish:'Synthetic School'},classNo:partialClass,term:partialTerm,students:partialStudents,subjects:partialSubjects,bySubject:emptyBySubject});
assert.equal(noMarks.summary.complete,false);
assert.equal(noMarks.summary.rows[0].gpa,null);
assert.equal(noMarks.printFor('s2').ready,true);
assert.match(noMarks.printFor('s2').html,/GPA\)?: Missing/);
console.log('PASS incomplete configured Grade Sheet: saved subjects show, missing marks/grades/GPA are explicitly labelled Missing; zero saved subjects still render a pending-GPA sheet');
