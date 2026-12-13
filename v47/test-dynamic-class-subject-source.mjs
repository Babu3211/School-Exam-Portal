import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {selectConfiguredSubjects} from './configured-subject-scope.mjs';
import {orderV46SubjectRows} from './v46-subject-order.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';

const schoolId='12345678',uid='test-admin',actor={schoolId,uid,active:true,role:'school_admin'};
const classNames={ECD:['Play'],3:['Nepali','Mathematics','Local Art'],5:['English','Robotics','Music','Local Language','Mathematics','Gardening','Health','Drama','Craft'],12:Array.from({length:14},(_,i)=>'School elective '+(i+1))};
const makeRows=(classId,names)=>names.map((name,i)=>({id:'sub_'+String(i).padStart(2,'0'),schoolId,class:classId,name,active:true,creditHour:1,theoryFullMarks:40,practicalFullMarks:10}));
const makeSettings=(classId,subjectId,examId)=>({id:completeClassDraftId({classId,subjectId,examId}),schoolId,classId,subjectId,examId,active:true,components:[{key:'project',name:'School project',fullMarks:50}]});
let requestedClass='',inventory=[];
const api={doc:(_db,...p)=>p.join('/'),collection:(_db,...p)=>p.join('/'),where:(...v)=>v,orderBy:(...v)=>v,limit:n=>n,query:(...v)=>v,
 getDocFromServer:async path=>({exists:()=>true,data:()=>path==='schools/'+schoolId?{id:schoolId,active:true}:actor}),
 getDocsFromServer:async q=>{assert.equal(q[0],'schools/'+schoolId+'/subjects');assert.deepEqual(q[1],['class','==',requestedClass]);return {docs:inventory.map(({id,...data})=>({id,ref:{path:'schools/'+schoolId+'/subjects/'+id},data:()=>data}))}},
 getDocs:()=>{throw Error('Cached catalogue must never be used')}};
for(const [classId,names] of Object.entries(classNames)){
 requestedClass=classId;inventory=makeRows(classId,names);
 const read=async()=> (await readSchoolSubjectCatalog({db:{},api,actor,schoolId,schoolClass:classId,assertCurrent:()=>{}})).map(row=>({...row,schoolId,class:classId}));
 const registered=await read();
 assert.equal(registered.length,names.length);
 assert.deepEqual(new Set(orderV46SubjectRows(registered,classId).map(r=>r.name)),new Set(names));
 assert.equal(orderV46SubjectRows(registered,classId).length,names.length);
 for(const examId of ['1st','2nd','final']){
  const settings=registered.map(s=>makeSettings(classId,s.id,examId));
  const scope=selectConfiguredSubjects({schoolId,classId,examId,subjects:registered,settings});
  assert.equal(scope.subjects.length,names.length);
  assert.deepEqual(scope.subjects.map(s=>s.id),registered.map(s=>s.id));
  const partial=selectConfiguredSubjects({schoolId,classId,examId,subjects:registered,settings:settings.slice(0,-1)});
  assert.equal(partial.registeredSubjects.length,names.length);
  assert.equal(partial.unconfiguredCount,1);
 }
 inventory=makeRows(classId,[...names,'New custom subject']);
 const refreshed=await read();assert.equal(refreshed.length,names.length+1);
 assert.equal(refreshed.at(-1).name,'New custom subject');
}
const source=readFileSync(new URL('./marks-entry-console.mjs',import.meta.url),'utf8');
const selector=source.slice(source.indexOf('async function loadOptions'),source.indexOf("$('loadStudents').onclick"));
assert.match(selector,/if\(collection==='subjects'\)\{[\s\S]*?await readSchoolSubjectCatalog\(/);
assert.match(selector,/filtered=scope\.registeredSubjects/);
assert.match(selector,/orderV46SubjectRows\(filtered,schoolClass\)/);
assert.ok(!classNames[3].includes('Environmental Science'));
console.log('PASS variable school-defined subject counts, custom names, refresh, class scope, and term-specific settings');
