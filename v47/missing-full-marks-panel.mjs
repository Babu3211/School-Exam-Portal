// Subjects & Assessment Settings: every subject of Classes 1–12 that has no full marks in an examination, in one table.
// Without full marks a teacher cannot open the subject in Marks Entry. Nothing is guessed: Classes 1–5 take the number
// the School Admin types; the other classes get the same ready-made parts as the table of one examination.
import {MAIN_TERMS,isPrimaryClass,buildSettings,partTemplates,suggestFromOtherTerms} from './subject-manager-core.mjs';
import {isLedgerClass} from './class-scope.mjs';

// rows: {subject, classId, missing:[{term, achievements|parts}], set:[terms]}
export function missingFullMarks({schoolId,subjects,settings,exams}){
 // An examination counts once it is added in Examinations or has full marks for any subject.
 const terms=MAIN_TERMS.map(([t])=>t).filter(t=>exams.includes(t)||settings.some(s=>s.examId===t&&s.active!==false&&isLedgerClass(s.classId))),bySubject=new Map();
 for(const s of settings){if(!bySubject.has(s.subjectId))bySubject.set(s.subjectId,[]);bySubject.get(s.subjectId).push(s)}
 const rows=[];
 for(const subject of subjects){
  const classId=subject.class;if(subject.active!==true||!isLedgerClass(classId))continue;
  const own=(bySubject.get(subject.id)??[]).filter(s=>s.classId===classId&&s.active!==false),has=t=>own.some(s=>s.examId===t),missing=[];
  for(const term of terms)if(!has(term)){
   const hint=suggestFromOtherTerms({schoolId,classId,subject,term,own});
   missing.push(isPrimaryClass(classId)?{term,achievements:hint?.achievements??''}:{term,parts:hint?.parts??partTemplates(classId,subject.name,term)});
  }
  if(missing.length)rows.push({subject,classId,missing,set:terms.filter(has)});
 }
 return {terms,rows:rows.sort((a,b)=>Number(a.classId)-Number(b.classId)||a.subject.name.localeCompare(b.subject.name,'en'))};
}

export function missingFullMarksPanel({el,schoolId,run,status,createSetting,reload,said,mayDiscard,found}){
 const {terms,rows}=found;if(!rows.length)return null;
 const label=t=>MAIN_TERMS.find(x=>x[0]===t)[1],body=el('tbody');
 const save=chosen=>{
  if(!mayDiscard())return;
  return run('पूर्णाङ्क राख्दै',async()=>{
   let done=0;const failed=[];
   for(const {row,cells} of chosen)for(const m of row.missing){
    const input=cells.get(m.term);if(input&&!input.value.trim())continue; // that examination is left for later
    try{await createSetting(buildSettings({schoolId,classId:row.classId,subjectId:row.subject.id,examId:m.term,...(input?{achievements:input.value}:{parts:m.parts})}));done++}
    catch(e){failed.push('Class '+row.classId+' '+row.subject.name+' '+label(m.term)+': '+said(e))}
   }
   if(done)await reload();
   status((done?done+' पूर्णाङ्क थपियो। अब शिक्षकले Marks Entry मा विद्यार्थी देख्छन्।':'पहिले सिकाइ उपलब्धि संख्या लेख्नुहोस्।')+(failed.length?' Save भएनन् — '+failed.join(' · '):''));
  });
 };
 const all=[];
 for(const row of rows){
  const cells=new Map(),tr=el('tr',{class:'missing','data-missing-subject':row.subject.id},el('td',{},row.classId),el('td',{class:'name'},row.subject.name));
  for(const t of terms){
   const m=row.missing.find(x=>x.term===t);
   if(!m){tr.append(el('td',{class:'mark'},'✓'));continue}
   if(m.parts){tr.append(el('td',{class:'mark'},String(m.parts.reduce((n,p)=>n+Number(p.fullMarks),0)),el('small',{class:'meta'},'missing')));continue}
   const input=el('input',{type:'number',inputmode:'numeric',min:'1',step:'1',value:m.achievements,'aria-label':'Class '+row.classId+' '+row.subject.name+' — '+label(t)});
   input.oninput=()=>{input.touched=true;for(const x of cells.values())if(x!==input&&!x.touched)x.value=input.value}; // one number for all, each can still be changed
   cells.set(t,input);tr.append(el('td',{class:'mark'},input));
  }
  const item={row,cells};all.push(item);
  tr.append(el('td',{},el('button',{type:'button',onclick:()=>save([item])},'Add')));body.append(tr);
 }
 return el('div',{class:'card',id:'missingFullMarks'},el('h2',{},'Full Marks Missing — All Classes ('+rows.length+')'),
  el('p',{class:'warn'},'यी विषयको पूर्णाङ्क राखिएको छैन, त्यसैले शिक्षकको Marks Entry मा विद्यार्थी देखिँदैनन्। Class 1–5 मा सिकाइ उपलब्धि संख्या लेख्नुहोस् (पूर्णाङ्क = संख्या × 4)। अरू कक्षामा देखाइएको पूर्णाङ्क राखिन्छ। त्यसपछि Add थिच्नुहोस्। नपढाइने विषय भए माथि कक्षा छानेर Delete गर्नुहोस्।'),
  el('div',{class:'tw'},el('table',{class:'v46 exam-table'},el('thead',{},el('tr',{},el('th',{},'Class'),el('th',{class:'name'},'Subject'),...terms.map(t=>el('th',{class:'mark'},label(t))),el('th',{},'Action'))),body)),
  rows.length>1?el('div',{class:'row table-actions'},el('button',{type:'button',class:'light',id:'addAllMissing',onclick:()=>save(all)},'Add All')):'');
}
