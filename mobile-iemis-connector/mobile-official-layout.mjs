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
 const t=tables[0],p=t.parentElement;
 if(!p||p===doc.body||p===doc.documentElement)return null;
 const put=(e,k,v)=>{if(e.style.getPropertyValue(k)!==v||e.style.getPropertyPriority(k)!=='important')e.style.setProperty(k,v,'important');};
 for(let e=p;e&&e!==doc.body&&e!==doc.documentElement;e=e.parentElement){
  put(e,'min-width','0px');put(e,'max-width','100%');
 }
 put(p,'width','100%');put(p,'max-width','100%');put(p,'overflow-x','auto');put(p,'touch-action','pan-x pan-y');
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
 return {table:t,scroller:p};
}
export function buildOfficialMarksLayoutSource(){return '('+fitOfficialMarks.toString()+')';}
