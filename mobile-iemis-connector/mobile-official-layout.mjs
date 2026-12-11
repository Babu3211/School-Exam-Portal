// Local presentation only. Does not create controls, change values, click Load/Save,
// modify official navigation or persist any school data.
export function fitOfficialMarks(doc){
 const w=doc.defaultView;
 if(!w||w.location.origin!=='https://emis.cehrd.gov.np'||w.top!==w)return null;
 const visible=e=>e.getBoundingClientRect().height>0;
 if([...doc.querySelectorAll('input[type=password]')].some(visible))return null;
 const tables=[...doc.querySelectorAll('table')].filter(t=>{
  const heads=t.tHead?[...t.tHead.rows]:[...t.rows].slice(0,2);
  const headings=heads.flatMap(r=>[...r.cells]).map(h=>(h.innerText||h.textContent||'').trim()).join(' ');
  const attendance=w.location.pathname.replace(/\/$/,'')==='/student-records/student-attendance';
  return visible(t)&&/Student\s*Name/i.test(headings)&&(attendance?/\bID\b|Regd\.?\s*No\.?|Registration\s*(?:No\.?|Number)/i.test(headings)&&/attendance|present|हाजिरी|उपस्थित/i.test(headings):/(?:Regd\.?\s*No\.?|Registration\s*(?:No\.?|Number)|Reg\.\s*No\.?)/i.test(headings));
 });
 if(tables.length!==1)return null;
 const t=tables[0],attendance=w.location.pathname.replace(/\/$/,'')==='/student-records/student-attendance',nameIndex=attendance?1:2;let p=t.parentElement;
 if(t.__smssOwnScroller)return {table:t,scroller:t,candidates:[t]};
 if(!p||p===doc.body||p===doc.documentElement)return null;
 const put=(e,k,v)=>{if(e.style.getPropertyValue(k)!==v||e.style.getPropertyPriority(k)!=='important')e.style.setProperty(k,v,'important');};
 const ancestors=[];
 for(let e=p;e&&e!==doc.body&&e!==doc.documentElement&&ancestors.length<12;e=e.parentElement)ancestors.push(e);
 // Prefer the existing scroll wrapper that actually clips the table. An
 // immediate parent can be a wide inner wrapper with zero scroll range.
 const existing=ancestors.find(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2&&/auto|scroll|hidden|clip/.test(w.getComputedStyle(e).overflowX));
 if(existing)p=existing;
 const viewport=doc.documentElement.clientWidth||w.innerWidth||320;
 // Clamp the scroll box to its actually visible width, not the table width.
 const bounds=ancestors.map(e=>e.getBoundingClientRect()).filter(r=>Number.isFinite(r.width)&&r.width>0).map(r=>Math.min(r.width,Number.isFinite(r.left)?viewport-Math.max(0,r.left):viewport)).filter(n=>n>40);
 const width=Math.max(120,Math.floor(Math.min(viewport,...bounds)));
 for(const e of ancestors){
  if(e===p)break;
  put(e,'overflow-x','visible');put(e,'max-width','none');put(e,'min-width','0px');
 }
 put(p,'min-width','0px');
 if(/inline|contents/.test(w.getComputedStyle(p).display))put(p,'display','block');
 put(p,'width',width+'px');put(p,'max-width',width+'px');put(p,'box-sizing','border-box');put(p,'overflow-x','auto');put(p,'overflow-y','auto');put(p,'touch-action','pan-x pan-y');put(p,'overscroll-behavior-x','contain');
 put(t,'width','max-content');put(t,'table-layout','auto');
 const row=t.tBodies[0]?.rows[0];
 const count=Math.max(1,row?.cells.length||t.rows[0]?.cells.length||1);
 const headerWidth=Math.max(0,...[...t.rows].slice(0,2).map(r=>[...r.cells].reduce((sum,c)=>sum+(c.colSpan||1),0)));
 const tableWidth=Math.max(width,count*88,headerWidth*88);
 put(t,'width',tableWidth+'px');put(t,'min-width',tableWidth+'px');put(t,'max-width','none');
 for(const tr of t.tBodies[0]?.rows||[]){
  // IEMIS Mark Entry: selection, S.N., Name, Registration, Symbol, then marks.
  for(const [i,c] of [...tr.cells].entries()){
   if(c.colSpan!==1)continue;
   put(c,'white-space',i===nameIndex?'normal':'nowrap');
   if(i===nameIndex){put(c,'min-width','136px');put(c,'max-width','180px');}
   if(i>=(attendance?3:5)){
    put(c,'min-width','76px');
    for(const input of c.querySelectorAll('input:not([type=checkbox]):not([type=hidden]):not([type=password])')){
     put(input,'min-width','64px');put(input,'font-size','16px');put(input,'min-height','32px');
    }
   }
  }
 }
 // Expose native horizontal scrolling even when the site's touch handlers
 // consume the gesture. Never intercept input/checkbox taps.
 if(!p.__smssTouchScroll){
  let gesture=null;
  const interactive=e=>!!e?.closest?.('input,select,textarea,button,a,label,[contenteditable]');
  p.addEventListener('touchstart',e=>{if(e.touches.length!==1||interactive(e.target)){gesture=null;return;}const q=e.touches[0];gesture={x:q.clientX,y:q.clientY,left:p.scrollLeft,axis:null};},{passive:true});
  p.addEventListener('touchmove',e=>{if(!gesture||e.touches.length!==1)return;const q=e.touches[0],dx=q.clientX-gesture.x,dy=q.clientY-gesture.y;if(!gesture.axis&&Math.max(Math.abs(dx),Math.abs(dy))>8)gesture.axis=Math.abs(dx)>Math.abs(dy)*1.2?'x':'y';if(gesture.axis==='x'&&p.scrollWidth>p.clientWidth+2){if(e.cancelable)e.preventDefault();p.scrollLeft=gesture.left-dx;}},{passive:false});
  for(const event of ['touchend','touchcancel'])p.addEventListener(event,()=>{gesture=null;},{passive:true});
  Object.defineProperty(p,'__smssTouchScroll',{value:true,configurable:true});
 }
 return {table:t,scroller:p,candidates:[p,...ancestors.filter(e=>e!==p)]};
}
export function buildOfficialMarksLayoutSource(){return '('+fitOfficialMarks.toString()+')';}

export function scrollOfficialMarks(doc,direction){
 const r=(fitOfficialMarks)(doc);if(!r||!direction)return false;
 for(const e of r.candidates){if(e.clientWidth<=0||e.scrollWidth<=e.clientWidth+2)continue;const before=e.scrollLeft;e.scrollLeft=Math.max(0,Math.min(e.scrollWidth-e.clientWidth,before+Math.sign(direction)*Math.max(120,e.clientWidth*.72)));if(Math.abs(e.scrollLeft-before)>1)return true;}
 return false;
}
export function buildOfficialMarksScrollSource(){return '(function(doc,direction){const fitOfficialMarks='+fitOfficialMarks.toString()+';return ('+scrollOfficialMarks.toString()+')(doc,direction);})';}

 // Independent scroll box: the table itself becomes a block containing its
 // original row groups (CSS anonymous table layout). No reparenting, cloning,
 // synthetic Load, or input changes. Opt in when the site's wrapper clips.
export function ownOfficialTableScroll(doc){
 const r=fitOfficialMarks(doc);if(!r)return null;
 const t=r.table,w=doc.defaultView,nameIndex=w.location.pathname.replace(/\/$/,'')==='/student-records/student-attendance'?1:2,viewport=doc.documentElement.clientWidth||w.innerWidth||320;
 if(!t.__smssOwnScroller)Object.defineProperty(t,'__smssOwnScroller',{value:true,configurable:true});
 const rect=t.parentElement.getBoundingClientRect();
 const width=Math.max(100,Math.floor(Math.min(viewport,rect.width||viewport,viewport-Math.max(0,rect.left||0))));
 const put=(e,k,v)=>{if(e.style.getPropertyValue(k)!==v||e.style.getPropertyPriority(k)!=='important')e.style.setProperty(k,v,'important');};
 for(const [k,v] of Object.entries({display:'block',width:width+'px','min-width':'0px','max-width':width+'px','box-sizing':'border-box','overflow-x':'scroll','overflow-y':'hidden','touch-action':'pan-x pan-y','overscroll-behavior-x':'contain','scrollbar-width':'auto'}))put(t,k,v);
 // The anonymous inner table must be wider than the viewport. Keep all original
 // row/colspans and control identities. Remove site sticky offsets in this mode.
 for(const tr of t.rows)for(const [i,c] of [...tr.cells].entries()){
  if(c.colSpan===1){put(c,'min-width',i===nameIndex?'136px':i===nameIndex+1?'144px':'76px');put(c,'white-space',i===nameIndex?'normal':'nowrap');}
  if(/sticky|fixed/.test(w.getComputedStyle(c).position)){put(c,'position','static');put(c,'left','auto');put(c,'right','auto');}
 }
 if(!t.__smssOwnTouch){
  let gesture=null;
  t.addEventListener('touchstart',e=>{if(e.touches.length!==1||e.target?.closest?.('input,select,textarea,button,a,label,[contenteditable]')){gesture=null;return;}const q=e.touches[0];gesture={x:q.clientX,y:q.clientY,left:t.scrollLeft,axis:null};},{passive:true});
  t.addEventListener('touchmove',e=>{if(!gesture||e.touches.length!==1)return;const q=e.touches[0],dx=q.clientX-gesture.x,dy=q.clientY-gesture.y;if(!gesture.axis&&Math.max(Math.abs(dx),Math.abs(dy))>8)gesture.axis=Math.abs(dx)>Math.abs(dy)*1.2?'x':'y';if(gesture.axis==='x'&&t.scrollWidth>t.clientWidth+2){if(e.cancelable)e.preventDefault();t.scrollLeft=gesture.left-dx;}},{passive:false});
  for(const ev of ['touchend','touchcancel'])t.addEventListener(ev,()=>{gesture=null;},{passive:true});
  Object.defineProperty(t,'__smssOwnTouch',{value:true,configurable:true});
 }
 return {table:t,scroller:t,candidates:[t]};
}
export function buildOwnOfficialScrollSource(){return '(function(doc){const fitOfficialMarks='+fitOfficialMarks.toString()+';return ('+ownOfficialTableScroll.toString()+')(doc);})';}

 // Auto-enable exactly the layout that worked on the owner's 10117 device.
 // Idempotent and observer-driven: new tables, subjects, and orientation.
export function installAutoOfficialScroll(doc){
  const w=doc.defaultView;if(!w||w.top!==w||w.location.origin!=='https://emis.cehrd.gov.np')return false;
  const old=w.__smssAutoOfficialScroll;if(old){old.update();return true;}
  let scheduled=false;
  const fit=()=>ownOfficialTableScroll(doc);
  const update=()=>{if(scheduled)return;scheduled=true;w.requestAnimationFrame(()=>{scheduled=false;fit();});};
  const observer=new w.MutationObserver(update);
  observer.observe(doc.documentElement,{childList:true,subtree:true});
  doc.addEventListener('change',e=>{if(e.target?.matches?.('input[type=checkbox],select')){update();w.setTimeout(update,250);w.setTimeout(update,800);}},true);
  w.addEventListener('resize',update,{passive:true});
  Object.defineProperty(w,'__smssAutoOfficialScroll',{value:{update,observer},configurable:true});
  fit();return true;
 }
export function buildAutoOfficialScrollSource(){return '(function(doc){const fitOfficialMarks='+fitOfficialMarks.toString()+';const ownOfficialTableScroll='+ownOfficialTableScroll.toString()+';return ('+installAutoOfficialScroll.toString()+')(doc);})';}
