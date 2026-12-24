import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeAcademicRoute,NATIVE_ACADEMIC_ROUTES,dailyPresentationStyle,academicButtonAlignmentStyle,V46_DAILY_ROUTES,V46_LIST_ROUTES} from './native-academic-presentation.mjs';
const source=readFileSync(new URL('./dashboard-console.mjs',import.meta.url),'utf8');
const routeLine=source.split('\n').find(l=>l.startsWith('const NATIVE_ROUTES='));
// Online Result Publish, ID / Admit Cards and the Full Report carry their own complete style.
const routes=[...routeLine.matchAll(/\['\.\/([^']+)\.html',mount/g)].map(m=>m[1]).filter(route=>!['online-result-publish','id-cards','school-report','iemis-importer','iemis-mobile'].includes(route));
assert.match(routeLine,/online-result-publish\.html',mountNativeOnlineResult/);
assert.deepEqual([...routes].sort(),[...NATIVE_ACADEMIC_ROUTES].sort());
assert.equal(new Set(routes).size,23);
for(const route of routes)assert.equal(nativeAcademicRoute('/'+route+'.html'),route);
for(const route of ['/accounting/dashboard-preview.html','/accounting/salary-setup-preview.html','/admin.html','/index.html','/marks-entry.mjs'])assert.equal(nativeAcademicRoute(route),null);
assert.match(source,/close\.mayLeave=\(\)=>disposeNative\?\.mayLeave\?\.\(\)!==false/);
console.log('PASS all 23 native route coverage, finance excluded, native close guard retained');

for(const route of V46_DAILY_ROUTES){assert.match(dailyPresentationStyle(route),/@media screen/);assert.match(dailyPresentationStyle(route),/min-height:44px;font-size:16px/);}
for(const route of V46_LIST_ROUTES){assert.match(dailyPresentationStyle(route),/min-width:680px/);assert.match(dailyPresentationStyle(route),/overflow-x:auto/);}
for(const route of ['mark-ledger','mark-entry-ledger','grade-ledger','grade-sheet','question-paper','accounting','salary-setup-preview'])assert.equal(dailyPresentationStyle(route),'');
for(const route of ['marks-entry','primary-assessment','school-settings','teacher-assigned-class','computer-marks','report-preview'])assert.doesNotMatch(dailyPresentationStyle(route),/min-width:680px/);
console.log('PASS V46 daily presentation scope, readable lists, touch controls, no report or finance changes');

assert.equal(V46_DAILY_ROUTES.length,18);
assert.equal(V46_LIST_ROUTES.length,12);
assert.deepEqual(NATIVE_ACADEMIC_ROUTES.filter(route=>!V46_DAILY_ROUTES.includes(route)).sort(),['grade-ledger','grade-sheet','mark-entry-ledger','mark-ledger','question-paper']);
assert.match(dailyPresentationStyle('teacher-draft-review'),/\.scroll,div/);
assert.match(dailyPresentationStyle('school-admin'),/label:not\(#financeRolePanel \*\)/);
console.log('PASS all 18 non-ledger academic workspaces; Question Paper, finance, teacher numeric grid sizing and print preserved');

import {classifySaveLabel,setRevisionAction} from './save-control-presentation.mjs';
const attrs=new Map();const action={textContent:'',title:'',disabled:true,getAttribute:key=>attrs.get(key)??null,setAttribute:(key,value)=>attrs.set(key,value)};
for(const [revision,label] of [[null,'Save'],[0,'Save'],[1,'Update'],[2,'Update'],[null,'Save']]){
 assert.equal(setRevisionAction(action,revision,'subject draft (not published)'),label);
 assert.equal(action.textContent,label);assert.equal(action.title,label+' subject draft (not published)');assert.equal(attrs.get('aria-label'),action.title);assert.equal(action.disabled,true);
 assert.equal(classifySaveLabel(label).save,true);
}
assert.deepEqual(classifySaveLabel('Update'),{save:true,shorten:false});
assert.equal(classifySaveLabel('Save draft (not published)').shorten,false);
console.log('PASS Save/Update persisted revision labels, accessible scope and disabled state');

import {requestPermanentDeleteReview,deleteReviewBlockerMessages} from './delete-review-client.mjs';
const reviewUser={uid:'admin1',getIdToken:async()=> 'synthetic-token'};
const reviewResult={format:'smss-v47-delete-review-v1',schoolId:'300160001',kind:'student',targetId:'ram',counts:{student_record:1,individual_record_review:2},candidateCounts:{delete:3,replace:0},blockers:[{type:'production_delete_not_enabled'}],reviewFingerprint:'a'.repeat(64),writeAuthorized:false,inventoryComplete:false,permanentDeletion:true};
const reviewArgs={auth:{currentUser:reviewUser},schoolId:'300160001',kind:'student',targetId:'ram',assertCurrent:()=>{},fetcher:async(url,options)=>{
 assert.equal(url,'/api/v47/delete/review');assert.equal(options.redirect,'error');assert.equal(options.headers.Authorization,'Bearer synthetic-token');
 assert.deepEqual(JSON.parse(options.body),{schoolId:'300160001',kind:'student',targetId:'ram'});
 return {ok:true,headers:{get:()=> 'application/json'},json:async()=>({result:reviewResult})};
}};
assert.deepEqual(await requestPermanentDeleteReview(reviewArgs),{counts:reviewResult.counts,candidateCounts:reviewResult.candidateCounts,reviewFingerprint:reviewResult.reviewFingerprint,blockerMessages:['वास्तविक स्थायी Delete सक्रिय छैन।'],writeAuthorized:false});
for(const bad of [{...reviewResult,targetId:'sita'},{...reviewResult,writeAuthorized:true},{...reviewResult,inventoryComplete:true},{...reviewResult,counts:{student_record:-1}}])await assert.rejects(requestPermanentDeleteReview({...reviewArgs,fetcher:async()=>({ok:true,headers:{get:()=> 'application/json'},json:async()=>({result:bad})})}),/Unverified/);
await assert.rejects(requestPermanentDeleteReview({...reviewArgs,fetcher:async()=>({ok:true,headers:{get:()=> 'text/html'}})}),/unavailable/);
await assert.rejects(requestPermanentDeleteReview({...reviewArgs,assertCurrent:()=>{throw Error('School session changed')}}),/session changed/);
console.log('PASS same-origin Delete review client: scope, HTML fallback, stale session and false write permission');

for(const [kind,targetId,key] of [['staff','staff1','staff_record'],['exam','1st','exam_record']]){
 const result={...reviewResult,kind,targetId,counts:{[key]:1,dependent_record_review:0},candidateCounts:{delete:1,replace:0}};
 const reviewed=await requestPermanentDeleteReview({...reviewArgs,kind,targetId,fetcher:async()=>({ok:true,headers:{get:()=> 'application/json'},json:async()=>({result})})});
 assert.equal(reviewed.counts[key],1);assert.equal(reviewed.writeAuthorized,false);
}

assert.deepEqual(deleteReviewBlockerMessages([{type:'finance_scope_excluded',collection:'private_name'},{type:'finance_scope_excluded'},{type:'unknown_server_reason'}]),['तलब/लेखा अभिलेख यस जाँचमा समावेश छैनन्।','थप सुरक्षा जाँच आवश्यक छ।']);
assert.throws(()=>deleteReviewBlockerMessages([null]),/Unverified/);

// Shared action geometry covers academic workspaces including screen report controls only.
for(const route of NATIVE_ACADEMIC_ROUTES.filter(r=>r!=='question-paper')){
 const css=academicButtonAlignmentStyle(route);
 assert.match(css,/@media screen/);assert.match(css,/--academic-action-gap:8px/);assert.match(css,/--academic-action-height:44px/);assert.match(css,/button\[hidden\]/);assert.match(css,/financeRolePanel/);
}
for(const route of ['question-paper','accounting','salary-setup-preview','admin'])assert.equal(academicButtonAlignmentStyle(route),'');
console.log('PASS 22 native academic button-alignment scopes, screen-only, finance and question papers excluded');

for(const route of NATIVE_ACADEMIC_ROUTES.filter(r=>r!=='question-paper')){
 const css=academicButtonAlignmentStyle(route);
 assert.match(css,/flex:0 1 auto!important;width:auto!important/);
 assert.match(css,/\.marks-grid-tools/);
 assert.match(css,/justify-content:flex-start/);
}
const marksView=readFileSync(new URL('./native-marks-entry-view.mjs',import.meta.url),'utf8');
assert.match(marksView,/excelRow\.prepend\(load\);excelRow\.after\(search\)/);
assert.match(marksView,/footer\.append\(\$\('v46GridSave'\),\$\('v46GridReview'\)\)/);
assert.doesNotMatch(marksView,/\.marks-excel>button\{flex:1/);
assert.doesNotMatch(marksView,/\.marks-entry-mode button\{flex:1/);
console.log('PASS compact academic action styles and original Marks Entry control grouping');

assert.match(marksView,/\.marks-grid-import input\[type=file\]\{position:absolute;inset:0/);
assert.match(marksView,/\.marks-grid-import:has\(input:disabled\)/);
assert.match(marksView,/\.compact-marks-grid:has\(#v46GridBody:empty\) \.marks-grid-footer\{display:none!important\}/);
assert.match(marksView,/\.marks-status-panel:has\(#message:empty\)/);
assert.match(marksView,/rawNotice,\$\('iemisSchemaArea'\)/);
const marksController=readFileSync(new URL('./marks-entry-console.mjs',import.meta.url),'utf8');
assert.match(marksController,/if\(collection==='subjects'&&!setup&&\$\('work'\)\.classList\.contains\('compact-marks-workspace'\)\)status\(''\)/);
console.log('PASS phone Marks Entry keeps one warning, native file picker, accessible status, and context-dependent footer');

import {phoneAcademicPresentationStyle} from './native-academic-presentation.mjs';
for(const route of NATIVE_ACADEMIC_ROUTES.filter(r=>r!=='question-paper')){
 const css=phoneAcademicPresentationStyle(route);
 assert.match(css,/@media screen and \(max-width:700px\)/);
 assert.match(css,/grid-template-columns:repeat\(2,minmax\(0,1fr\)\)/);
 assert.match(css,/min-height:44px/);
 assert.match(css,/financeRolePanel/);
 assert.match(css,/button\[hidden\]/);
 assert.doesNotMatch(css,/\.marks-grid-tools|\.marks-entry-mode|@media print/);
}
for(const route of ['mark-ledger','mark-entry-ledger','grade-ledger','grade-sheet']){
 const css=phoneAcademicPresentationStyle(route);
 assert.match(css,/\.report-tabs\{display:grid/);
 assert.match(css,/\.report-actions\{display:grid!important/);
 assert.match(css,/#gradeOutput,#partialHistoryTable/);
 assert.match(css,/overflow-x:auto/);
}
for(const route of ['students','subjects','assignments','attendance','marks-entry','school-admin']){
 assert.doesNotMatch(phoneAcademicPresentationStyle(route),/\.report-tabs/);
}
for(const route of ['question-paper','accounting','salary-setup-preview','admin'])assert.equal(phoneAcademicPresentationStyle(route),'');
console.log('PASS phone academic action pairs, ledger-only controls, local scroll and screen-only safety');

const compactReportView=readFileSync(new URL('./native-grade-report-view.mjs',import.meta.url),'utf8');
const compactReportController=readFileSync(new URL('./grade-report-console.mjs',import.meta.url),'utf8');
assert.match(compactReportView,/details\.id='reportAdvanced';details\.append\(summary,sourceLabel\)/);
assert.match(compactReportView,/#cancel:disabled\{display:none!important\}/);
assert.match(compactReportController,/if\(compact\)\{\$\('progress'\)\.textContent='';return;\}/);
assert.match(compactReportController,/reportErrorDetail'\)\.textContent=detail/);
console.log('PASS compact report choices use existing source guard, advanced options retained, native error details preserved');

// Daily Grade Sheet is the only route with simplified current/previous controls.
const arrangedReports=compactReportView.slice(compactReportView.indexOf('export function arrangeNativeReportWorkspace'));
assert.doesNotMatch(arrangedReports,/reportSavedSource|Saved V46 Marks/);
assert.match(arrangedReports,/if\(name==='grade-sheet'\)\{[\s\S]*?current\.id='reportCurrentSource';current\.textContent='Saved Marks'/);
assert.match(compactReportController,/if\(jpegButton\)jpegButton\.onclick=async\(\)=>\{/);
assert.match(compactReportController,/check\(\);await verifyAgain\(member,seq,review,klass,term\);check\(\);[\s\S]*?renderGradeSheetJpeg\(frame\.contentDocument,term,paired\);check\(\)/);
assert.match(compactReportController,/compact&&automaticSource&&!reviewedAvailable\(\)&&actor\.role==='school_admin'/);
assert.match(compactReportController,/api\.where\('classId','==',klass\),api\.where\('examId','==',term\),api\.limit\(1\)/);
assert.match(compactReportController,/if\(!saved\)\{\$\('reportSource'\)\.value='legacy'/);
assert.match(compactReportController,/automaticPrevious&&await hasSavedClassDraft/);

// Numeric grid and plain text table updates must not trigger complete action scans.
import {academicControlMutation} from './native-academic-presentation.mjs';
const element=(tag,ancestor=null,descendants=[])=>({nodeType:1,matches:selector=>tag===selector,closest:selector=>tag===selector?true:ancestor?.closest(selector),querySelector:selector=>descendants.some(n=>n.matches(selector)||n.querySelector(selector))});
const button=element('button'),details=element('details'),row=element('tr'),cell=element('td',row),plainText={nodeType:3,parentElement:cell},buttonText={nodeType:3,parentElement:button};
const mutation=(target,addedNodes=[],removedNodes=[])=>({type:'childList',target,addedNodes,removedNodes});
assert.equal(academicControlMutation([mutation(row,[cell]),{type:'characterData',target:plainText}],'button'),false);
assert.equal(academicControlMutation([mutation(row,[cell])],'details'),false);
assert.equal(academicControlMutation([mutation(row,[element('td',row,[button])])],'button'),true);
assert.equal(academicControlMutation([mutation(row,[],[button])],'button'),true);
assert.equal(academicControlMutation([{type:'characterData',target:buttonText}],'button'),true);
assert.equal(academicControlMutation([{type:'attributes',target:button}],'button'),true);
assert.equal(academicControlMutation([mutation(row,[details])],'details'),true);
assert.equal(academicControlMutation([{type:'attributes',target:element('section',details)}],'details'),true);
console.log('PASS plain table mutations skip full control scans; inserted, removed, relabelled and hidden controls remain reactive');

for(const route of NATIVE_ACADEMIC_ROUTES.filter(r=>r!=='question-paper')){
 const css=phoneAcademicPresentationStyle(route);
 assert.match(css,/\.module-actions,\.diagnostic-actions,\.form-actions,\.workspace-actions\):not\(#financeRolePanel \*\)>button:not\(\[hidden\]\):not\(:has\(~button:not\(\[hidden\]\)\)\):not\(button:not\(\[hidden\]\)~button\)\{grid-column:1\/-1\}/);
 assert.match(css,/text-align:center;overflow-wrap:anywhere;word-break:normal/);
 assert.match(css,/@media\(max-width:430px\)/);
}
for(const route of V46_LIST_ROUTES){const css=dailyPresentationStyle(route);assert.match(css,/padding:8px;line-height:1\.45/);assert.match(css,/min-height:44px;padding:7px 10px/);assert.match(css,/min-width:680px/);}
console.log('PASS narrow-phone action wrapping, single visible control span, compact readable list tables and finance exclusions');

const compactAttendanceView=readFileSync(new URL('./native-attendance-view.mjs',import.meta.url),'utf8');
assert.match(compactAttendanceView,/समूहगत Save आंशिक हुन सक्छ/);
assert.match(compactAttendanceView,/\['legacyExport','Export Excel'\]/);
assert.match(compactAttendanceView,/\['allPresent','All Present'\]/);
assert.match(compactReportView,/summary\.textContent='Options'/);
assert.match(compactReportView,/if\(warning\)warning\.remove\(\)/);
assert.match(compactReportView,/\['printSheet','Print \/ PDF'\]/);
assert.doesNotMatch(compactReportView.slice(compactReportView.indexOf('export function arrangeNativeReportWorkspace')),/report-scroll-hint/);
console.log('PASS compact attendance and report wording; required warnings and controls retained');
