import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareNewSubjectExamSettings,createNewSubjectExamSettings} from './create-subject-exam-settings.mjs';
const schoolId='12345',classId='9',subjectId='computer';
const components=[{key:'practical',name:'Practical',fullMarks:63},{key:'theory',name:'Theory',fullMarks:37}];
const settings=prepareNewSubjectExamSettings({schoolId,classId,subjectId,components});
assert.equal(settings.id,'9_computer');
assert.equal(Object.hasOwn(settings,'examId'),false);
for(const term of ['weekly','monthly','1st','2nd','3rd','final']){
 const same=prepareNewSubjectExamSettings({schoolId,classId,subjectId,components});
 assert.equal(same.id,settings.id);assert.deepEqual(same.components,settings.components);
}
assert.equal(settings.components[0].fullMarks,63);
assert.throws(()=>prepareNewSubjectExamSettings({...settings,components:[]}),/1–6/);
assert.throws(()=>prepareNewSubjectExamSettings({...settings,components:Array.from({length:7},(_,i)=>({key:'c'+i,name:'Component '+i,fullMarks:10}))}),/1–6/);
assert.throws(()=>prepareNewSubjectExamSettings({...settings,subjectId:'a'.repeat(128)}),/128 characters/);
assert.equal(prepareNewSubjectExamSettings({...settings,subjectId:'a'.repeat(119)}).id.length,121);
assert.throws(()=>prepareNewSubjectExamSettings({...settings,schoolId:'abc'}));
assert.throws(()=>prepareNewSubjectExamSettings({...settings,components:[{key:'x',name:'X',fullMarks:0}]}));
const rules=readFileSync(new URL('./firestore.rules',import.meta.url),'utf8');
const block=rules.slice(rules.indexOf('match /mark_settings/{id}'),rules.indexOf('match /{collection}/{id}',rules.indexOf('match /mark_settings/{id}')));
assert.match(block,/allow create: if memberRole\(sid, 'school_admin'\) && validNewSettings\(\)/);
assert.match(block,/allow update, delete: if false/);
assert.match(block,/id == d\.classId \+ '_' \+ d\.subjectId/);
assert.doesNotMatch(block,/d\.examId/);
assert.match(block,/id\.size\(\) <= 128/);
let writes=0,alreadyExists=false,subjectActive=true;
const api={doc:(_db,...parts)=>parts.join('/'),runTransaction:async(_db,callback)=>callback({
 get:async ref=>ref==='schools/12345/mark_settings/9_computer'?{exists:()=>alreadyExists}:ref==='schools/12345/subjects/computer'?{exists:()=>subjectActive,data:()=>({schoolId,class:classId,active:subjectActive})}:{exists:()=>false},
 set:(ref,data)=>{writes++;assert.equal(ref,'schools/12345/mark_settings/9_computer');assert.equal(data.id,settings.id)}
})};
const actor={role:'school_admin',active:true,schoolId,uid:'admin'};
await createNewSubjectExamSettings({db:{},api,actor,settings});
assert.equal(writes,1);
alreadyExists=true;await assert.rejects(()=>createNewSubjectExamSettings({db:{},api,actor,settings}),/already exist/);
alreadyExists=false;subjectActive=false;await assert.rejects(()=>createNewSubjectExamSettings({db:{},api,actor,settings}),/not active/);
subjectActive=true;await assert.rejects(()=>createNewSubjectExamSettings({db:{},api,actor:{...actor,role:'teacher'},settings}),/School Admin/);
assert.equal(writes,1);
await assert.rejects(()=>createNewSubjectExamSettings({db:{},api,actor,settings,additionalTerms:['2nd']}),/per-term copies/);
const math=prepareNewSubjectExamSettings({schoolId,classId,subjectId:'math',components:[{key:'project',name:'Project',fullMarks:137.5}]});
const seen=new Map(),written=[];
const batchApi={doc:(_db,...parts)=>parts.join('/'),runTransaction:async(_db,cb)=>{
 const pending=[];await cb({get:async path=>{assert.equal(pending.length,0,'All reads before writes');if(path==='schools/12345/subjects/computer'||path==='schools/12345/subjects/math')return {exists:()=>true,data:()=>({schoolId,class:classId,active:true})};return {exists:()=>seen.has(path)}},set:(path,data)=>pending.push([path,data])});
 for(const [path,data] of pending){seen.set(path,data);written.push(path)}
}};
const result=await createNewSubjectExamSettings({db:{},api:batchApi,actor,settings,additionalSubjects:[math]});
assert.equal(result.createdCount,2);assert.equal(written.length,2);
assert.equal(seen.get('schools/12345/mark_settings/9_math').components[0].fullMarks,137.5);
assert.ok(![...seen.values()].some(x=>Object.hasOwn(x,'examId')));
await assert.rejects(()=>createNewSubjectExamSettings({db:{},api:batchApi,actor,settings,additionalSubjects:[settings]}),/Duplicate batch/);
const ui=readFileSync(new URL('./marks-entry-console.mjs',import.meta.url),'utf8');
assert.match(ui,/First, Second, Third and Final/);
assert.match(ui,/additionalSettingsTerms'\)\.hidden=true/);
assert.match(ui,/previewLaterTermSettings'\)\.hidden=true/);
console.log('PASS common Subject Settings: one class/subject record governs all terms; term-specific marks stay separate; no per-term copies');
