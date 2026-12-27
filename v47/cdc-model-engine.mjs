/**
 * CDC model-question paper engine (Classes 6–10).
 * A "spec" copies the question order, group headings, marks, choices and
 * cognitive level of one CDC model question; every slot holds several original
 * SMSS questions (or number generators), so each paper is new but its shape is
 * always the CDC one. checkPaper() recounts a finished paper against the CDC
 * Grid numbers and throws on any difference.
 *
 * Text marks: [[a|b]] fraction, ^{x} superscript, _{x} subscript, __x__ underline.
 */
export const LEVELS=['K','U','A','H'];
export function seededRandom(seed){
 let a=(Number(seed)>>>0)||1;
 return()=>{a=(a+0x6D2B79F5)>>>0;let t=a;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};
}
export function tools(rng){
 const int=(lo,hi,step=1)=>lo+step*Math.floor(rng()*(Math.floor((hi-lo)/step)+1));
 const pick=a=>a[Math.floor(rng()*a.length)];
 const shuffle=a=>{const b=[...a];for(let i=b.length-1;i>0;i--){const j=Math.floor(rng()*(i+1));[b[i],b[j]]=[b[j],b[i]];}return b;};
 return {rng,int,pick,shuffle};
}
/** Rs. 1234567 → 12,34,567 (Nepali grouping). */
export function rs(n){
 const neg=n<0,[i,d]=String(Math.abs(Math.round(n*100)/100)).split('.');
 const head=i.length>3?i.slice(0,-3).replace(/\B(?=(\d{2})+$)/g,',')+',':'';
 return (neg?'-':'')+head+i.slice(-3)+(d?'.'+d.padEnd(2,'0'):'');
}
export const num=(n,d=2)=>String(Math.round(n*10**d)/10**d);
export const neDigits=s=>String(s).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);
const text=x=>String(x??'').trim();
const levelMarks=q=>{
 const out={K:0,U:0,A:0,H:0};
 if(q.parts?.some(p=>p.l))for(const p of q.parts)out[p.l]+=p.m;
 else out[q.level]+=q.marks;
 return out;
};
const MCQ='ABCD';
function build(slot,index,choice,t){
 const raw=slot.v[choice],q=typeof raw==='function'?raw(t):raw;
 const out={index,unit:slot.u??null,level:slot.l??null,type:slot.t??null,marks:slot.m,variant:choice,
  ne:q.ne,en:q.en,fig:q.fig,table:q.table,passage:q.passage,note:q.note,parts:q.parts?.map(p=>({...p})),
  either:q.either?.map(x=>({...x})),columns:q.columns,a:q.a,choose:q.choose,
  head:q.head,label:q.label,lines:q.lines,subs:q.subs,partsHead:q.partsHead,tag:q.tag,passageTitle:q.passageTitle,by:q.by,clues:q.clues,items:q.items,mark:q.mark};
 if(q.o){
  const order=q.keep?[0,1,2,3]:t.shuffle([0,1,2,3]);
  out.options=order.map(i=>q.o[i]);out.correct=MCQ[order.indexOf(q.k??0)];
 }
 return out;
}
/** recent: Map or object slotIndex → variants already used; they are avoided while others remain. */
export function buildPaper(spec,options={}){
 // uniqueTags: one textbook lesson (or task type) may appear only once in a paper.
 const {seed=Date.now(),recent={}}=options;
 if(!spec.uniqueTags)return compose(spec,seed,recent,seed);
 // First avoid every used variant, then only the last paper's, then accept a repeat.
 const last=Object.fromEntries(Object.entries(recent).map(([k,v])=>[k,v.slice(-1)]));
 for(let i=0;i<4000;i++){const p=compose(spec,seed,i<400?recent:last,(Number(seed)>>>0)+i*104729,i<1200);if(p)return p;}
 throw Error('CDC lesson repetition ('+spec.key+')');
}
function compose(spec,seed,recent,start,strict){
 const t=tools(seededRandom(start)),sections=[],tags=new Set();let index=0;
 for(const s of spec.sections){
  const questions=s.slots.map(slot=>{
   const used=new Set(recent[index]||[]),all=slot.v.map((_,i)=>i);
   const open=spec.uniqueTags?all.filter(i=>!slot.v[i].tag?.some(x=>tags.has(x))):all;
   const free=open.filter(i=>!used.has(i));
   if(!open.length||(strict&&!free.length&&all.length>1)){index++;return null;}
   const choice=t.pick(free.length?free:open);
   slot.v[choice].tag?.forEach(x=>tags.add(x));
   return build(slot,index++,choice,t);
  });
  if(questions.includes(null))return null;
  sections.push({...s,slots:undefined,questions});
 }
 const paper={key:spec.key,grade:spec.grade,subject:spec.subject,seed:Number(seed)>>>0,sections};
 checkPaper(spec,paper);
 return paper;
}
export const paperQuestions=paper=>paper.sections.flatMap(s=>s.questions);
/** Next history: remembers variants until every variant of the slot was used once. */
export function nextRecent(spec,paper,recent={}){
 const slots=spec.sections.flatMap(s=>s.slots),out={};
 for(const q of paperQuestions(paper)){
  const list=[...(recent[q.index]||[]).filter(i=>i!==q.variant),q.variant];
  out[q.index]=list.length>=slots[q.index].v.length?[q.variant]:list;
 }
 return out;
}
export function gridSummary(paper){
 const levels={K:0,U:0,A:0,H:0},units={},types={};let marks=0,count=0;
 for(const q of paperQuestions(paper)){
  marks+=q.marks;count++;
  const lm=levelMarks(q);for(const l of LEVELS)levels[l]+=lm[l];
  if(q.unit!=null)units[q.unit]=(units[q.unit]||0)+q.marks;
  if(q.type){const x=types[q.type]??={K:0,U:0,A:0,H:0,count:0};x[q.level]++;x.count++;}
 }
 return {marks,count,levels,units,types};
}
export function checkPaper(spec,paper){
 const bad=m=>{throw Error('CDC Grid mismatch ('+spec.key+'): '+m);};
 const g=spec.grid,s=gridSummary(paper);
 if(s.marks!==spec.fullMarks)bad('total '+s.marks+' ≠ '+spec.fullMarks);
 if(g.count&&s.count!==g.count)bad('question count '+s.count);
 for(const x of paper.sections){
  const sum=x.questions.reduce((n,q)=>n+q.marks,0);
  if(x.marks!=null&&sum!==x.marks)bad('group marks '+sum+' ≠ '+x.marks);
 }
 if(g.levels)for(const l of LEVELS)if(Math.abs(s.levels[l]-g.levels[l])>(g.levelTolerance??0))bad('level '+l+' '+s.levels[l]+' ≠ '+g.levels[l]);
 if(g.units)for(const [u,m] of Object.entries(g.units))if(Math.abs((s.units[u]||0)-m)>(g.unitTolerance??0)||!s.units[u])bad('unit '+u+' '+(s.units[u]||0)+' ≠ '+m);
 if(g.unitGroups)for(const x of g.unitGroups){
  const sum=x.units.reduce((n,u)=>n+(s.units[u]||0),0);if(sum!==x.marks)bad('area '+x.units+' '+sum+' ≠ '+x.marks);
 }
 if(g.types)for(const [k,row] of Object.entries(g.types))LEVELS.forEach((l,i)=>{if((s.types[k]?.[l]||0)!==row[i])bad(k+' '+l+' '+(s.types[k]?.[l]||0)+' ≠ '+row[i]);});
 for(const q of paperQuestions(paper)){
  const at='question '+(q.index+1);
  if(q.parts){
   const sum=q.parts.reduce((n,p)=>n+p.m,0),need=q.choose?q.choose*q.parts[0].m:sum;
   if(Math.abs(need-q.marks)>1e-9)bad(at+' parts '+need+' ≠ '+q.marks);
   if(q.parts.some(p=>!text(p.a)))bad(at+' part answer missing');
  }else if(q.either){if(q.either.some(x=>!text(x.a)))bad(at+' choice answer missing');}
  else if(!q.options&&!text(q.a)&&!text(q.a?.[0]))bad(at+' answer missing');
  if(q.options){const o=q.options.map(x=>text(Array.isArray(x)?x.join('|'):x));if(o.length!==4||new Set(o).size!==4||o.some(x=>!x))bad(at+' options');}
  if(/undefined|\bNaN\b|Infinity/.test(JSON.stringify(q)))bad(at+' has a broken value');
 }
 return s;
}
