import assert from 'node:assert/strict';
import {STREAM_CLASSES,streamGroups,technicalCommon,technicalSubjects,streamOf} from './stream-subject-catalog.mjs';
import {iemisSubjectKey} from './iemis-ledger.js';
import {nebKey,nebParts,nebSubject} from './neb-subject-catalog.mjs';
for(const c of STREAM_CLASSES){
 const general=streamGroups(c,'General'),technical=streamGroups(c,'Technical');
 assert.deepEqual(technical.map(g=>g.name).slice(0,5),['Plant Science','Animal Science','Computer Engineering','Electrical Engineering','Civil Engineering']);
 for(const s of [...general,...technical,...streamGroups(c,'Traditional')].flatMap(g=>g.subjects)){assert.ok(s.name.trim()===s.name&&(s.creditHour===null||s.creditHour>0)&&!/[|{}#@]/.test(s.name+s.code),s.name);if(s.theory!==null)assert.equal(s.theory+s.internal,100)}
 // CDC 2078: 32 credit hours a year in every technical group.
 for(const g of technical.slice(0,5))assert.equal([...technicalCommon(c,g.name),...g.subjects].reduce((n,s)=>n+s.creditHour,0),32,c+' '+g.name);
}
for(const c of ['11','12']){
 // Both streams in one class: no two subjects may count as the same one in a ledger.
 const names=[...new Set([...streamGroups(c,'Traditional').flatMap(g=>g.subjects),...streamGroups(c,'General').flatMap(g=>g.subjects),...streamGroups(c,'Technical').flatMap(g=>technicalSubjects(c,g.name))].map(s=>s.name))];
 // One code, one name, one place.
 const all=['General','Traditional'].flatMap(x=>streamGroups(c,x).flatMap(g=>g.subjects));assert.equal(new Set(all.map(s=>s.code)).size,all.length);assert.equal(new Set(all.map(s=>s.name)).size,all.length);
 assert.ok(all.every(s=>Math.floor(Number(s.code)/10)%2===(c==='11'?1:0)),'odd codes are Class 11, even ones Class 12');
 assert.equal(streamGroups(c,'General').flatMap(g=>g.subjects).length,86);
 for(const key of [iemisSubjectKey,nebKey])assert.equal(new Set(names.map(key)).size,names.length);
}
assert.deepEqual(technicalSubjects('11','Civil Engineering').map(s=>s.name).slice(0,5),['Nepali','English','Mathematics (Technical)','Physics (Technical)','Chemistry (Technical)']);
assert.equal(streamOf('11',['Nepali','physics (technical)','applied mechanics'],nebKey),'Civil Engineering');assert.equal(streamOf('11',['Nepali','Physics']),'General');
assert.deepEqual(nebParts('Applied Mechanics').map(p=>p.fullMarks),[50,50]);assert.equal(nebSubject('Physics (Technical)').creditHour,3);assert.equal(nebSubject('Physics').creditHour,5);
// The NEB table has 117 rows; one row holds two names (Jurisprudence in Class 11, Nepalese Legal System in Class 12).
{const names=x=>['General','Traditional'].flatMap(s=>streamGroups(x,s).flatMap(g=>g.subjects)).map(s=>s.name);assert.equal(new Set([...names('11'),...names('12')]).size-1,117)}
assert.equal(streamGroups('11','General').flatMap(g=>g.subjects).find(s=>s.name==='Horticulture').theory,null,'sources disagree: the school is asked');
console.log('PASS subjects of Classes 9-12 by stream: 32 credits in each technical group, no clash of names between streams');
