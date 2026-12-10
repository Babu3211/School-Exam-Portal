'use strict';
const $=id=>document.getElementById(id);
const actions=['portal','iemis','read','load','fetch','review','fill','clear','sample','blankSample','upload','dates'];
let state={canFill:false,hasGrid:false,hasReview:false,busy:false};
const display=v=>v===null||v===undefined||v===''?'—':typeof v==='boolean'?(v?'TRUE':'FALSE'):String(v);
function draw(data){
 const r=data.review,g=data.snapshot,panel=$('reviewPanel'),sourceLabel=r?.sourceKind==='excel'?'Excel':'SMSS';
 panel.hidden=data.view!=='review';
 $('status').textContent=data.message||'';
 $('scope').textContent=data.scope||'';
 $('academicYear').textContent=data.year||g?.context?.year||'Select in IEMIS';
 $('yearNotice').hidden=!data.hasGrid||data.canFetch!==false;
 $('yearNotice').textContent='Selected year: '+(data.year||g?.context?.year||'—')+' · Saved SMSS sync is unavailable for this year. Excel Download / Upload remains available.';
 $('reviewTitle').textContent=r?.sourceKind==='excel'?'IEMIS / Edited Excel comparison':g?.mode==='attendance'?(r?'IEMIS / Saved SMSS attendance comparison':'Read IEMIS Attendance'):r?'IEMIS / Saved SMSS comparison':'Read IEMIS Data';
 const proof=g?.loadVerified?'Verified Load':'Read-only snapshot; Load required before Fill';
 $('summary').textContent=r?r.matchedStudents+' matched students · '+r.changes.length+' changes · '+proof:g?g.rows.length+' students · '+(g.mode==='attendance'?(data.months||[]).length+' months':new Set(g.columns.map(c=>c.subject)).size+' subjects')+' · '+proof+' · IEMIS existing values (— = blank). Read SMSS to compare.':'Read IEMIS first.';
 const container=$('grid');const scrollLeft=container.scrollLeft,scrollTop=container.scrollTop;container.replaceChildren();
 if(!g||panel.hidden)return;
 const source=r||g;
 const table=document.createElement('table'),head=table.createTHead().insertRow();
 for(const name of ['S.N','Student','Regd. No.','Symbol No.',...source.columns.map(c=>c.subject+' / '+c.label)]){const th=document.createElement('th');th.textContent=name;head.append(th);}
 const tbody=table.createTBody();
 const changes=new Set((r?.changes||[]).map(c=>c.row+':'+c.column));
 for(let i=0;i<source.rows.length;i++){
  const row=tbody.insertRow();
  for(let j=0;j<source.rows[i].length;j++){
   const td=row.insertCell();td.textContent=display(source.rows[i][j]);
   if(j>=4&&r){const small=document.createElement('small');small.textContent='IEMIS: '+display(r.originalRows[i][j])+' | '+sourceLabel+': '+display(r.sourceValues[i][j-4]);td.append(small);}
   if(changes.has(i+':'+j))td.className='changed';
  }
 }
 container.append(table);container.scrollLeft=scrollLeft;container.scrollTop=scrollTop;
}
function update(data){
 const select=$('subject'),previous=select.value,attendance=data.mode==='attendance',term=$('attendanceTerm');
 const options=attendance?(data.months||[]):(data.subjects||[]).map(s=>({value:s,label:s}));
 const oldOptions=state.mode==='attendance'?(state.months||[]):(state.subjects||[]).map(s=>({value:s,label:s}));
 if(data.mode!==state.mode||JSON.stringify(oldOptions)!==JSON.stringify(options)){
  select.replaceChildren(new Option(attendance?'All loaded months':'All loaded subjects',''),...options.map(s=>new Option(s.label,s.value)));
  select.value=data.mode===state.mode&&options.some(s=>s.value===previous)?previous:'';
 }
 $('scopeLabel').textContent=attendance?'Month':'Subject';
 $('subjectLabel').hidden=false;select.disabled=data.busy||!data.hasGrid;
 if(!data.hasGrid){select.value='';$('overwrite').checked=false;}
 $('dates').hidden=!attendance;$('attendanceTermLabel').hidden=!attendance;if(!attendance)term.value='';else if(data.nativeExamTerm)term.value=data.nativeExamTerm;
 term.disabled=data.busy||!data.hasGrid||!!data.nativeExamTerm;
 state=data;for(const a of actions)$(a).disabled=data.busy||(a==='fetch'&&(!data.hasGrid||data.canFetch===false||attendance&&!term.value))||(['review','sample','blankSample'].includes(a)&&!data.hasGrid)||(a==='upload'&&(!data.canUpload||attendance&&!term.value))||(a==='fill'&&!data.canFill)||(a==='dates'&&(!data.canEditDates||!term.value));
 $('overwrite').disabled=data.busy||!data.hasGrid;draw(data);
}
for(const a of actions)$(a).onclick=async()=>{try{update(await window.smssDesktop.command(a,$('overwrite').checked,$('subject').value,$('attendanceTerm').value));}catch{$('status').textContent='कार्य पूरा भएन। पुनः जाँच गर्नुहोस्।';}};
$('attendanceTerm').onchange=$('subject').onchange=$('overwrite').onchange=async()=>{try{update(await window.smssDesktop.command('invalidate'));}catch{}};
$('left').onclick=()=>{$('grid').scrollBy({left:-460,behavior:'smooth'});};
$('right').onclick=()=>{$('grid').scrollBy({left:460,behavior:'smooth'});};
window.smssDesktop.status(update);
window.smssDesktop.command('status').then(update);
