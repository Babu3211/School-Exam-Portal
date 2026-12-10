'use strict';
const $=id=>document.getElementById(id);
const actions=['portal','iemis','read','load','fetch','review','fill','clear'];
let state={canFill:false,hasGrid:false,hasReview:false,busy:false};
function draw(data){
 const r=data.review, panel=$('reviewPanel');
 panel.hidden=data.view!=='review';
 $('status').textContent=data.message||'';
 $('scope').textContent=data.scope||'';
 $('summary').textContent=r?r.matchedStudents+' matched students · '+r.changes.length+' changes · '+(r.loadVerified?'Verified Load':'Read-only snapshot; Load required before Fill'):'Read IEMIS then Read SMSS.';
 const grid=$('grid');grid.replaceChildren();
 if(!r)return;
 const table=document.createElement('table'),head=table.createTHead().insertRow();
 for(const name of ['S.N','Student','Regd. No.','Symbol No.',...r.columns.map(c=>c.subject+' / '+c.label)]){const th=document.createElement('th');th.textContent=name;head.append(th);}
 const tbody=table.createTBody();
 const changes=new Set(r.changes.map(c=>c.row+':'+c.column));
 for(let i=0;i<r.rows.length;i++){
  const row=tbody.insertRow();
  for(let j=0;j<r.rows[i].length;j++){
   const td=row.insertCell();td.textContent=String(r.rows[i][j]??'');
   if(j>=4){const small=document.createElement('small');small.textContent='IEMIS: '+String(r.originalRows[i][j]??'')+' | SMSS: '+String(r.sourceValues[i][j-4]??'');td.append(small);}
   if(changes.has(i+':'+j))td.className='changed';
  }
 }
 grid.append(table);
}
function update(data){const select=$('subject'),previous=select.value;const subjects=data.subjects||[];if(JSON.stringify(state.subjects||[])!==JSON.stringify(subjects)){select.replaceChildren(new Option('All loaded subjects',''),...subjects.map(s=>new Option(s,s)));select.value=subjects.includes(previous)?previous:'';}select.disabled=data.busy||!data.hasGrid;state=data;for(const a of actions)$(a).disabled=data.busy||(a==='fetch'&&!data.hasGrid)||(a==='review'&&!data.hasReview)||(a==='fill'&&!data.canFill);$('overwrite').disabled=data.busy;draw(data);}
for(const a of actions)$(a).onclick=async()=>{try{update(await window.smssDesktop.command(a,$('overwrite').checked,$('subject').value));}catch{$('status').textContent='कार्य पूरा भएन। पुनः जाँच गर्नुहोस्।';}};
$('subject').onchange=$('overwrite').onchange=async()=>{try{update(await window.smssDesktop.command('invalidate'));}catch{}};
window.smssDesktop.status(update);
window.smssDesktop.command('status').then(update);
