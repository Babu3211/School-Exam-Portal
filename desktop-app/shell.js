'use strict';
const $=id=>document.getElementById(id);
const actions=['portal','iemis','read','load','fetch','review','fill','clear','sample','blankSample','upload','dates'];
let state={canFill:false,hasGrid:false,hasReview:false,busy:false},pending='',editing=false,drafts=new Map();
const workspaceButtons=['portal','iemis','review'];
const display=v=>v===null||v===undefined||v===''?'—':typeof v==='boolean'?(v?'TRUE':'FALSE'):String(v);
const absentLabel=label=>String(label).toLowerCase().replace(/[^a-z]/g,'')==='isabsent';
function columnLabel(label){
 const key=String(label).toLowerCase().replace(/[^a-z]/g,'');
 if(key==='isabsent')return 'Is Absent';
 if(key.startsWith('nooflearning'))return 'No. of Learning Achievement';
 if(key.startsWith('obtainedlearning'))return 'Obtained Learning Achievement';
 return label;
}
function shown(value,label){
 if(absentLabel(label)){
  const s=display(value).toLowerCase();
  if(['true','yes','1'].includes(s))return '☑';
  if(['false','no','0'].includes(s))return '☐';
 }
 return display(value);
}
function draw(data){
 const r=data.review,g=data.snapshot,panel=$('reviewPanel'),sourceLabel=r?.sourceKind==='manual'?'Manual':r?.sourceKind==='excel'?'Excel':'SMSS';
 panel.hidden=data.view!=='review';
 $('status').textContent=data.message||'';
 $('scope').textContent=data.scope||'';
 $('academicYear').textContent=data.year||g?.context?.year||'Select in IEMIS';
 $('yearNotice').hidden=!data.hasGrid||data.canFetch!==false;
 $('yearNotice').textContent='Selected year: '+(data.year||g?.context?.year||'—')+' · Saved SMSS sync is unavailable for this year. Excel Download / Upload remains available.';
 $('reviewTitle').textContent=r?.sourceKind==='manual'?'IEMIS / Manual Marks review':r?.sourceKind==='excel'?'IEMIS / Edited Excel comparison':g?.mode==='attendance'?(r?'IEMIS / Saved SMSS attendance comparison':'Read IEMIS Attendance'):r?'IEMIS / Saved SMSS comparison':'Read IEMIS Data';
 const proof=g?.loadVerified?'Verified Load':'Read-only snapshot; Load required before Fill';
 $('summary').textContent=r?r.matchedStudents+' matched students · '+r.changes.length+' changes · '+proof:g?g.rows.length+' students · '+(g.mode==='attendance'?(data.months||[]).length+' months':new Set(g.columns.map(c=>c.subject)).size+' subjects')+' · '+proof+' · IEMIS existing values (— = blank). Read SMSS to compare.':'Read IEMIS first.';
 const container=$('grid');const scrollLeft=container.scrollLeft,scrollTop=container.scrollTop;container.replaceChildren();
 if(!g||panel.hidden)return;
 const source=r||g;
 const colors=new Map();for(const col of source.columns)if(!colors.has(col.subject))colors.set(col.subject,colors.size%6);
 const tone=col=>'tone-'+colors.get(col.subject);
 const table=document.createElement('table');table.className='mark-grid';
 const colgroup=document.createElement('colgroup');
 const addCol=kind=>{const col=document.createElement('col');col.className=kind;colgroup.append(col);};
 for(const kind of ['serial-col','student-col','registration-col','symbol-col'])addCol(kind);
 for(const col of source.columns)addCol(absentLabel(col.label)?'absent-col':/learning/i.test(col.label)?'learning-col':'mark-col');
 table.append(colgroup);
 const thead=table.createTHead(),groups=thead.insertRow(),head=thead.insertRow();
 groups.className='group-header';head.className='component-header';
 const addHead=(row,label,span,kind,scope)=>{const th=document.createElement('th');th.textContent=label;th.colSpan=span;th.className=kind;th.scope=scope;row.append(th);};
 addHead(groups,'Student details',4,'identity-group','colgroup');
 for(let i=0;i<source.columns.length;){
  const subject=source.columns[i].subject;let end=i+1;
  while(end<source.columns.length&&source.columns[end].subject===subject)end++;
  addHead(groups,subject,end-i,'subject-group '+tone(source.columns[i]),'colgroup');i=end;
 }
 for(const [i,name] of ['S.N','Student Name','Regd. No.','Symbol No.'].entries())addHead(head,name,1,i===0?'serial-cell':i===1?'student-cell':'identity-cell','col');
 for(const [i,col] of source.columns.entries())addHead(head,columnLabel(col.label),1,'component-cell '+tone(col)+(i===0||source.columns[i-1].subject!==col.subject?' subject-start':''),'col');
 const tbody=table.createTBody();
 const changes=new Set((r?.changes||[]).map(c=>c.row+':'+c.column));
 for(let i=0;i<source.rows.length;i++){
  const row=tbody.insertRow();
  for(let j=0;j<source.rows[i].length;j++){
   const td=row.insertCell(),label=j>=4?source.columns[j-4]?.label:'';
   td.className=j===0?'serial-cell':j===1?'student-cell':j<4?'identity-cell':'mark-cell';
   if(j>=4){const col=source.columns[j-4];td.classList.add(tone(col));if(j===4||source.columns[j-5].subject!==col.subject)td.classList.add('subject-start');}
   const key=i+':'+j,oldValue=source.rows[i][j],isAbsent=absentLabel(label);
   const editable=editing&&j>=4&&g.editable?.[i]?.[j]===true&&!/^full\s*marks$/i.test(String(label).trim())&&(!$('subject').value||source.columns[j-4].subject===$('subject').value);
   if(editable){
    const value=drafts.get(key)?.value??oldValue,input=document.createElement('input');
    input.className='mark-input';input.setAttribute('aria-label',source.rows[i][1]+' / '+source.columns[j-4].subject+' / '+columnLabel(label));input.disabled=!!pending||data.busy;
    const change=v=>{if(v===''||String(v)===String(oldValue))drafts.delete(key);else drafts.set(key,{row:i,column:j,value:v});td.classList.toggle('drafted',drafts.has(key));syncButtons(state);};
    if(isAbsent){input.type='checkbox';input.checked=shown(value,label)==='☑';input.indeterminate=shown(value,label)==='—';input.onchange=()=>{input.indeterminate=false;change(input.checked);};}
    else{input.type='text';input.inputMode='decimal';input.maxLength=20;input.value=display(value)==='—'?'':String(value);input.oninput=()=>change(input.value);}
    td.classList.toggle('drafted',drafts.has(key));td.append(input);continue;
   }
   const value=document.createElement('span');value.className='cell-value';value.textContent=shown(source.rows[i][j],label);
   if(absentLabel(label)){value.classList.add('absence-value');value.setAttribute('aria-label',display(source.rows[i][j])==='—'?'Blank':value.textContent==='☑'?'Absent':value.textContent==='☐'?'Not absent':display(source.rows[i][j]));}
   td.append(value);
   if(j>=4&&r){const detail=document.createElement('small');const old=document.createElement('span'),saved=document.createElement('span');old.textContent='IEMIS: '+shown(r.originalRows[i][j],label);saved.textContent=sourceLabel+': '+shown(r.sourceValues[i][j-4],label);detail.append(saved,old);td.append(detail);}
   if(changes.has(i+':'+j))td.classList.add('changed');
  }
 }
 container.append(table);container.scrollLeft=scrollLeft;container.scrollTop=scrollTop;
}
function syncButtons(data){
 const attendance=data.mode==='attendance',term=$('attendanceTerm'),locked=!!pending||data.busy;
 for(const a of actions){
  const button=$(a);
  button.disabled=locked||editing||(a==='fetch'&&(!data.hasGrid||data.canFetch===false||attendance&&!term.value))||(['review','sample','blankSample'].includes(a)&&!data.hasGrid)||(a==='upload'&&(!data.canUpload||attendance&&!term.value))||(a==='fill'&&(!data.canFill||data.view!=='review'))||(a==='dates'&&(!data.canEditDates||!term.value));
  button.classList.toggle('working',pending===a);
  button.setAttribute('aria-busy',String(pending===a));
 }
 for(const a of workspaceButtons){
  const active=data.view===a;
  $(a).classList.toggle('current',active);
  $(a).setAttribute('aria-pressed',String(active));
 }
 $('subject').disabled=locked||editing||!data.hasGrid;
 term.disabled=locked||!data.hasGrid||!!data.nativeExamTerm;
 $('overwrite').disabled=locked||!data.hasGrid;
 $('editMarks').hidden=editing||data.view!=='review'||!data.canManual||!!data.review;
 $('editMarks').disabled=locked;
 $('applyMarks').hidden=$('cancelMarks').hidden=!editing;
 $('applyMarks').disabled=locked||!drafts.size;
 $('cancelMarks').disabled=locked;
}
function update(data){
 if(editing&&(!data.canManual||data.view!=='review'||data.review||JSON.stringify(data.snapshot)!==JSON.stringify(state.snapshot))){editing=false;drafts.clear();}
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
 state=data;syncButtons(data);draw(data);
}
$('editMarks').onclick=()=>{if($('editMarks').disabled||$('editMarks').hidden)return;editing=true;drafts.clear();syncButtons(state);draw(state);};
$('cancelMarks').onclick=()=>{editing=false;drafts.clear();syncButtons(state);draw(state);};
$('applyMarks').onclick=async()=>{
 if(!editing||$('applyMarks').disabled||pending||state.busy)return;
 pending='manual';syncButtons(state);draw(state);
 try{const next=await window.smssDesktop.command('manual',$('overwrite').checked,$('subject').value,'',[...drafts.values()]);editing=false;drafts.clear();update(next);}
 catch(e){$('status').textContent=String(e?.message||'Manual review रोकियो।');}
 finally{pending='';syncButtons(state);draw(state);}
};
async function perform(action){
 if(pending||state.busy||editing)return;
 pending=action;syncButtons(state);
 try{
  const next=action==='invalidate'?await window.smssDesktop.command(action):await window.smssDesktop.command(action,$('overwrite').checked,$('subject').value,$('attendanceTerm').value);
  update(next);
 }catch{$('status').textContent='कार्य पूरा भएन। पुनः जाँच गर्नुहोस्।';}
 finally{pending='';syncButtons(state);}
}
for(const a of actions)$(a).onclick=()=>{if(!$(a).disabled)return perform(a);};
$('attendanceTerm').onchange=$('subject').onchange=()=>perform('invalidate');
$('overwrite').onchange=()=>{if(!editing)return perform('invalidate');};
$('left').onclick=()=>{$('grid').scrollBy({left:-460,behavior:'smooth'});};
$('right').onclick=()=>{$('grid').scrollBy({left:460,behavior:'smooth'});};
window.smssDesktop.status(update);
window.smssDesktop.command('status').then(update);
