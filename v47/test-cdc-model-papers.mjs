// Every CDC-model paper: many sets, each recounted against the CDC grid, all printable and exportable.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CDC_MODEL_PAPERS} from './cdc-model-catalog.mjs';
import {buildPaper,checkPaper,nextRecent,paperQuestions} from './cdc-model-engine.mjs';
import {renderPaper} from './cdc-model-render.mjs';
import {buildPaperDocx} from './cdc-model-docx.mjs';
import {practiceKey} from './question-practice-duty.mjs';
const SETS=Number(process.env.SMSS_PAPER_SETS||300),text=b=>new TextDecoder().decode(b);
for(const entry of CDC_MODEL_PAPERS){
 const spec=(await entry.load()).default,name='Class '+entry.grade+' '+spec.titleEn;
 assert.equal(spec.grade,entry.grade,name);assert.match(spec.source,/^https?:\/\/|CDC|moecdc/i,name+' names its CDC source');
 const seen=new Set();let recent={},previous=null,repeated=0,slots=0;
 for(let seed=1;seed<=SETS;seed++){
  const paper=buildPaper(spec,{seed,recent});checkPaper(spec,paper);
  const list=paperQuestions(paper),words=list.map(q=>JSON.stringify([q.ne,q.en,q.lines,q.passage,q.parts,q.choose,q.either,q.table]));assert.equal(list.length,spec.sections.reduce((n,s)=>n+s.slots.length,0));
  recent=nextRecent(spec,paper,recent);seen.add(words.join());
  if(previous)words.forEach((w,i)=>{slots++;if(w===previous[i])repeated++;});
  previous=words;
  if(seed<=25)for(const lang of spec.lang==='both'?['both','ne','en']:[spec.lang]){
   const html=renderPaper(spec,paper,{schoolName:'Test & <School>',examName:'Test',lang,answers:true,grid:true});
   assert.doesNotMatch(html,/undefined|\[object|\bNaN\b|\[\[|<School>/,name+' '+lang+' seed '+seed);
   assert.doesNotMatch(html,/<script|\son\w+=/i);
  }
 }
 assert.ok(seen.size>SETS*.9,name+' gives different sets');
 assert.ok(repeated/slots<.16,name+' does not repeat the last set: '+repeated+'/'+slots);
 const docx=text(await buildPaperDocx(spec,buildPaper(spec,{seed:7}),{schoolName:'Test & School',examName:'Test',answers:true,grid:true},()=>({bytes:new Uint8Array([1]),w:10,h:10})));
 assert.ok(docx.startsWith('PK'));assert.match(docx,/Test &amp; School/);assert.doesNotMatch(docx,/>undefined<|\[\[/);
 console.log('PASS',name,SETS,'sets match the CDC grid;',seen.size,'different');
}
// A teacher sees a class and subject only through an exact subject name.
assert.equal(practiceKey(6,'Mathematics'),'math');assert.equal(practiceKey(7,'Health, Physical and Creative Arts'),'creative');
assert.equal(practiceKey(10,'Social Studies'),'social');assert.equal(practiceKey(5,'Mathematics'),null);assert.equal(practiceKey(8,'Computer Science'),null);
const panel=readFileSync(new URL('./cdc-model-paper-panel.mjs',import.meta.url),'utf8');
assert.match(panel,/sandbox="allow-same-origin allow-modals"/);assert.doesNotMatch(panel,/setDoc|addDoc|fetch\(/);
for(const page of ['question-paper.html','native-review-workspace.mjs'])assert.match(readFileSync(new URL('./'+page,import.meta.url),'utf8'),/cdcModelArea/);
console.log('PASS CDC model paper permissions and page wiring');
