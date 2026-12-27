// Every CDC-model paper: many sets, each recounted against the CDC grid, all printable and exportable.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {CDC_MODEL_PAPERS} from './cdc-model-catalog.mjs';
import {buildPaper,checkPaper,nextRecent,paperQuestions,seededRandom,tools} from './cdc-model-engine.mjs';
import {customSpec} from './cdc-model-custom.mjs';
import {topicGroups} from './cdc-model-topics.mjs';
import {renderPaper} from './cdc-model-render.mjs';
import {buildPaperDocx} from './cdc-model-docx.mjs';
import {practiceKey} from './question-practice-duty.mjs';
// SMSS_PAPER_GRADE=8 checks one class, so that the classes can run side by side.
const PAPERS=CDC_MODEL_PAPERS.filter(p=>!process.env.SMSS_PAPER_GRADE||p.grade===Number(process.env.SMSS_PAPER_GRADE));assert.ok(PAPERS.length);
const SETS=Number(process.env.SMSS_PAPER_SETS||300),text=b=>new TextDecoder().decode(b);
for(const entry of PAPERS){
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
// Papers from the ticked topics only: always exactly the chosen full marks, or a clear answer that it cannot be made.
const CHOSEN=Number(process.env.SMSS_CHOSEN_SETS||60);
for(const entry of PAPERS){
 const spec=(await entry.load()).default,name='Class '+entry.grade+' '+spec.titleEn+', chosen topics',more=entry.more?(await entry.more()).default[entry.grade]:[],groups=topicGroups(spec),all=groups.flatMap(g=>g.topics.map(x=>x.id));
 assert.equal(new Set(all).size,all.length,name+' has no topic twice');
 const kinds=new Set(spec.sections.map(s=>s.slots[0].t)),asked=new Set();
 for(const x of more){
  assert.ok(spec.unitNames[x.u]&&kinds.has(x.t)&&'KUAH'.includes(x.l),name);assert.ok(typeof x.q==='function'||x.q.ne&&(x.q.a||x.q.o||x.q.parts?.every(p=>p.ne&&p.a)&&x.q.parts.reduce((n,p)=>n+p.m,0)===spec.sections.find(s=>s.slots[0].t===x.t).slots[0].m),name+' '+x.q.ne);
  if(x.q.ne){assert.ok(!asked.has(x.q.ne),x.q.ne);asked.add(x.q.ne);}
 }
 for(const s of spec.sections)for(const slot of s.slots)for(const v of slot.v)if(v.ne)assert.ok(!asked.has(v.ne),v.ne);
 let made=0,refused=0,used=[];
 for(let seed=1;seed<=CHOSEN;seed++){
  const t=tools(seededRandom(seed)),full=seed%3?t.pick([10,20,25,30,40,50,75]):t.int(5,100),size=seed%4===0?1:t.int(1,all.length),topics=seed%10===5?all:t.shuffle(all).slice(0,size),r=customSpec(spec,{topics,fullMarks:full,seed,used,more});
  if(!r.spec){refused++;assert.ok(topics.length<all.length||full>spec.fullMarks,name+' '+full);assert.ok(r.near.every(n=>n!==full));for(const n of r.near)assert.ok(customSpec(spec,{topics,fullMarks:n,seed,more}).spec,name+' offers '+n);continue;}
  made++;used=r.ids;
  const paper=buildPaper(r.spec,{seed});checkPaper(r.spec,paper);const list=paperQuestions(paper);
  assert.ok(Math.abs(list.reduce((n,q)=>n+q.marks,0)-full)<1e-9,name+' '+full);
  if(groups[0].topics[0].id.startsWith('unit-'))for(const q of list)assert.ok(topics.includes('unit-'+q.unit),name+' unit '+q.unit);
  if(entry.key==='nepali')for(const q of list)for(const tag of q.tag||[])if(Number.isInteger(tag))assert.ok(topics.includes('lesson-'+tag),name+' lesson '+tag);
  const words=list.map(q=>JSON.stringify([q.ne,q.en,q.lines,q.passage,q.parts,q.items,q.either,q.table,q.fig]));assert.equal(new Set(words).size,words.length,name+' repeats a question, seed '+seed);
  for(const lang of spec.lang==='both'?['both','ne','en']:[spec.lang]){
   const html=renderPaper(r.spec,paper,{examName:'Test',lang,answers:true,grid:true});
   assert.doesNotMatch(html,/undefined|\[object|\bNaN\b|\[\[/,name+' '+lang+' seed '+seed);assert.doesNotMatch(html,/<td>मिल्यो/,name);
  }
  if(seed===5)assert.ok(text(await buildPaperDocx(r.spec,paper,{answers:true,grid:true},()=>({bytes:new Uint8Array([1]),w:10,h:10}))).startsWith('PK'));
 }
 assert.ok(customSpec(spec,{topics:all,fullMarks:spec.fullMarks,seed:1,more}).spec,name);
 for(const bad of [{topics:[],fullMarks:50},{topics:all,fullMarks:4},{topics:all,fullMarks:101},{topics:all,fullMarks:20.5}])assert.throws(()=>customSpec(spec,bad));
 console.log('PASS',name,made,'papers with exact full marks;',refused,'not possible');
}
// A teacher sees a class and subject only through an exact subject name.
assert.equal(practiceKey(6,'Mathematics'),'math');assert.equal(practiceKey(7,'Health, Physical and Creative Arts'),'creative');
assert.equal(practiceKey(10,'Social Studies'),'social');assert.equal(practiceKey(5,'Mathematics'),null);assert.equal(practiceKey(8,'Computer Science'),null);
const panel=readFileSync(new URL('./cdc-model-paper-panel.mjs',import.meta.url),'utf8');
assert.match(panel,/sandbox="allow-same-origin allow-modals"/);assert.doesNotMatch(panel,/setDoc|addDoc|fetch\(/);
for(const page of ['question-paper.html','native-review-workspace.mjs'])assert.match(readFileSync(new URL('./'+page,import.meta.url),'utf8'),/cdcModelArea/);
console.log('PASS CDC model paper permissions and page wiring');
