import assert from 'node:assert/strict';
import {subjectAttendanceOptions} from './subject-attendance-panel.mjs';
import {readFileSync} from 'node:fs';
for(const classId of ['ECD','3','5','12']){
 for(const count of [1,3,9,14]){
  const rows=Array.from({length:count},(_,i)=>({id:'sub_'+i,name:'Custom Subject '+i,active:true}));
  const registered=[...rows,{id:'attendance',name:'Daily Attendance',active:true},{id:'inactive',name:'Inactive Subject',active:false}];
  assert.deepEqual(new Set(subjectAttendanceOptions(registered,classId).map(r=>r[0])),new Set(rows.map(r=>r.id)));
  const duties=[{classId,subjectId:rows[0].id},{classId:'10',subjectId:rows.at(-1).id}];
  assert.deepEqual(subjectAttendanceOptions(registered,classId,duties),[[rows[0].id,rows[0].name]]);
  assert.deepEqual(subjectAttendanceOptions(registered,classId,[]),[]);
 }
}
const source=readFileSync(new URL('./subject-attendance-panel.mjs',import.meta.url),'utf8');
assert.match(source,/await readSchoolSubjectCatalog\(\{db,api,actor,schoolId,schoolClass:classId,assertCurrent:check\}\)/);
console.log('PASS subject attendance follows registered class subject names/counts and teacher duty scope');
