// Read-only DOM Load observation helper. No form writes, network, or credential
// reads. Must run in a trusted native-controlled document context. The caller
// must additionally verify the authorized IEMIS session and native navigation.
// No live UI invokes this prototype.
export function observeMarkLoad(doc, readContext, route, readMode=()=> 'marks'){
 if(!doc||typeof readContext!=='function'||typeof route!=='function')throw Error('Native observation unavailable');
 const w=doc.defaultView,origin='https://emis.cehrd.gov.np';
 let pending=null,confirmed=null,closed=false;
 const visible=e=>!!e?.getBoundingClientRect().height;
 const clear=()=>{pending=confirmed=null;};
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
   const h=t.tHead?.innerText||'';
   if(!visible(t)||!/Student Name/i.test(h))return false;
   const id=/Regd\. No\./i.test(h)||mode==='attendance'&&/\bID\b/.test(h)&&w.location.pathname==='/student-records/student-attendance';
   if(!id)return false;
   return mode==='marks'||mode==='attendance'&&/attendance/i.test(h)||mode==='class5'&&/Learning Achievement/i.test(h);
  });
  if(list.length>1)throw Error('Ambiguous form');
  return list[0]||null;
 };
 const snapshot=()=>{
  const t=table();
  return {table:t,bodies:t?[...t.tBodies]:[],rows:t?[...t.tBodies].flatMap(b=>[...b.rows]):[]};
 };
 const different=(a,b)=>a.table!==b.table||a.bodies.length!==b.bodies.length||a.bodies.some((x,i)=>x!==b.bodies[i])||a.rows.length!==b.rows.length||a.rows.some((x,i)=>x!==b.rows[i]);
 const same=(a,b)=>a&&b&&a.route===b.route&&a.scope===b.scope&&a.mode===b.mode;
 const current=()=>({route:route(),mode:readMode(),scope:context(),grid:snapshot()});
 const loadButton=()=>[...doc.querySelectorAll('button')].filter(b=>visible(b)&&b.textContent.trim()==='Load');
 const onClick=e=>{
  const b=e.target?.closest?.('button');
  if(!b||b.textContent.trim()!=='Load')return;
  clear();
  if(!e.isTrusted||!visible(b)||b.disabled)return;
  try{if(loadButton().length===1)pending=current();}catch{clear();}
 };
 // Any user edit, navigation, selection change, or new grid after confirmation
 // invalidates the observation. A synthetic click never establishes a Load.
 const onChange=()=>clear();
 const onMutations=()=>{
  try{
   const now=current();
   if(confirmed&&(!same(now,confirmed)||different(now.grid,confirmed.grid)))clear();
   if(pending&&!same(now,pending))clear();
  }catch{clear();}
 };
 const observer=new w.MutationObserver(onMutations);
 observer.observe(doc.documentElement,{childList:true,subtree:true,attributes:true,characterData:true});
 doc.addEventListener('click',onClick,true);
 doc.addEventListener('input',onChange,true);
 doc.addEventListener('change',onChange,true);
 w.addEventListener('pagehide',clear);
 w.addEventListener('hashchange',clear);
 w.addEventListener('popstate',clear);
 function confirm(){
  try{
   const now=current(),buttons=loadButton();
   if(!pending||!same(now,pending)||!different(now.grid,pending.grid)||!now.grid.rows.length||buttons.length!==1||buttons[0].disabled)throw Error('Fresh native Load not observed');
   pending=null;confirmed=now;
   return {loadConfirmed:true,route:now.route,context:JSON.parse(now.scope)};
  }catch(e){clear();throw e;}
 }
 function observation(){
  try{
   const now=current();
   if(!confirmed||!same(now,confirmed)||different(now.grid,confirmed.grid))throw Error('Fresh native Load not observed');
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
 return Object.freeze({confirm,observation,dispose});
}
