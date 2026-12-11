// Read-only DOM Load observation helper. No form writes, network, or credential
// reads. Must run in a trusted native-controlled document context. The caller
// must additionally verify the authorized IEMIS session and native navigation.
// No live UI invokes this prototype.
export function observeMarkLoad(doc, readContext, route, readMode=()=> 'marks', options={}){
 if(!doc||typeof readContext!=='function'||typeof route!=='function')throw Error('Native observation unavailable');
 const w=doc.defaultView,origin='https://emis.cehrd.gov.np';
 let pending=null,confirmed=null,closed=false;
 const flexible=options.formFirst===true;
 let loaded=null,subjectChange=null,nativeLoad=null,nativeSubject=null,attested=null,scopeDirty=false;
 const fail=code=>{throw Error(code);};
 const visible=e=>!!e?.getBoundingClientRect().height;
 const clear=()=>{pending=confirmed=loaded=subjectChange=attested=null;};
 const context=()=>{
  if(closed||w.location.origin!==origin||w.top!==w||[...doc.querySelectorAll('input[type=password]')].some(visible))throw Error('Official authenticated form required');
  const mode=readMode();
  if(!['marks','attendance','class5'].includes(mode))throw Error('Unsupported form mode');
  const c=readContext();
  if(!c||!/^\d{5,20}$/.test(c.schoolCode)||c.year!=='2083'||!['className','term','section'].every(k=>typeof c[k]==='string'&&c[k]&&!/UNVERIFIED/i.test(c[k])))throw Error('Invalid form scope');
  if(mode==='class5'&&(!/^5$/.test(c.className)||!/^Class 5 Final(?:\s*\/|$)/i.test(c.term)))throw Error('Class 5 Final scope required');
  if(mode==='attendance'&&!/^Attendance(?:\s*\/|$)/i.test(c.term))throw Error('Attendance scope required');
  return JSON.stringify(c);
 };
 const table=()=>{
  const mode=readMode();
  const list=[...doc.querySelectorAll('table')].filter(t=>{
   const h=t.tHead?.innerText||t.tHead?.textContent||'';
   if(!visible(t)||!/Student Name/i.test(h))return false;
   const id=/Regd\.?\s*No\.?/i.test(h)||mode==='attendance'&&/\bID\b/.test(h)&&w.location.pathname==='/student-records/student-attendance';
   if(!id)return false;
   return mode==='marks'||mode==='attendance'&&/attendance/i.test(h)||mode==='class5'&&/Learning Achievement/i.test(h);
  });
  if(list.length>1)throw Error('Ambiguous form');
  return list[0]||null;
 };
 const snapshot=()=>{
  const t=table();
  const rows=t?[...t.tBodies].flatMap(b=>[...b.rows]):[];
  const signature=flexible&&t?JSON.stringify([t.tHead?.textContent,rows.map(r=>[r.textContent,[...r.querySelectorAll('input')].map(i=>[i.type,i.type==='checkbox'?i.checked:i.value,i.disabled,i.readOnly])])]):'';
  return {table:t,bodies:t?[...t.tBodies]:[],rows,signature,controls:flexible&&t?[...t.querySelectorAll('input')]:[]};
 };
 const different=(a,b)=>a.table!==b.table||a.bodies.length!==b.bodies.length||a.bodies.some((x,i)=>x!==b.bodies[i])||a.rows.length!==b.rows.length||a.rows.some((x,i)=>x!==b.rows[i]);
 const changed=(a,b)=>different(a,b)||flexible&&(a.signature!==b.signature||a.controls.length!==b.controls.length||a.controls.some((x,i)=>x!==b.controls[i]));
 const same=(a,b)=>a&&b&&a.route===b.route&&a.scope===b.scope&&a.mode===b.mode;
 const current=()=>({route:route(),mode:readMode(),scope:context(),grid:snapshot()});
 const loadButton=()=>[...doc.querySelectorAll('button')].filter(b=>visible(b)&&b.textContent.trim()==='Load');
 // A real click plus a completed official disabled/enabled Load lifecycle
 // can establish proof even when the framework reuses identical DOM rows.
 const pendingFresh=()=>!!pending&&Date.now()-pending.started<=45000;
 const loadFinished=now=>pendingFresh()&&same(now,pending)&&(changed(now.grid,pending.grid)||flexible&&pending.busySeen===true&&loadButton().length===1&&!loadButton()[0].disabled);
 const rememberSubject=el=>{
  const now=current(),base=loaded||pending;
  if(base&&same(now,base)&&(loaded||loadFinished(now))){
   loaded=now;pending=null;confirmed=null;attested=null;subjectChange={...now,control:el};return true;
  }
  return false;
 };
 const onClick=e=>{
  if(flexible&&e.isTrusted&&isSubject(e.target)){
   try{
    if(rememberSubject(e.target))return;
   }catch{}
   clear();return;
  }
  const b=e.target?.closest?.('button');
  if(!b||b.textContent.trim()!=='Load')return;
  // Only the synchronous, explicitly native-initiated official button click
  // is permitted here. Arbitrary synthetic clicks still invalidate proof.
  if(flexible&&nativeLoad===b&&!e.isTrusted)return;
  clear();
  if(!e.isTrusted||!visible(b)||b.disabled)return;
  scopeDirty=false;
  try{if(loadButton().length===1)pending={...current(),button:b,busySeen:false,started:Date.now()};}catch{clear();}
 };
 // Any user edit, navigation, selection change, or new grid after confirmation
 // invalidates the observation. A synthetic click never establishes a Load.
 const isSubject=el=>{
  const t=table(),label=el?.labels?.[0]?.textContent||el?.closest?.('label')?.textContent||el?.parentElement?.textContent||'';
  return el?.matches?.('input[type=checkbox]')&&t&&!t.contains(el)&&!!(el.compareDocumentPosition(t)&w.Node.DOCUMENT_POSITION_FOLLOWING)&&label.trim()&&!/religious|school|section|year|term|class/i.test(label);
 };
 const onChange=e=>{
  // Chromium generates trusted input/change events from checkbox activation.
  // Allow only the exact synchronously activated subject after genuine Load.
  if(flexible&&nativeSubject===e.target&&pending&&!confirmed){try{if(same(current(),pending))return;}catch{}clear();return;}
  if(flexible&&e.isTrusted&&subjectChange?.control===e.target)return;
  if(flexible&&e.isTrusted&&isSubject(e.target)){try{if(rememberSubject(e.target))return;}catch{}clear();return;}
  // Scope selection must invalidate proof even when a framework dispatches
  // input/change synthetically (including accessibility and automated UI).
  if(flexible&&e.target?.matches?.('select')){
   const base=attested||confirmed||loaded||pending;
   try{if(base&&same(current(),base)&&!e.isTrusted)return;}catch{}
   scopeDirty=true;clear();return;
  }
  if(flexible&&!e.isTrusted&&!confirmed){try{if(same(current(),loaded||pending))return;}catch{}}
  clear();
 };
 // A mobile framework can temporarily unmount the selectors while an
 // observed official Load is in progress. Do not erase a real click just
 // because the scope is temporarily unreadable. Never carry proof across
 // navigation, a login screen, a valid different scope, or a timeout.
 const transientLoad=()=>{
  if(!flexible||!pendingFresh()||confirmed||!pending.busySeen||route()!==pending.route||w.location.origin!==origin||w.top!==w||[...doc.querySelectorAll('input[type=password]')].some(visible))return false;
  try{return readMode()===pending.mode&&(!table()||loadButton().some(b=>b.disabled));}catch{return false;}
 };
 const onMutations=records=>{
  if(pending&&!pendingFresh()){clear();return;}
  if(pending&&records.some(m=>m.type==='attributes'&&m.target===pending.button&&m.attributeName==='disabled'&&(m.oldValue!==null||pending.button.disabled)))pending.busySeen=true;
  try{
   const now=current();
   if(confirmed&&(!same(now,confirmed)||changed(now.grid,confirmed.grid)))clear();
   if(pending&&!same(now,pending)||loaded&&!same(now,loaded)){scopeDirty=true;clear();return;}
   if(flexible&&pending&&pending.busySeen&&loadFinished(now)&&now.grid.table&&now.grid.rows.length&&loadButton().length===1&&!loadButton()[0].disabled){loaded=now;pending=null;}
   if(attested&&!same(now,attested)){scopeDirty=true;clear();return;}
   if(attested&&changed(now.grid,attested.grid))clear();
  }catch{if(!transientLoad())clear();}
 };
 const observer=new w.MutationObserver(onMutations);
 observer.observe(doc.documentElement,{childList:true,subtree:true,attributes:true,attributeOldValue:true,characterData:true});
 doc.addEventListener('click',onClick,true);
 doc.addEventListener('input',onChange,true);
 doc.addEventListener('change',onChange,true);
 w.addEventListener('pagehide',clear);
 w.addEventListener('hashchange',clear);
 w.addEventListener('popstate',clear);
 // Invoked only by the trusted Android host after explicit Load & Read
 // consent. Never invokes Save, never navigates, never fabricates Load proof.
 function beginNativeLoad(school){
  if(!flexible||closed)fail('NATIVE_LOAD_UNAVAILABLE');
  const buttons=loadButton();
  if(buttons.length!==1||buttons[0].disabled)fail('LOAD_IN_PROGRESS');
  const before=current();
  if(before.mode!=='marks'||JSON.parse(before.scope).schoolCode!==school)fail('FORM_SCOPE');
  clear();scopeDirty=false;pending={...before,button:buttons[0],busySeen:false,started:Date.now()};nativeLoad=buttons[0];
  try{nativeLoad.click();}catch(e){clear();throw e;}finally{nativeLoad=null;}
  return true;
 }
 // A late-attached reader may inspect a visible table, but this is NOT
 // evidence of a fresh Load and must never authorize a writer or a handoff.
 // Reload resets the official subject checkboxes on the physical IEMIS page.
 // Restore only the exact previously reviewed official subjects, after real
 // Load evidence and unchanged scope. No marks or Save controls are touched.
 function restoreNativeSubjects(school,names){
  if(!flexible||!pending||!Array.isArray(names)||!names.length||new Set(names).size!==names.length||names.some(n=>typeof n!=='string'||!n.trim()))fail('SUBJECT_RESTORE_SCOPE');
  const now=current(),buttons=loadButton();
  if(now.mode!=='marks'||!same(now,pending)||JSON.parse(now.scope).schoolCode!==school)fail('SUBJECT_RESTORE_SCOPE');
  if(buttons.length!==1||buttons[0].disabled||!now.grid.table||!now.grid.rows.length||!changed(now.grid,pending.grid))return false;
  const label=el=>(el.labels?.[0]?.textContent||el.closest?.('label')?.textContent||el.parentElement?.textContent||'').trim().replace(/\s+/g,' ');
  const key=n=>n.trim().replace(/\s+/g,' ');
  const expected=new Set(names.map(key));
  if(expected.size!==names.length)fail('SUBJECT_RESTORE_SCOPE');
  const controls=[...doc.querySelectorAll('input[type=checkbox]')].filter(el=>isSubject(el)&&visible(el)&&!!(buttons[0].compareDocumentPosition(el)&w.Node.DOCUMENT_POSITION_FOLLOWING));
  const entries=controls.map(el=>({el,name:label(el)})).filter(x=>!/^all$/i.test(x.name));
  if(entries.some(x=>!x.name)||new Set(entries.map(x=>x.name)).size!==entries.length)return false;
  if([...expected].some(n=>!entries.some(x=>x.name===n)))return false;
  // A server-selected extra subject is not permission to change that subject.
  if(entries.some(x=>x.el.checked&&!expected.has(x.name)))fail('SUBJECT_RESTORE_EXTRA');
  const next=entries.find(x=>expected.has(x.name)&&!x.el.checked);
  if(next){if(next.el.disabled)return false;nativeSubject=next.el;try{next.el.click();}finally{nativeSubject=null;}return false;}
  return true;
 }
 function visibleSnapshot(school){
  if(!flexible)fail('SNAPSHOT_UNAVAILABLE');
  const now=current(),buttons=loadButton(),c=JSON.parse(now.scope);
  if(!['marks','attendance'].includes(now.mode)||c.schoolCode!==school||!now.grid.rows.length||buttons.length!==1||buttons[0].disabled)fail('SNAPSHOT_SCOPE');
  return {snapshotOnly:true,route:now.route,context:c};
 }
 // Do not confirm an identity-only or half-rendered Marks table before
 // the native reader has checked its complete subject headings.
 function marksPreflight(school){return readMode()==='marks'?visibleSnapshot(school):null;}
 function confirm(){
  try{
   const now=current(),buttons=loadButton();
   if(!now.grid.table||!now.grid.rows.length)fail('GRID_NOT_READY');
   if(buttons.length!==1||buttons[0].disabled)fail('LOAD_IN_PROGRESS');
   if(flexible&&confirmed&&same(now,confirmed)&&!changed(now.grid,confirmed.grid))return {loadConfirmed:true,route:now.route,context:JSON.parse(now.scope)};
   if(flexible&&attested&&same(now,attested)&&!changed(now.grid,attested.grid))return {currentFormConfirmed:true,route:now.route,context:JSON.parse(now.scope)};
   if(pending&&!pendingFresh())clear();
   if(!pending&&!loaded)fail('LOAD_NOT_OBSERVED');
   const base=loaded||pending;
   if(!same(now,base))fail('SCOPE_CHANGED');
   if(subjectChange&&!changed(now.grid,subjectChange.grid))fail('SUBJECT_GRID_NOT_READY');
   if(!loaded&&!loadFinished(now))fail('LOAD_GRID_UNCHANGED');
   pending=null;subjectChange=null;loaded=now;confirmed=now;
   return {loadConfirmed:true,route:now.route,context:JSON.parse(now.scope)};
  }catch(e){if(!flexible||!['GRID_NOT_READY','LOAD_IN_PROGRESS','SUBJECT_GRID_NOT_READY','LOAD_GRID_UNCHANGED'].includes(e.message))clear();throw e;}
 }
 // Explicit native operator attestation, distinct from observed Load. A
 // snapshot never becomes loadConfirmed. Compare the exact document/grid
 // twice, with no observed scope changes or pending Load, before attesting.
 async function verifyCurrentForm(school,isCurrent=()=>true){
  if(pending&&!pendingFresh())clear();
  if(!flexible||closed||scopeDirty||pending||!isCurrent())fail('CURRENT_FORM_SCOPE');
  const first=visibleSnapshot(school),a=current();
  if(doc.readyState==='loading')fail('GRID_NOT_READY');
  await new Promise(r=>w.setTimeout(r,350));
  const second=visibleSnapshot(school),b=current();
  if(closed||scopeDirty||pending||!isCurrent()||!same(a,b)||changed(a.grid,b.grid)||JSON.stringify(first)!==JSON.stringify(second))fail('CURRENT_FORM_CHANGED');
  confirmed=null;attested=b;return {currentFormConfirmed:true,route:b.route,context:JSON.parse(b.scope)};
 }
 function observation(){
  try{
   const now=current();
   if(attested&&same(now,attested)&&!changed(now.grid,attested.grid)&&!scopeDirty)return {currentFormConfirmed:true,route:now.route,context:JSON.parse(now.scope)};
   if(!confirmed||!same(now,confirmed)||changed(now.grid,confirmed.grid))throw Error('Fresh native Load not observed');
   return {loadConfirmed:true,route:now.route,context:JSON.parse(now.scope)};
  }catch(e){clear();throw e;}
 }
 function dispose(){
  if(closed)return;
  closed=true;clear();observer.disconnect();
  doc.removeEventListener('click',onClick,true);
  doc.removeEventListener('input',onChange,true);
  doc.removeEventListener('change',onChange,true);
  w.removeEventListener('pagehide',clear);
  w.removeEventListener('hashchange',clear);
  w.removeEventListener('popstate',clear);
 }
 return Object.freeze({confirm,observation,dispose,beginNativeLoad,visibleSnapshot,restoreNativeSubjects,marksPreflight,verifyCurrentForm});
}
