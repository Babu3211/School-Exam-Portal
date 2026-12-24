// While a wide table is moved sideways its name column narrows to two lines, so the figures get the room.
// Back at the start the column looks as usual. One listener serves every matching table under the root.
const lines=cell=>{const r=document.createRange();r.selectNodeContents(cell);let n=0,last=-1e9;
 for(const top of [...r.getClientRects()].filter(b=>b.width>1).map(b=>b.top+b.height/2).sort((a,b)=>a-b))if(top-last>8){n++;last=top}
 return n};
export function narrowNamesOnScroll(root,names){
 const style=document.createElement('style'),cells=names.split(',').map(s=>'.names-narrow '+s).join(',');
 style.textContent=cells+'{white-space:normal!important;overflow-wrap:break-word;line-height:1.3!important;box-sizing:border-box;padding-left:6px!important;padding-right:6px!important;width:var(--name-width)!important;min-width:var(--name-width)!important;max-width:var(--name-width)!important}.names-narrow table[data-cdc-matrix-table] col:first-child{width:var(--name-width)!important}';
 (root.head??root).append(style);
 const onScroll=e=>{
  const box=e.target;if(!box?.querySelector||!box.classList||!box.querySelector('table'))return;
  const narrow=box.classList.contains('names-narrow');
  if(narrow){if(box.scrollLeft<=0){box.classList.remove('names-narrow');box.style.removeProperty('--name-width')}return}
  if(box.scrollLeft<=8||box.scrollWidth-box.clientWidth<=120)return;
  const list=[...box.querySelectorAll(names)].filter(c=>c.tagName==='TD');if(!list.length)return;
  const before=list[0].getBoundingClientRect().width;
  // The narrowest width that keeps every name within two lines.
  box.classList.add('names-narrow');
  for(let w=80;w<=180;w+=10){box.style.setProperty('--name-width',w+'px');if(w>=before||list.every(c=>lines(c)<=2))break}
 };
 root.addEventListener('scroll',onScroll,true);
 return ()=>{root.removeEventListener('scroll',onScroll,true);style.remove()};
}
