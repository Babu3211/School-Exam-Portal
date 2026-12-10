import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {nativeAcademicRoute,NATIVE_ACADEMIC_ROUTES,dailyPresentationStyle,V46_DAILY_ROUTES,V46_LIST_ROUTES} from './native-academic-presentation.mjs';
const source=readFileSync(new URL('./dashboard-console.mjs',import.meta.url),'utf8');
const routeLine=source.split('\n').find(l=>l.startsWith('const NATIVE_ROUTES='));
const routes=[...routeLine.matchAll(/\['\.\/([^']+)\.html',mount/g)].map(m=>m[1]);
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
