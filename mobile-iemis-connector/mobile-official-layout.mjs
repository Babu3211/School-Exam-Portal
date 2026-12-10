// Local presentation only. Does not create controls, change values, click Load/Save,
// modify official navigation or persist any school data.
export function fitOfficialMarks(doc){
 const w=doc.defaultView;
 if(!w||w.location.origin!=='https://emis.cehrd.gov.np'||w.top!==w)return null;
 const visible=e=>e.getBoundingClientRect().height>0;
 if([...doc.querySelectorAll('input[type=password]')].some(visible))return null;
 const tables=[...doc.querySelectorAll('table')].filter(t=>{
  const headings=[...t.querySelectorAll('thead th,thead td')].map(h=>h.textContent.trim()).join(' ');
  return visible(t)&&/Student\s*Name/i.test(headings)&&/Regd\.?\s*No\.?/i.test(headings)&&t.tHead?.rows.length>=2;
 });
 if(tables.length!==1)return null;
 const t=tables[0];let p=t.parentElement;
 if(!p||p===doc.body||p===doc.documentElement)return null;
 const put=(e,k,v)=>{if(e.style.getPropertyValue(k)!==v||e.style.getPropertyPriority(k)!=='important')e.style.setProperty(k,v,'important');};
 const ancestors=[];
 for(let e=p;e&&e!==doc.body&&e!==doc.documentElement&&ancestors.length<12;e=e.parentElement)ancestors.push(e);
 // Prefer the existing scroll wrapper that actually clips the table. An
 // immediate parent can be a wide inner wrapper with zero scroll range.
 const existing=ancestors.find(e=>e.clientWidth>0&&e.scrollWidth>e.clientWidth+2&&/auto|scroll|hidden|clip/.test(w.getComputedStyle(e).overflowX));
 if(existing)p=existing;
 for(const e of ancestors){
  if(e===p)break;
  put(e,'overflow-x','visible');put(e,'max-width','none');put(e,'min-width','0px');
 }
 put(p,'min-width','0px');
 if(/inline|contents/.test(w.getComputedStyle(p).display))put(p,'display','block');
 put(p,'width','100%');put(p,'max-width',Math.max(1,doc.documentElement.clientWidth||w.innerWidth||320)+'px');put(p,'overflow-x','auto');put(p,'touch-action','pan-x pan-y');
 put(t,'width','max-content');put(t,'table-layout','auto');
 const row=t.tBodies[0]?.rows[0];
 const count=Math.max(1,row?.cells.length||t.rows[0]?.cells.length||1);
 put(t,'min-width',Math.max(doc.documentElement.clientWidth||320,count*82)+'px');
 for(const tr of t.tBodies[0]?.rows||[]){
  // IEMIS Mark Entry: selection, S.N., Name, Registration, Symbol, then marks.
  for(const [i,c] of [...tr.cells].entries()){
   if(c.colSpan!==1)continue;
   put(c,'white-space',i===2?'normal':'nowrap');
   if(i===2){put(c,'min-width','136px');put(c,'max-width','180px');}
   if(i>=5){
    put(c,'min-width','76px');
    for(const input of c.querySelectorAll('input:not([type=checkbox]):not([type=hidden]):not([type=password])')){
     put(input,'min-width','64px');put(input,'font-size','16px');put(input,'min-height','32px');
    }
   }
  }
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
