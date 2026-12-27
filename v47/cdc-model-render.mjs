/** Prints a CDC-model paper: one block list feeds both the A4 page and the Word file,
 * so both always hold the same questions. All text is escaped here. */
import {neDigits,paperQuestions,gridSummary,LEVELS} from './cdc-model-engine.mjs';
import {drawFigure} from './cdc-model-figures.mjs';
const KA=['क','ख','ग','घ','ङ','च','छ'],A=['अ','आ','इ','ई','उ'],EN='abcdefghijklmnopqrstuvwxyz',RO=['i','ii','iii','iv','v','vi'];
export const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
/** [[a|b]], ^{x}, _{x}, __underline__, ~~bold~~ → token tree (nesting allowed). */
export function tokens(s){
 s=String(s??'');let i=0;
 const read=stop=>{const out=[];let buf='';const flush=()=>{if(buf){out.push({t:'text',v:buf});buf='';}};
  while(i<s.length){
   if(stop&&s.startsWith(stop,i)){i+=stop.length;flush();return out;}
   if(s.startsWith('^{',i)||s.startsWith('_{',i)){const t=s[i]==='^'?'sup':'sub';flush();i+=2;out.push({t,c:read('}')});}
   else if(s.startsWith('[[',i)){flush();i+=2;const n=read('|');out.push({t:'frac',n,d:read(']]')});}
   else if(s.startsWith('__',i)&&stop!=='__'){flush();i+=2;out.push({t:'u',c:read('__')});}
   else if(s.startsWith('~~',i)&&stop!=='~~'){flush();i+=2;out.push({t:'b',c:read('~~')});}
   else buf+=s[i++];
  }
  flush();return out;};
 return read('');
}
const html=(list,cv)=>list.map(x=>x.t==='text'?esc(cv(x.v)):x.t==='frac'?`<span class="fr"><span>${html(x.n,cv)}</span><span>${html(x.d,cv)}</span></span>`:`<${x.t}>${html(x.c,cv)}</${x.t}>`).join('');

/** Block kinds: p {num,ne,en,marks,cls,ind}, table, fig, opts, gap. */
export function paperBlocks(spec,paper,{lang=spec.lang}={}){
 const both=lang==='both',showNe=lang!=='en',showEn=lang!=='ne',B=[];
 const lab=(i,kind='ka')=>spec.partLabels==='roman'?RO[i]+'.':kind==='a'?`(${showNe?A[i]:EN[i]})`:`(${showNe?KA[i]:EN[i]})`;
 const T=x=>({ne:showNe?x.ne:undefined,en:showEn||x.ne==null?x.en:undefined});
 const p=(o,x={})=>B.push({k:'p',...T(x),...o});
 const lines=(list,ind,cls='line')=>list?.forEach(s=>B.push({k:'p',cls,ind,...(spec.lang==='en'?{en:s}:{ne:s})}));
 const markText=m=>showNe?`(${neDigits(m)})`:`(${m})`;
 let n=0;
 for(const s of paper.sections){
  if(s.ne)B.push({k:'group',ne:showNe?s.ne:undefined,en:showEn?s.en:undefined});
  if(s.timeNe)B.push({k:'p',cls:'time',ne:showNe?s.timeNe:undefined,en:showEn?s.timeEn:undefined});
  if(s.headNe)B.push({k:'p',cls:'instr',ne:showNe?s.headNe:undefined,en:showEn?'('+s.headEn+')':undefined});
  if(s.instrNe)B.push({k:'p',cls:'instr',ne:showNe?s.instrNe:undefined,en:showEn?s.instrEn:undefined,marks:showNe?neDigits(s.calc):s.calc});
  if(s.numbering==='restart')n=0;else if(s.numbering?.startsWith('start:'))n=Number(s.numbering.slice(6))-1;
  // One numbered question whose items are a, b, c … (Class 10 Science, Section A and B).
  let inner=0;if(s.asOne){n++;B.push({k:'p',cls:'q',num:n+'.',ne:showNe?s.asOne.ne:undefined,en:showEn?s.asOne.en:undefined,marks:s.asOne.capital&&showNe?neDigits(s.asOne.calc):s.asOne.calc});}
  for(const q of s.questions){
   if(!s.asOne)n++;
   const num=s.asOne?(s.asOne.capital?`(${EN[inner++].toUpperCase()})`:EN[inner++]+'.'):(showNe&&spec.lang==='ne'?neDigits(n):n)+'.';
   const end=q.mark?(showNe&&spec.lang!=='en'?neDigits(q.mark):q.mark):spec.marksAtEnd?String(q.marks):'';
   const marks=end?markText(end):'';
   const figs=[].concat(q.fig||[]).filter(Boolean),side=figs.length===1&&!['chain','web'].includes(figs[0].type);
   if(side)B.push({k:'fig',f:figs,side:true});
   let used=false;const first=(o,x)=>{p({...o,num:used?undefined:num,cls:o.cls||(s.asOne?'part':'q'),marks:used?'':marks},x);used=true;};
   if(q.head)first({},{ne:q.head,en:q.head});
   else if(q.ne||q.en)first({},q);
   if(q.clues)lines([q.clues],1,'clues');
   if(!side&&figs.length)B.push({k:'fig',f:figs});
   if(q.passageTitle)B.push({k:'p',cls:'ptitle',en:q.passageTitle});
   if(q.passage)q.passage.split('\n').forEach(x=>B.push({k:'p',cls:q.by?'verse':'passage',...(spec.lang==='en'?{en:x||' '}:{ne:x||' '})}));
   if(q.by)B.push({k:'p',cls:'by',en:'- '+q.by});
   if(q.table)B.push({k:'table',...q.table});
   lines(q.lines,1);
   if(q.items)q.items.forEach((x,i)=>B.push({k:'p',cls:'part',num:EN[i]+'.',en:x}));
   if(q.partsHead)B.push({k:'p',cls:'instr2',ne:q.partsHead});
   (q.parts||[]).forEach((x,i)=>{
    const level=spec.showPartMarks?`[${x.m}${x.l==='H'?'HA':x.l}]`:'';
    const pm=level||(x.mark?`(${x.mark})`:q.subs&&!q.mark?`(${showNe?neDigits(x.m):x.m})`:'');
    const o={num:x.letter?x.letter+'.':spec.lang==='en'?'A.':lab(i),marks:pm,cls:x.letter||x.items?'task':'part'};
    const one=q.parts.length===1?'':lab(0)+' ';
    if(!used&&!q.passageTitle){B.push({k:'p',cls:'q lead',num:num,ne:showNe?one+x.ne:undefined,en:showEn?(showNe?'':one)+(x.en||''):undefined,marks:pm||marks});used=true;}
    else p({...o,num:(spec.lang==='en'||spec.custom&&q.parts.length===1)&&!x.letter?'':o.num},x);
    if(x.table)B.push({k:'table',...x.table});
    lines(x.lines,2,x.ask?'extract':'line');
    if(x.ask){B.push({k:'p',cls:'instr2',ne:'प्रश्नहरू',ind:1});x.ask.forEach((y,j)=>B.push({k:'p',cls:'part',ind:1,num:lab(j,'a'),ne:y}));}
    x.items?.forEach((y,j)=>{B.push({k:'p',cls:'part',num:EN[j]+'.',en:y});if(x.itemOptions)B.push({k:'opts',list:x.itemOptions[j].map((o,h)=>[RO[h]+'.',o])});});
   });
   (q.either||[]).forEach((x,i)=>{
    if(q.label){p({num:q.either.length>1?lab(i):'',cls:'part'},{ne:x.ne??x.lines[0],en:x.en});lines(x.ne==null?x.lines.slice(1):x.lines,2,x.ne==null?'cont':'line');}
    else{if(i)B.push({k:'p',cls:'or',ne:'अथवा'});if(i===0)first({},x);else p({cls:'q'},x);}
    if(x.sub)lines([x.sub],1);
    x.ask?.forEach((y,j)=>{if(!j)B.push({k:'p',cls:'instr2',ne:'प्रश्न',ind:1});B.push({k:'p',cls:'part',ind:1,num:lab(j,'a'),ne:y});});
   });
   if(q.options){
    // "नेपाली (English)" options keep only the chosen language in a one-language paper.
    const one=o=>{o=Array.isArray(o)?(both?o[0]+' ('+o[1]+')':showNe?o[0]:o[1]):String(o);if(both)return o;const m=/^([^(]*[\u0900-\u097f][^(]*)\((.+)\)$/.exec(o);return m?(showNe?m[1]:m[2]).trim():o;};
    B.push({k:'opts',list:q.options.map((o,i)=>[s.asOne?.capital?`(${EN[i]})`:(spec.optionLabels==='roman'?RO[i]:'ABCD'[i])+'.',one(o)])});}
   B.push({k:'gap'});
  }
 }
 return B;
}
export function answerBlocks(spec,paper){
 const B=[];let n=0;
 for(const s of paper.sections){
  if(s.ne)B.push({k:'p',cls:'agroup',ne:s.ne});
  if(s.numbering==='restart')n=0;else if(s.numbering?.startsWith('start:'))n=Number(s.numbering.slice(6))-1;
  let inner=0;if(s.asOne)n++;
  for(const q of s.questions){
   if(!s.asOne)n++;const num=s.asOne?n+'. '+(s.asOne.capital?`(${EN[inner++].toUpperCase()})`:EN[inner++]+'.'):(spec.lang==='ne'?neDigits(n):n)+'.',key=spec.lang==='en'?'en':'ne';
   const row=(label,text,m)=>B.push({k:'p',cls:'ans',num:label,[key]:text,marks:m?`[${m}]`:''});
   if(q.options)row(num,s.asOne?.capital?`(${q.correct.toLowerCase()})`:spec.optionLabels==='roman'?RO['ABCD'.indexOf(q.correct)]:q.correct);
   if(q.a)row(num,q.a,q.options||q.parts||q.either?'':q.marks);
   q.parts?.forEach((x,i)=>row((i?'':num+' ')+(x.letter?x.letter+'.':spec.lang==='en'||spec.custom&&q.parts.length===1?'':spec.partLabels==='roman'?RO[i]+'.':`(${KA[i]})`),x.a,x.m));
   q.either?.forEach((x,i)=>row((i?'':num+' ')+(q.label&&q.either.length>1?`(${KA[i]})`:i?'अथवा':''),x.a,q.marks));
  }
 }
 return B;
}
/** For a paper from chosen topics: each chosen area's share of the marks by the CDC Grid, and this paper. */
function topicTable(spec,paper){
 const s=gridSummary(paper),{target,levelTarget}=spec.grid,near=x=>String(Math.round(x*2)/2),names=spec.levelNames||{K:'ज्ञान',U:'बोध',A:'प्रयोग',H:'उच्च दक्षता'},L=LEVELS.filter(l=>names[l]);
 const out=[{k:'table',head:['छानिएको एकाइ / क्षेत्र','Grid अनुसारको भाग (लगभग)','यो प्रश्नपत्र'],rows:[...Object.keys(target).map(u=>[spec.unitNames[u],near(target[u]),s.units[u]||0]),['जम्मा',spec.fullMarks,s.marks]]}];
 if(levelTarget)out.push({k:'table',head:['तह',...L.map(l=>names[l])],rows:[['Grid अनुसारको भाग (लगभग)',...L.map(l=>near(levelTarget[l]))],['यो प्रश्नपत्र',...L.map(l=>s.levels[l])]]});
 return out;
}
/** Table that shows the finished paper against the CDC Grid. */
export function gridTable(spec,paper){
 if(spec.custom)return topicTable(spec,paper);
 const s=gridSummary(paper),g=spec.grid,rows=[],L=g.levels&&(spec.levelNames||{K:'ज्ञान',U:'बोध',A:'प्रयोग',H:'उच्च दक्षता'});
 for(const u of Object.keys(spec.unitNames)){
  const need=g.units?.[u],group=g.unitGroups?.find(x=>x.units.includes(Number(u)));
  if(s.units[u]==null)continue;
  rows.push([spec.unitNames[u],need??(group?'समूह '+group.marks:'—'),s.units[u],'मिल्यो']);
 }
 rows.push(['जम्मा',spec.fullMarks,s.marks,'मिल्यो']);
 const out=[{k:'table',head:[spec.areaNames?'क्षेत्र':'एकाइ / क्षेत्र','CDC Grid अङ्क'+(g.unitTolerance?' (±'+g.unitTolerance+')':''),'यो प्रश्नपत्र','जाँच'],rows}];
 if(L)out.push({k:'table',head:['तह',...LEVELS.filter(l=>L[l]).map(l=>L[l])],rows:[['CDC Grid'+(g.levelTolerance?' (±'+g.levelTolerance+')':''),...LEVELS.filter(l=>L[l]).map(l=>g.levels[l])],['यो प्रश्नपत्र',...LEVELS.filter(l=>L[l]).map(l=>s.levels[l])]]});
 return out;
}
/** Heading lines shared by print and Word. */
export function paperHeader(spec,{schoolName='',examName='',lang=spec.lang,setName=''}={}){
 const ne=lang!=='en',en=lang!=='ne',cls=ne?neDigits(spec.grade):spec.grade;
 const mix=(a,b)=>ne&&en?`${a} (${b})`:ne?a:b;
 return {school:schoolName,exam:examName,subject:spec.lang==='en'?`Subject: ${spec.titleEn}`:mix('विषय : '+spec.titleNe,spec.titleEn),
  grade:spec.lang==='en'?'Class: '+spec.grade:mix('कक्षा : '+cls,'Class: '+spec.grade),
  marks:spec.lang==='en'?'Full Marks: '+spec.fullMarks:mix('पूर्णाङ्क : '+neDigits(spec.fullMarks),'Full Marks: '+spec.fullMarks),
  time:spec.lang==='en'?'Time: '+spec.timeEn:mix('समय : '+neDigits(spec.timeNe),'Time: '+spec.timeEn),
  set:setName,all:spec.lang==='en'?spec.allEn:ne?(spec.allNe||''):(spec.allEn||'')};
}
export const gridTitle=spec=>spec.custom?'छानिएको भागको विशिष्टीकरण तालिका':'विशिष्टीकरण तालिकासँग मिलान';
export const cvOf=(spec,lang=spec.lang)=>spec.lang==='ne'?neDigits:x=>x;
export function blocksHtml(blocks,cv=x=>x){
 const h=s=>html(tokens(s),cv),two=b=>[b.ne!=null&&b.ne!==''?`<span lang="ne">${h(b.ne)}</span>`:'',b.en!=null&&b.en!==''&&b.en!==b.ne?`<span lang="en" class="en">${html(tokens(b.en),x=>x)}</span>`:''].filter(Boolean).join(' ');
 return blocks.map(b=>{
  if(b.k==='gap')return '<div class="gap"></div>';
  if(b.k==='group')return `<h3>${two(b)}</h3>`;
  if(b.k==='fig')return `<div class="figs${b.side?' side':''}">${b.f.map(f=>`<figure>${drawFigure(f)}${f.cap?`<figcaption>(${esc(f.cap)})</figcaption>`:''}</figure>`).join('')}</div>`;
  if(b.k==='table')return `<table class="${b.plain?'plain':''}">${b.cap?`<caption>${h(b.cap)}</caption>`:''}${b.head?`<thead><tr>${b.head.map(x=>`<th>${h(x)}</th>`).join('')}</tr></thead>`:''}<tbody>${b.rows.map(r=>`<tr>${r.map(x=>`<td>${h(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  if(b.k==='opts'){const short=b.list.every(x=>x[1].length<34);return `<div class="opts${short?b.list.length===3?' three':' two':''}">${b.list.map(x=>`<div><b>${x[0]}</b> ${h(x[1])}</div>`).join('')}</div>`;}
  return `<div class="p ${b.cls||''} i${b.ind||0}${b.num?' n':''}">${b.num?`<span class="num">${esc(b.num)}</span>`:''}<span class="tx">${two(b)}</span>${b.marks?`<span class="mk">${esc(b.marks)}</span>`:''}</div>`;
 }).join('\n');
}
export const PAPER_CSS=`@page{size:A4;margin:14mm 14mm 14mm 16mm}*{box-sizing:border-box}body{margin:0;background:#fff;color:#000;font:11.5pt/1.55 "Times New Roman","Noto Serif Devanagari","Kalimati","Nirmala UI","Kohinoor Devanagari","Mangal",serif}main{max-width:186mm;margin:auto;padding:6px 10px}
header{text-align:center;margin-bottom:6px}header h1{font-size:16pt;margin:0}header h2{font-size:13pt;margin:0}header .row{display:flex;justify-content:space-between;font-weight:700;text-align:left}header .row span:last-child{text-align:right}header .all{font-style:italic;text-align:left;border-top:1px solid #000;margin-top:3px;padding-top:2px}
h3{text-align:center;font-size:12.5pt;margin:10px 0 2px;break-after:avoid}.p{display:flex;gap:6px;align-items:baseline;break-inside:avoid}.p .tx{flex:1;text-align:justify}.p .num{flex:0 0 auto;min-width:22px}.p .mk{flex:0 0 auto;font-weight:700;white-space:nowrap;align-self:flex-end}.q>.num{font-weight:700}.q,.task,.ptitle,.instr2{break-after:avoid}
.part,.task{padding-left:26px}.task .tx,.task .num{font-weight:700}.part.i1{padding-left:46px}.line,.cont{padding-left:28px}.i2{padding-left:50px}.cont{padding-left:56px}.passage{padding-left:28px}.verse,.extract{padding-left:60px}.by{padding-left:60%}.ptitle{font-weight:700}.ptitle .tx{text-align:center}.clues{padding-left:28px;font-style:italic}.instr{font-weight:700;break-after:avoid}.instr2{font-weight:700;padding-left:28px}.time{justify-content:flex-end;font-weight:700}.time .tx{text-align:right}.or{justify-content:center;font-weight:700}.or .tx{text-align:center}
.gap{height:5px;clear:right}.opts{padding-left:28px;break-inside:avoid}.opts.two{display:grid;grid-template-columns:1fr 1fr;column-gap:14px}.opts.three{display:grid;grid-template-columns:1fr 1fr 1fr;column-gap:14px}.opts b{font-weight:400;display:inline-block;min-width:20px}
table{border-collapse:collapse;margin:4px auto 6px;font-size:10.5pt;break-inside:avoid}th,td{border:1px solid #000;padding:2px 9px;text-align:left}table.plain{width:88%}table.plain th,table.plain td{border:0;padding:1px 9px}caption{font-weight:700}
.figs{display:flex;gap:18px;justify-content:center;align-items:flex-end;flex-wrap:wrap;break-inside:avoid}.figs.side{float:right;margin:0 0 4px 12px}figure{margin:0;text-align:center}figure svg{max-width:100%;height:auto}figcaption{font-size:10pt}
.fr{display:inline-flex;flex-direction:column;vertical-align:middle;text-align:center;line-height:1.15;font-size:.92em;margin:0 2px}.fr>span:first-child{border-bottom:1px solid #000;padding:0 3px}.fr>span{padding:0 3px}sup,sub{line-height:0;font-size:.72em}
.end{text-align:center;margin:8px}.sheet2{break-before:page}.ans{font-size:10.5pt;line-height:1.4}.ans .num{min-width:34px}.agroup{font-weight:700}.foot{font-size:9pt;color:#333;border-top:1px solid #999;margin-top:8px}
@media screen and (max-width:600px){body{font-size:10.5pt}.verse,.extract{padding-left:36px}}`;
export function renderPaper(spec,paper,o={}){
 const lang=o.lang||spec.lang,cv=cvOf(spec,lang),h=paperHeader(spec,{...o,lang});
 // Every slot must be on the page; paperQuestions is the engine's own list.
 if(paperQuestions(paper).length!==spec.sections.reduce((n,s)=>n+s.slots.length,0))throw Error('Question omitted');
 return `<!doctype html><html lang="ne"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(spec.titleEn+' - Class '+spec.grade)}</title><style>${PAPER_CSS}</style></head><body><main>
<header>${h.school?`<h1>${esc(h.school)}</h1>`:''}${h.exam?`<h2>${esc(h.exam)}</h2>`:''}<div class="row"><span>${esc(h.grade)}</span><span>${esc(h.marks)}</span></div><div class="row"><span>${esc(h.subject)}${h.set?' &nbsp; '+esc(h.set):''}</span><span>${esc(h.time)}</span></div>${h.all?`<div class="all">${esc(h.all)}</div>`:''}</header>
<section class="paper">${blocksHtml(paperBlocks(spec,paper,{lang}),cv)}</section><div class="end">–०–</div>
${o.answers?`<section class="sheet2 answers"><h3>उत्तर कुञ्जिका (शिक्षकका लागि) — ${esc(h.subject)}, ${esc(h.grade)}</h3>${blocksHtml(answerBlocks(spec,paper),cv)}</section>`:''}
${o.grid?`<section class="sheet2 grid"><h3>${gridTitle(spec)}</h3>${blocksHtml(gridTable(spec,paper))}<p class="foot">${esc(spec.source)} (${esc(spec.gridYear)}). प्रश्नहरू मौलिक हुन्; प्रयोग गर्नुअघि विषय शिक्षकले एक पटक पढ्नुहोस् ।</p></section>`:''}
</main></body></html>`;
}
