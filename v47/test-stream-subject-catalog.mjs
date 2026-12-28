import {readFileSync} from 'node:fs';
import {planUpperRosters} from './upper-subject-roster.mjs';
import assert from 'node:assert/strict';
import {STREAM_CLASSES,streamGroups,technicalCommon,technicalSubjects,streamOf,TECHNICAL_CHOICE_910,generalStreams} from './stream-subject-catalog.mjs';
import {electiveSlotForSubject} from './elective-roster-review.mjs';
import {iemisSubjectKey} from './iemis-ledger.js';
import {nebKey,nebParts,nebSubject} from './neb-subject-catalog.mjs';
for(const c of STREAM_CLASSES){
 const general=streamGroups(c,'General'),technical=streamGroups(c,'Technical');
 assert.deepEqual(technical.map(g=>g.name).slice(0,5),['Plant Science','Animal Science','Computer Engineering','Electrical Engineering','Civil Engineering']);
 for(const s of [...general,...technical,...streamGroups(c,'Traditional')].flatMap(g=>g.subjects)){assert.ok(s.name.trim()===s.name&&(s.creditHour===null||s.creditHour>0)&&!/[|{}#@]/.test(s.name+s.code),s.name);if(s.theory!==null)assert.equal(s.theory+s.internal,100)}
 // CDC: 32 credit hours a year in every technical group of 11/12; 40 in 9/10, where the common subjects are General's own.
 for(const g of technical.slice(0,5))assert.equal([...technicalCommon(c,g.name),...g.subjects].reduce((n,s)=>n+s.creditHour,0),Number(c)>10?32:40,c+' '+g.name);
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
for(const c of ['9','10']){
 const optional=['Optional I','Optional II'].flatMap(n=>streamGroups(c,'General').find(g=>g.name===n).subjects.map(s=>({...s,name:n+': '+s.name})));
 assert.equal(optional.length,97);assert.equal(streamGroups(c,'Technical').at(-1).subjects.length,6,'Music in both classes');
 const own=[...['General','Traditional'].flatMap(x=>streamGroups(c,x)).filter(g=>!/^Optional/.test(g.name)).flatMap(g=>g.subjects),...streamGroups(c,'Technical').flatMap(g=>technicalSubjects(c,g.name)),...TECHNICAL_CHOICE_910],names=[...new Set([...own,...optional].map(s=>s.name))];
 for(const key of [iemisSubjectKey,nebKey])assert.equal(new Set(names.map(key)).size,names.length);
 assert.ok(own.every(s=>!electiveSlotForSubject(s.name)&&s.creditHour>0)&&optional.every(s=>electiveSlotForSubject(s.name)&&s.creditHour===4),'only Optional I/II follow the choice on the student record');
 assert.equal(streamGroups(c,'Traditional').flatMap(g=>g.subjects).length,9);
}
assert.ok(['11','12'].every(c=>streamGroups(c,'Traditional').flatMap(g=>g.subjects).every(s=>s.creditHour===(/^(Sanskrit Rachana|Buddhist Education|Urdu Grammar)/.test(s.name)?4:5))));
assert.deepEqual(technicalSubjects('11','Civil Engineering').map(s=>s.name).slice(0,5),['Nepali','English','Mathematics (Technical)','Physics (Technical)','Chemistry (Technical)']);
assert.equal(streamOf('11',['Nepali','physics (technical)','applied mechanics'],nebKey),'Civil Engineering');assert.equal(streamOf('11',['Nepali','Physics']),'General');
assert.deepEqual(nebParts('Applied Mechanics').map(p=>p.fullMarks),[50,50]);assert.equal(nebSubject('Physics (Technical)').creditHour,3);assert.equal(nebSubject('Physics').creditHour,5);
// The NEB table has 117 rows; one row holds two names (Jurisprudence in Class 11, Nepalese Legal System in Class 12).
{const names=x=>['General','Traditional'].flatMap(s=>streamGroups(x,s).flatMap(g=>g.subjects)).map(s=>s.name);assert.equal(new Set([...names('11'),...names('12')]).size-1,117)}
assert.equal(streamGroups('11','General').flatMap(g=>g.subjects).find(s=>s.name==='Horticulture').theory,null,'sources disagree: the school is asked');
// A subject taken by all has no list, but a technical one keeps it: the chosen stream is remembered.
{const plan=keep=>planUpperRosters({classId:'9',manifest:{ids:['a','b'],version:1},subjects:[{id:'t',name:'T'}],chosen:new Map([['t',['a','b']]]),keep});
 assert.deepEqual([plan(new Set()),plan(new Set(['t']))],[[],[{subjectId:'t',ids:['a','b'],version:1}]]);}
// 11/12: every stream is made of real subjects of the General list, and is read back from them.
for(const c of ['11','12']){
 const streams=generalStreams(c);assert.deepEqual(streams.map(g=>g.name),['Science','Commerce (Management)','Education','Arts (Humanities)','Law']);
 assert.deepEqual(streams.map(g=>g.fixed.length),[2,2,1,0,3]);for(const g of streams){assert.equal(g.compulsory.length,3);assert.equal(new Set([...g.fixed,...g.options].map(s=>s.name)).size,g.fixed.length+g.options.length)}
 const read=(...n)=>streamOf(c,['Nepali','English',...n]);
 assert.deepEqual([read('Physics','Chemistry','Biology'),read('Accountancy','Economics','Business Studies'),read('Education and Development','Health and Physical Education','Economics'),read('Sociology','History','Economics'),read(...streams[4].fixed.map(s=>s.name))],streams.map(g=>g.name));
 assert.deepEqual([read(),read('Physics','Chemistry','Accountancy','Economics'),read('Dance')],['General','General','General']);
}
// Every name of the usual lists exists in Class 11 or 12 (nothing dropped by a spelling mistake).
{const src=readFileSync(new URL('./stream-subject-catalog.mjs',import.meta.url),'utf8').split('const GENERAL_STREAMS=[')[1].split('\n];')[0],real=new Set(['11','12'].flatMap(c=>streamGroups(c,'General').flatMap(g=>g.subjects.map(s=>s.name))));
 for(const n of [...src.matchAll(/'([^']*\|[^']*)'/g)].flatMap(m=>m[1].split('|')))assert.ok(real.has(n),n);}
console.log('PASS subjects of Classes 9-12 by stream: official credit hours, no clash of names between streams');
