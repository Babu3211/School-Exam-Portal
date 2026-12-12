import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compareAcademicSources} from './v46-academic-evidence.mjs';
const {subjects}=compareAcademicSources();
assert.deepEqual(subjects['3:nepali'],{themes:11,achievements:201,rawFullMarks:804});
assert.equal(subjects['3:serophero'].rawFullMarks,140);
assert.equal(subjects['3:hamrodhunibeshi'],undefined);
for(const [target,from,to] of [
 ['iemis-ledger.js','3.6','3.7'],
 ['iemis-entry.js','// V46 source','const changed=1; // V46 source'],
 ['primary-assessment-v46-lower-language.mjs','cdcGrade3NepaliRows','changedRows'],
 ['primary-assessment-reference-2083.json','"page": 18','"page": 19']
]){
 let altered=false;
 assert.throws(()=>compareAcademicSources(name=>{
  const text=readFileSync(new URL(name,import.meta.url),'utf8');
  if(name!==target)return text;
  altered=text.includes(from);
  return text.replace(from,to);
 }));
 assert.ok(altered,target);
}
console.log('PASS V46 academic evidence and four drift cases');
