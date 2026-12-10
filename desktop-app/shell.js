'use strict';
const $=id=>document.getElementById(id);
const actions=['portal','iemis','read','load','fetch','review','fill','clear'];
let state={canFill:false,hasGrid:false,hasReview:false,busy:false};
const display=v=>v===null||v===undefined||v===''?'—':typeof v==='boolean'?(v?'TRUE':'FALSE'):String(v);
function draw(data){
 const r=data.review,g=data.snapshot,panel=$('reviewPanel');
 panel.hidden=data.view!=='review';
 $('status').textContent=data.message||'';
 $('scope').textContent=data.scope||'';
 $('reviewTitle').textContent=g?.mode==='attendance'?(r?'IEMIS / Saved SMSS attendance comparison':'Read IEMIS Attendance'):r?'IEMIS / Saved SMSS comparison':'Read IEMIS Data';
 const proof=g?.loadVerified?'Verified Load':'Read-only snapshot; Load required before Fill';
 $('summary').textContent=r?r.matchedStudents+' matched students · '+r.changes.length+' changes · '+proof:g?g.rows.length+' students · '+new Set(g.columns.map(c=>c.subject)).size+' subjects · '+proof+' · IEMIS existing values (— = blank). Read SMSS to compare.':'Read IEMIS first.';
 const container=$('grid');container.replaceChildren();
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
   if(j>=4&&r){const small=document.createElement('small');small.textContent='IEMIS: '+display(r.originalRows[i][j])+' | SMSS: '+display(r.sourceValues[i][j-4]);td.append(small);}
   if(changes.has(i+':'+j))td.className='changed';
  }
 }
 container.append(table);
}
function update(data){const select=$('subject'),previous=select.value;const subjects=data.subjects||[];if(JSON.stringify(state.subjects||[])!==JSON.stringify(subjects)){select.replaceChildren(new Option('All loaded subjects',''),...subjects.map(s=>new Option(s,s)));select.value=subjects.includes(previous)?previous:'';}select.disabled=data.busy||!data.hasGrid;if(!data.hasGrid){select.value='';$('overwrite').checked=false;}const attendance=data.mode==='attendance',term=$('attendanceTerm');$('subjectLabel').hidden=attendance;$('attendanceTermLabel').hidden=!attendance;if(!attendance)term.value='';else if(data.nativeExamTerm)term.value=data.nativeExamTerm;term.disabled=data.busy||!data.hasGrid||!!data.nativeExamTerm;state=data;for(const a of actions)$(a).disabled=data.busy||(a==='fetch'&&(!data.hasGrid||attendance&&!term.value))||(a==='review'&&!data.hasGrid)||(a==='fill'&&!data.canFill);$('overwrite').disabled=data.busy||!data.hasGrid;draw(data);}
for(const a of actions)$(a).onclick=async()=>{try{update(await window.smssDesktop.command(a,$('overwrite').checked,$('subject').value,$('attendanceTerm').value));}catch{$('status').textContent='कार्य पूरा भएन। पुनः जाँच गर्नुहोस्।';}};
$('attendanceTerm').onchange=$('subject').onchange=$('overwrite').onchange=async()=>{try{update(await window.smssDesktop.command('invalidate'));}catch{}};
window.smssDesktop.status(update);
window.smssDesktop.command('status').then(update);
