// CDC assessment forms for Classes 1–5, each subject in the layout of its own CDC guide,
// with the same columns, titles, footers and signatures as V46. One description of a form
// is used for entry on screen, for the saved report, and for Print, Word and Excel.
import {draftThemeSlots} from './primary-assessment-teacher-worksheet.mjs';
import {v46SeroferoPrintedNumber} from './primary-assessment-v46-serofero-text.mjs';
import {lowerAssessmentGrade,upperAssessmentGrade} from './primary-assessment-percentage.mjs';

export const STAGES=Object.freeze(['regular','support']);
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const neDigits=v=>String(v??'').replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]);
const isLower=model=>['1','2','3'].includes(model.grade);
export const isIndicatorModel=model=>model.key==='serophero';
export const isEnglishForm=model=>model.key==='english';
const digitsOf=model=>isEnglishForm(model)?(v=>String(v??'')):neDigits;
const slotCache=new WeakMap();
export function themeSlots(model,themeIndex){
 const all=slotCache.get(model)??[];slotCache.set(model,all);
 return all[themeIndex]??=draftThemeSlots(model,themeIndex);
}
// Serofero outcome numbers run through the whole class, theme after theme.
export function indicatorOutcomeId(model,themeIndex,slotIndex){
 let offset=1;for(let i=0;i<themeIndex;i++)offset+=Number(model.themes[i].scoreBlocks??0);
 return 'cdc2076-g'+model.grade+'-'+(offset+slotIndex);
}
export function themeLabel(model,themeIndex){
 const t=model.themes[themeIndex];
 return isEnglishForm(model)?(t.en||t.theme):t.theme;
}
// The learning outcome as printed: number, content column and text.
export function outcomeText(model,themeIndex,slotIndex){
 const slot=themeSlots(model,themeIndex)[slotIndex],source=slot.sourceText??{title:String(slot.number)},digits=digitsOf(model);
 if(isIndicatorModel(model))return {number:digits(v46SeroferoPrintedNumber(model.grade,model.themes[themeIndex].theme,source.outcome)),content:'',text:source.title};
 if(isLower(model)){
  if(model.key==='english')return {number:digits(slot.number),content:source.aspect??'',text:source.title};
  return {number:digits(slot.number),content:source.aspect??'',text:source.title};
 }
 if(model.key==='mathematics')return {number:digits(slot.number),content:source.title,text:source.achievement||source.title};
 if(model.key==='science'){
  const found=/([0-9०-९]+(?:\.[0-9०-९]+)+)/.exec(slot.cdcReference?.skill??'');
  return {number:found?neDigits(found[1]):digits(slot.number),content:'',text:source.achievement||source.title};
 }
 const parts=source.title.split(' — ');
 if(['nepali','english','socialstudies'].includes(model.key)&&parts.length>1)return {number:digits(slot.number),content:parts.shift(),text:parts.join(' — ')};
 return {number:digits(slot.number),content:'',text:source.title};
}
// A saved or entered value: 1–4, or four yes/no indicators. null when not complete.
export function cellScore(cell){
 const v=cell?.v;
 if(Array.isArray(v))return v.length===4&&v.every(x=>typeof x==='boolean')?v.filter(Boolean).length:null;
 return Number.isInteger(v)&&v>=1&&v<=4?v:null;
}
// CDC rule kept from V46: the mark after additional support counts when there is one.
export function effectiveScore(cell,i){return cellScore(cell(i,'support'))??cellScore(cell(i,'regular'))}
export function themeResult(model,themeIndex,cell){
 const n=themeSlots(model,themeIndex).length;let sum=0,count=0;
 for(let i=0;i<n;i++){const s=effectiveScore(cell,i);if(s!==null){sum+=s;count++}}
 return {sum,count,expected:n,complete:count===n,percentage:count?100*sum/(4*count):null};
}
export function gradeLetter(grade,sum,count){
 if(['1','2','3'].includes(grade))return {letter:lowerAssessmentGrade(sum,count),point:null};
 return upperAssessmentGrade(100*sum/(4*count));
}

// Divides the parts of one line in Word and Excel; on paper and screen the spacing does it.
const SEP='<span class="sep"> | </span>';
const pct=v=>v.toFixed(2)+'%';
const th=(text,{r=1,c=1}={})=>'<th'+(r>1?' rowspan="'+r+'"':'')+(c>1?' colspan="'+c+'"':'')+'>'+esc(text)+'</th>';
const td=(html,{r=1,c=1,cls='',label='',n}={})=>'<td'+(r>1?' rowspan="'+r+'"':'')+(c>1?' colspan="'+c+'"':'')+(cls?' class="'+cls+'"':'')+(label?' data-l="'+esc(label)+'"':'')+(n===undefined||n===null?'':' data-n="'+n+'"')+(/\bmid\b/.test(cls)?' data-align="center"':'')+'>'+html+'</td>';
// Entry boxes need more room than printed marks: fixed shares for date, mark and note, the rest to the text.
const editWidths=d=>{
 if(d.kind==='indicators')return [6,12,17,9,11.5,5,9,11.5,5,14];
 const lead=d.widths.slice(0,-5),sum=lead.reduce((a,b)=>a+b,0);
 return [...lead.map(w=>+(w/sum*37).toFixed(2)),11.5,14,11.5,14,12];
};
const cols=list=>'<colgroup>'+list.map(w=>'<col style="width:'+w+'%">').join('')+'</colgroup>';

function describe(model){
 const subject=model.subjectName,en=isEnglishForm(model),lower=isLower(model);
 const support=en?'Assessment after additional support':'थप सहायतापछिको मूल्याङ्कन';
 if(lower&&model.key==='nepali')return {kind:'rows',title:'मूल्याङ्कन अभिलेखीकरण — नेपाली',lead:['text','aspect','tool'],heads:['सिकाइ उपलब्धि','परीक्षण गर्ने पक्ष','साधन'],
  regular:'नियमित पढाइपछिको मूल्याङ्कन',support,last:'कैफियत',widths:[27,14,15,9,7,9,7,12],foot:'counted',sign:['अभिभावकको दस्तखत','शिक्षकको दस्तखत र मिति'],mark:'अङ्कन'};
 if(lower&&en)return {kind:'rows',title:'English — Learning achievement record',lead:['number','area','textNumbered'],heads:['SN','Areas / Skills','Learning outcomes'],
  regular:'Regular Assessment',support:'Assessment after Remedial Class',last:'Remarks',widths:[5,10,30,10,11,10,11,13],foot:'english',sign:["Teacher's signature and date","Guardian's signature and date"],mark:'Achievement'};
 if(lower&&model.key==='mathematics')return {kind:'rows',title:'विद्यार्थी सिकाइ उपलब्धि मूल्याङ्कन अभिलेख — गणित / Mathematics',lead:['theme','text','criteria'],heads:['थिम','मुख्य सिकाइ उपलब्धि','सूचक'],
  regular:'नियमित पढाइपछिको मूल्याङ्कन',support,last:model.grade==='1'?'कैफियत':'प्रयोग गरिएका मूल्याङ्कनका साधन',method:model.grade!=='1',widths:[10,20,26,9,7,9,7,12],foot:'counted',sign:['अभिभावकको दस्तखत','शिक्षकको दस्तखत र मिति'],mark:'उपलब्धि',roll:'परिचय नम्बर'};
 if(isIndicatorModel(model))return {kind:'indicators',title:'विद्यार्थी मूल्याङ्कन अभिलेख फाराम — हाम्रो सेरोफेरो',heads:['थिम','मुख्य सिकाइ उपलब्धि','उपलब्धि सूचक'],
  regular:'नियमित पढाइपछिको मूल्याङ्कन',support,last:'मूल्याङ्कनका साधन',widths:[8,16,23,8,9,6,8,9,6,7],mark:'अङ्कन',roll:'परिचय नम्बर'};
 if(lower)return {kind:'rows',title:'सिकाइ उपलब्धि मूल्याङ्कन अभिलेख — '+subject,lead:['number','text'],heads:['क्र.सं.','सिकाइ उपलब्धि'],
  regular:'नियमित पढाइपछिको मूल्याङ्कन',support,last:'कैफियत',widths:[6,40,11,8,11,8,16],foot:'counted',sign:['अभिभावकको दस्तखत','शिक्षकको दस्तखत र मिति'],mark:'अङ्कन'};
 const serial=model.key!=='science',content=['nepali','english','mathematics','socialstudies'].includes(model.key);
 const lead=[...(serial?['number']:[]),...(content?['content']:[]),serial?'text':'textNumbered'];
 return {kind:'rows',title:en?'Annex 3 — Learning achievement record':'अनुसूची ३ : '+subject+' — सिकाइ उपलब्धि मूल्याङ्कन अभिलेख',lead,
  heads:[...(serial?[en?'S.N.':'क्र.स.']:[]),...(content?[en?'Language skills':'विषयवस्तु']:[]),en?'Learning outcome indicators':'सिकाइ उपलब्धि'+(model.key==='nepali'?' सूचक':'')],
  regular:en?'Regular class assessment':model.key==='science'?'नियमित सिकाइको मूल्याङ्कन':'नियमित पठनपाठनपछिको मूल्याङ्कन',support,last:en?'Remarks':'कैफियत',
  widths:[...(serial?[5]:[]),...(content?[15]:[]),(serial?0:5)+(content?0:15)+31,10,7,10,7,15],foot:'annex',
  sign:en?["Teacher's signature and date","Parent's signature and date"]:['शिक्षकको दस्तखत र मिति','अभिभावकको दस्तखत र मिति'],mark:en?'Rating':'अङ्कन'};
}
// Column heading for the note box of this subject ("Remarks" or "tools used").
export function noteColumn(model){const d=describe(model);return {label:d.last,method:d.method===true,max:d.method?180:200}}

const signBlock=list=>'<p class="signs">'+list.map(l=>'<span>'+esc(l)+': ………………………………</span>').join(SEP)+'</p>';
function heading(d,{school,model,student,themeIndex}){
 const en=isEnglishForm(model),digits=digitsOf(model),lower=isLower(model);
 const name=en?school?.nameEnglish||school?.nameNepali:school?.nameNepali||school?.nameEnglish;
 const identity=en?['Grade: '+model.grade,...(lower?[]:['Subject: '+model.subjectName]),(lower?'Name of the student: ':'Student: ')+student.name,'Roll No.: '+(student.roll||'')]:
  ['कक्षा: '+digits(model.grade),...(lower?[]:['विषय: '+model.subjectName]),(lower?'विद्यार्थीको नाम: ':'विद्यार्थी: ')+student.name,(d.roll??'रोल नम्बर')+': '+digits(student.roll||'')];
 return (name?'<p class="school">'+esc(name)+'</p>':'')+'<h2>'+esc(d.title)+'</h2><p class="identity">'+identity.map(t=>'<span>'+esc(t)+'</span>').join(SEP)+'</p><p class="unit">'+
  esc((en?(lower?'Theme: ':'Unit: '):lower?'थिम: ':'विषयक्षेत्र: ')+themeLabel(model,themeIndex))+'</p>';
}
function headRows(d,en,extra){
 const sub=[...(extra?['सकेको / नसकेको']:[]),en?'Date':'मिति',d.mark];
 return '<thead><tr>'+d.heads.map(h=>th(h,{r:2})).join('')+th(d.regular,{c:sub.length})+th(d.support,{c:sub.length})+th(d.last,{r:2})+'</tr><tr>'+[0,1].map(()=>sub.map(h=>th(h)).join('')).join('')+'</tr></thead>';
}
/**
 * One CDC form of one student and one theme.
 * cell(i,stage) gives {v,date,note,method,tools} or null.
 * edit, when given, supplies the entry controls: mark(i,stage,j), date(i,stage), note(i), tool(i,j).
 */
export function assessmentForm({school,model,themeIndex,student,cell,edit=null}){
 const d=describe(model),en=isEnglishForm(model),digits=digitsOf(model),slots=themeSlots(model,themeIndex),stageName={regular:d.regular,support:d.support};
 const sheet=(student.roll?student.roll+' ':'')+student.name.slice(0,14)+' '+(themeIndex+1);
 const open='<section class="form-page cdc-form'+(edit?' editing':'')+'" data-orientation="landscape" data-sheet="'+esc(sheet)+'" data-fit>';
 let body='',foot='';
 const date=(i,s)=>edit?edit.date(i,s):esc(digits(cell(i,s)?.date??''));
 if(d.kind==='indicators'){
  const rows=slots.map((slot,i)=>({slot,i,...outcomeText(model,themeIndex,i)}));
  for(const {slot,i,number,text} of rows){
   const source=slot.sourceText,first=i===0||rows[i-1].number!==number||edit;
   let span=1;if(!edit)while(rows[i+span]&&rows[i+span].number===number)span++;
   const title=edit||span===1?number+'. '+text:number+'. '+rows.slice(i,i+span).map(r=>r.text).filter((t,k,a)=>a.indexOf(t)===k).join(' / ');
   if(edit)body+='<tbody class="block">';
   for(let j=0;j<4;j++){
    let tr='';
    if(j===0&&(edit||i===0))tr+=td(esc(themeLabel(model,themeIndex)),{r:edit?4:slots.length*4,cls:'theme whole'});
    if(j===0&&first)tr+=td(esc(title),{r:span*4,cls:'outcome'});
    tr+=td(esc(digits((source.block-1)*4+j+1)+'. '+source.indicators[j]),{cls:'indicator'});
    for(const s of STAGES){
     const c=cell(i,s),v=c?.v?.[j];
     tr+=td(edit?edit.mark(i,s,j):v===true?'सकेको':v===false?'नसकेको':'',{cls:'mid mark '+s,label:stageName[s]});
     if(j===0){const score=cellScore(c);tr+=td(date(i,s),{r:4,cls:'mid date '+s,label:'मिति ('+stageName[s]+')'})+td(score===null?'':esc(digits(score)),{r:4,cls:'mid score '+s,n:score,label:'अङ्कन (४ मा)'})}
    }
    const used=(cell(i,'support')?.tools?.[j]||cell(i,'regular')?.tools?.[j]||''),printed=source.tools?.[j]==='मूल फाराममा खाली'?'':source.tools?.[j]??'';
    tr+=td(edit?edit.tool(i,j,used,printed):esc(used||printed),{cls:'note',label:d.last});
    body+='<tr>'+tr+'</tr>';
   }
   if(edit)body+='</tbody>';
  }
  const average=s=>{const scores=slots.map((_,i)=>cellScore(cell(i,s)));return scores.every(v=>v!==null)?digits((scores.reduce((a,b)=>a+b,0)/scores.length).toFixed(2)):'—'};
  foot='<tfoot><tr>'+td('औसत अङ्क',{c:3})+STAGES.map(s=>td(average(s),{c:3,cls:'mid'})).join('')+td('')+'</tr>'+['शिक्षकको सही','अभिभावकको सही'].map(l=>'<tr>'+td(l,{c:3})+td('&nbsp;',{c:3})+td('&nbsp;',{c:3})+td('')+'</tr>').join('')+'</tfoot>';
  return open+heading(d,{school,model,student,themeIndex})+'<table>'+cols(edit?editWidths(d):d.widths)+headRows(d,false,true)+(edit?body:'<tbody>'+body+'</tbody>')+foot+'</table></section>';
 }
 const texts=slots.map((_,i)=>outcomeText(model,themeIndex,i));
 // English Classes 1–3: outcomes are numbered inside each skill area, one serial number per area.
 const areas=[];texts.forEach((t,i)=>{const last=areas.at(-1);if(last&&last.name===t.content)last.count++;else areas.push({name:t.content,start:i,count:1})});
 slots.forEach((slot,i)=>{
  const t=texts[i],source=slot.sourceText??{},area=areas.find(a=>i>=a.start&&i<a.start+a.count),startsArea=area.start===i;
  let tr='';
  for(const [k,column] of d.lead.entries()){
   const merged=d.lead.includes('area')&&(column==='area'||column==='number');
   if(merged){if(edit||startsArea)tr+=td(esc(column==='area'?area.name:digits(areas.indexOf(area)+1)),{r:edit?1:area.count,cls:column==='number'?'mid serial':'theme'});continue}
   if(column==='theme'){if(edit||i===0)tr+=td(esc(themeLabel(model,themeIndex)),{r:edit?1:slots.length,cls:'theme whole'});continue}
   if(column==='number')tr+=td(esc(t.number),{cls:'mid serial'});
   else if(column==='content')tr+=td(esc(t.content),{cls:'content'});
   else if(column==='aspect')tr+=td(esc(source.aspect??''),{cls:'content',label:d.heads[k]});
   else if(column==='tool')tr+=td(esc(source.tool??''),{cls:'content',label:d.heads[k]});
   else if(column==='criteria')tr+=td((source.criteria??[]).map(([ne],j)=>'<p class="line">('+digits(4-j)+') '+esc(ne)+'</p>').join(''),{cls:'criteria',label:d.heads[k]});
   else tr+=td(esc((column==='textNumbered'?(d.lead.includes('area')?(i-area.start+1)+'. ':t.number+' '):'')+t.text),{cls:'outcome'});
  }
  for(const s of STAGES){const v=cellScore(cell(i,s));tr+=td(date(i,s),{cls:'mid date '+s,label:stageName[s]})+td(edit?edit.mark(i,s):v===null?'':esc(digits(v)),{cls:'mid mark '+s,n:edit?undefined:v})}
  const field=d.method?'method':'note';
  tr+=td(edit?edit.note(i):esc(cell(i,'support')?.[field]||cell(i,'regular')?.[field]||''),{cls:'note',label:d.last});
  body+=edit?'<tbody class="block"><tr>'+tr+'</tr></tbody>':'<tr>'+tr+'</tr>';
 });
 const r=themeResult(model,themeIndex,cell),lead=d.lead.length,rest=5;
 const lines=d.foot==='annex'?[[en?'Unit-wise total':'विषयक्षेत्रगत अङ्कको जोड',r.complete?r.sum:'—'],[en?'Achieved percentage':'उपलब्धि प्रतिशत',r.complete?pct(r.percentage):'—']]:
  d.foot==='english'?[['Total obtained mark',r.complete?r.sum:'—'],['Achieved percentage',r.complete?pct(r.percentage):'—'],['Outcomes assessed',r.count+' / '+r.expected]]:
  [['सिकाइ उपलब्धिको अङ्कको जोड',r.count?r.sum:'—'],['सिकाइ उपलब्धि प्रतिशत',r.count?pct(r.percentage):'—'],['मूल्याङ्कन भएका उपलब्धि',r.count+' / '+r.expected]];
 foot='<tfoot>'+lines.map(([l,v])=>'<tr>'+td(esc(l),{c:lead})+td(esc(digits(v)),{c:rest})+'</tr>').join('')+'</tfoot>';
 return open+heading(d,{school,model,student,themeIndex})+'<table>'+cols(edit?editWidths(d):d.widths)+headRows(d,en,false)+(edit?body:'<tbody>'+body+'</tbody>')+foot+'</table>'+signBlock(d.sign)+'</section>';
}

/** One subject of one student, every theme on one line. cellOf(themeIndex) returns that theme's cell(i,stage). */
export function subjectSummaryPage({school,model,student,cellOf}){
 const en=isEnglishForm(model),digits=digitsOf(model),name=en?school?.nameEnglish||school?.nameNepali:school?.nameNepali||school?.nameEnglish;
 const heads=en?['S.N.','Name of the Unit / Lesson','Number of Learning Achievements (NLA)','Full Marks (NLA × 4)','Obtained Marks','Percentage','Grade']:['क्र.सं.','पाठ/विषयक्षेत्र','सिकाइ उपलब्धि सङ्ख्या','पूर्णाङ्क','प्राप्ताङ्क','प्रतिशत','ग्रेड'];
 const line=(serial,label,r,tag='td')=>'<tr>'+td(esc(digits(serial)),{cls:'mid'})+td(esc(label))+td(esc(digits(r.expected)),{cls:'mid',n:r.expected})+td(esc(digits(r.expected*4)),{cls:'mid',n:r.expected*4})+
  td(r.complete?esc(digits(r.sum)):'—',{cls:'mid',n:r.complete?r.sum:undefined})+td(r.complete?esc(digits(pct(r.percentage))):'—',{cls:'mid'})+td(r.complete?esc(gradeLetter(model.grade,r.sum,r.expected).letter):'—',{cls:'mid'})+'</tr>';
 const results=model.themes.map((_,t)=>themeResult(model,t,cellOf(t)));
 const total=results.reduce((a,r)=>({sum:a.sum+r.sum,count:a.count+r.count,expected:a.expected+r.expected}),{sum:0,count:0,expected:0});
 total.complete=total.count===total.expected;total.percentage=total.count?100*total.sum/(4*total.count):null;
 return '<section class="form-page" data-orientation="portrait" data-sheet="'+esc((student.roll?student.roll+' ':'')+student.name.slice(0,20))+'" data-fit>'+(name?'<p class="school">'+esc(name)+'</p>':'')+
  '<h2>'+esc(en?'Grade '+model.grade+': '+model.subjectName+' — Summative Learning Achievement Assessment Record':'कक्षा '+digits(model.grade)+' : '+model.subjectName+' विषयको समष्टिगत सिकाइ उपलब्धि मूल्याङ्कन अभिलेख')+'</h2>'+
  '<p class="identity"><span>'+esc((en?'Student: ':'विद्यार्थी: ')+student.name)+'</span>'+SEP+'<span>'+esc((en?'Roll No.: ':'रोल नम्बर: ')+digits(student.roll||''))+'</span>'+SEP+'<span>'+esc((en?'Academic year: ':'शैक्षिक सत्र: ')+digits('2083'))+'</span></p>'+
  '<table>'+cols([7,37,14,12,11,11,8])+'<thead><tr>'+heads.map(h=>th(h)).join('')+'</tr></thead><tbody>'+results.map((r,i)=>line(i+1,themeLabel(model,i),r)).join('')+'</tbody><tfoot>'+line('',en?'Total':'जम्मा',total)+'</tfoot></table>'+
  '<p class="progress-note">'+esc((en?'Outcomes assessed: ':'मूल्याङ्कन भएका उपलब्धि: ')+digits(total.count+' / '+total.expected))+'</p>'+
  signBlock(en?["Teacher's signature and date","Parent's signature and date"]:['शिक्षकको दस्तखत र मिति','अभिभावकको दस्तखत र मिति'])+'</section>';
}
/**
 * CDC annual progress report. rows: [{label,hours,sum,count,expected,note}] in the CDC subject order.
 * attendance: {present,recorded}|null; operatingDays: number|null.
 */
export function annualProgressPage({school,grade,student,rows,attendance=null,operatingDays=null}){
 const lower=['1','2','3'].includes(grade),ne=neDigits,blank='______';
 const percentage=attendance&&operatingDays?pct(100*attendance.present/operatingDays):null;
 const identity=['विद्यालयको नाम: '+(school?.nameNepali||school?.nameEnglish||''),'ठेगाना: '+(school?.addressNepali||school?.addressEnglish||''),'सङ्केत नं.: '+ne(school?.code??''),'विद्यार्थीको नाम: '+student.name,'कक्षा: '+ne(grade),
  'परिचय नं./रोल नं.: '+ne(student.roll||''),'अध्ययन गरेको वर्ष: '+ne('2083'),'विद्यालय सञ्चालन भएको दिन: '+(operatingDays?ne(operatingDays):blank),'उपस्थित भएको दिन: '+(attendance?ne(attendance.present):blank),'उपस्थिति प्रतिशत: '+(percentage?ne(percentage):blank)];
 const result=r=>{
  if(!r.expected||r.count!==r.expected)return {text:'—',note:r.note||(!r.expected?'':lower?'मूल्याङ्कन '+ne(r.count+' / '+r.expected):'अपूर्ण')};
  const g=gradeLetter(grade,r.sum,r.expected);
  return {text:g.letter+(g.point===null?'':' ('+g.point.toFixed(1)+')'),note:ne(pct(100*r.sum/(4*r.expected)))};
 };
 const heads=lower?['क्र. सं.','विषयक्षेत्र','पाठ्यघण्टा','समग्र उपलब्धि स्तर']:['क्र. सं.','विषय','पाठ्यघण्टा','सिकाइ उपलब्धि सङ्ख्या','समग्र उपलब्धिस्तर','कैफियत'];
 const pending=[];
 const body=rows.map((r,i)=>{const x=result(r);if(lower&&x.text==='—')pending.push(r.label+': '+(x.note||'मूल्याङ्कन बाँकी'));
  return '<tr>'+td(esc(ne(i+1)),{cls:'mid'})+td(esc(r.label))+td(esc(ne(r.hours)),{cls:'mid',n:r.hours})+(lower?td(esc(x.text),{cls:'mid'}):td(r.expected?esc(ne(r.count+' / '+r.expected)):'—',{cls:'mid'})+td(esc(x.text),{cls:'mid'})+td(esc(x.note)))+'</tr>'}).join('');
 return '<section class="form-page annual" data-orientation="portrait" data-sheet="'+esc((student.roll?student.roll+' ':'')+student.name.slice(0,20))+'" data-fit><h2>'+(lower?'अनुसूची २: विद्यार्थीको सिकाइ उपलब्धिको प्रतिवेदन':'अनुसूची ४ : विद्यार्थीको समग्र प्रगति प्रतिवेदनको ढाँचा')+'</h2><h3>'+(lower?'विद्यार्थीको प्रगति प्रतिवेदन':'प्रगति प्रतिवेदन')+'</h3>'+
  '<div class="meta">'+identity.map(t=>'<p>'+esc(t)+'</p>').join('')+'</div>'+(lower?'<p>विषयक्षेत्रअनुसार विद्यार्थीको उपलब्धि स्तर:</p>':'')+
  '<table>'+cols(lower?[10,46,20,24]:[7,33,13,16,14,17])+'<thead><tr>'+heads.map(h=>th(h)).join('')+'</tr></thead><tbody>'+body+'</tbody></table>'+
  (lower?'<p class="key">उपलब्धि स्तर: A* (≥९०%), A (७५–९०% भन्दा कम), B (६०–७५% भन्दा कम), C (४५–६०% भन्दा कम), D (३०–४५% भन्दा कम), E (३०% भन्दा कम)।</p>':'')+
  (pending.length?'<p class="progress-note">बाँकी: '+esc(pending.join(' | '))+'</p>':'')+
  '<p class="signs three"><span>कक्षा शिक्षक: ……………………</span>'+SEP+'<span>प्रधानाध्यापक: ……………………</span>'+SEP+'<span>मिति: ……………………</span></p></section>';
}
export const FORM_CSS='.form-page .sep{display:none}.form-page{background:#fff;color:#111;font:12px Arial,"Noto Sans Devanagari",sans-serif;box-sizing:border-box}.form-page h2{text-align:center;font-size:15px;margin:2px 0 6px;color:#111}.form-page h3{text-align:center;font-size:14px;margin:0 0 8px;text-decoration:underline;color:#111}.form-page p{margin:4px 0}.form-page .school{text-align:center;font-weight:700;font-size:14px}.form-page .identity{display:flex;flex-wrap:wrap;justify-content:space-between;gap:4px 18px}.form-page .unit{font-weight:700}.form-page table{border-collapse:collapse;width:100%;table-layout:fixed}.form-page :is(th,td){border:1px solid #222;padding:4px 5px;vertical-align:middle;overflow-wrap:anywhere;text-align:left;background:none;color:#111}.form-page th{text-align:center;font-weight:700;background:#f3f5f8}.form-page .mid{text-align:center}.form-page td .line{margin:0}.form-page tfoot td{font-weight:700}.form-page .signs{display:flex;flex-wrap:wrap;justify-content:space-between;gap:10px 24px;margin-top:26px}.form-page .meta{display:grid;grid-template-columns:2fr 1.3fr 1fr;gap:8px 14px;margin:14px 0 8px}.form-page .meta p{margin:0}.form-page.annual td{padding:9px 6px}.form-page .progress-note,.form-page .key{font-size:11px}';
export const PRINT_CSS='@page{size:A4 landscape;margin:9mm}@page portrait-form{size:A4 portrait;margin:12mm}body{margin:0;background:#fff}'+FORM_CSS+'.form-page{break-after:page}.form-page:last-child{break-after:auto}.form-page[data-orientation=portrait]{page:portrait-form}tr{break-inside:avoid}thead{display:table-header-group}tfoot{display:table-row-group}*{print-color-adjust:exact;-webkit-print-color-adjust:exact}';
export function printableHtml(pages,title){
 const portrait=pages.every(p=>p.includes('data-orientation="portrait"'));
 return '<!doctype html><html lang="ne"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+esc(title)+'</title><style>'+(portrait?PRINT_CSS.replace('size:A4 landscape;margin:9mm','size:A4 portrait;margin:12mm'):PRINT_CSS)+'</style></head><body>'+pages.join('')+'</body></html>';
}
