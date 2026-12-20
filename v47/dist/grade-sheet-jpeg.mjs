// Local, read-only Grade Sheet JPEG. No external libraries or network requests.
// Draw only the known, watermarked IEMIS sheet structure at print resolution.
export function gradeSheetPaper(term,paired){
 if(paired&&!['1st','2nd','3rd'].includes(term))throw Error('Terminal pair only');
 return paired?{width:297,height:210,margin:6}:term==='final'?{width:210,height:297,margin:10}:{width:148,height:210,margin:6};
}
export function gradeSheetJpegSupported(doc,paired=false){
 const cards=doc?.querySelectorAll?.('.sheet');
 return !!cards&&cards.length===(paired?2:1)&&Array.from(cards).every(card=>
  card.textContent.includes('NOT VALID FOR OFFICIAL USE')&&card.textContent.includes('GRADE SHEET — UNAPPROVED PREVIEW')&&
  !card.querySelector('img,svg,canvas,video,iframe,input,script')&&
  doc.defaultView.getComputedStyle(card,'::before').backgroundImage.includes('PREVIEW'));
}
export async function renderGradeSheetJpeg(doc,term,paired=false){
 if(!gradeSheetJpegSupported(doc,paired))throw Error('Watermarked Grade Sheet required');
 if(doc.fonts?.ready)await doc.fonts.ready;
 const win=doc.defaultView,paper=gradeSheetPaper(term,paired),cards=[...doc.querySelectorAll('.sheet')];
 const px=96/25.4,scale=300/96,margin=paper.margin*px;
 const canvas=doc.createElement('canvas');canvas.width=Math.round(paper.width*300/25.4);canvas.height=Math.round(paper.height*300/25.4);
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('JPEG export unavailable');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.scale(scale,scale);
 const region=paired?doc.querySelector('.terminal-pair'):cards[0],origin=region.getBoundingClientRect();
 const maxW=(paper.width-2*paper.margin)*px,maxH=(paper.height-2*paper.margin)*px;
 if(origin.width>maxW+1||origin.height>maxH+1||cards.some(c=>c.scrollWidth>c.clientWidth+2||c.scrollHeight>c.clientHeight+2))throw Error('Grade Sheet exceeds paper size; use single sheet or Print / PDF');
 const left=(paper.width*px-origin.width)/2,top=margin;
 const box=r=>({x:left+r.left-origin.left,y:top+r.top-origin.top,w:r.width,h:r.height});
 function borders(el,style,r){
  for(const [side,x,y,w,h] of [['Top',r.x,r.y,r.w,parseFloat(style.borderTopWidth)],['Bottom',r.x,r.y+r.h-parseFloat(style.borderBottomWidth),r.w,parseFloat(style.borderBottomWidth)],['Left',r.x,r.y,parseFloat(style.borderLeftWidth),r.h],['Right',r.x+r.w-parseFloat(style.borderRightWidth),r.y,parseFloat(style.borderRightWidth),r.h]]){
   if(w>0&&h>0&&style['border'+side+'Style']!=='none'){ctx.fillStyle=style['border'+side+'Color'];ctx.fillRect(x,y,w,h)}
  }
 }
 for(const card of cards){
  const bounds=box(card.getBoundingClientRect());ctx.save();ctx.beginPath();ctx.rect(bounds.x,bounds.y,bounds.w,bounds.h);ctx.clip();
  const elems=[card,...card.querySelectorAll('*')];
  for(const el of elems){const cs=win.getComputedStyle(el),r=box(el.getBoundingClientRect());if(cs.display==='none'||cs.visibility==='hidden')continue;if(cs.backgroundColor!=='rgba(0, 0, 0, 0)'&&cs.backgroundColor!=='transparent'){ctx.fillStyle=cs.backgroundColor;ctx.fillRect(r.x,r.y,r.w,r.h)}borders(el,cs,r)}
  // Same repeated visible safety watermark as the preview; never omit it in a JPG.
  ctx.save();ctx.globalAlpha=.16;ctx.fillStyle='#555';ctx.font='bold 24px Arial';ctx.textAlign='center';ctx.textBaseline='middle';
  for(let y=80;y<bounds.h+80;y+=160)for(let x=120;x<bounds.w+120;x+=240){ctx.save();ctx.translate(bounds.x+x,bounds.y+y);ctx.rotate(-25*Math.PI/180);ctx.fillText('PREVIEW ONLY',0,0);ctx.restore()}
  ctx.restore();
  const inset=1.2*px+parseFloat(win.getComputedStyle(card).borderTopWidth);ctx.strokeStyle='#1000cc';ctx.lineWidth=.55*px;ctx.strokeRect(bounds.x+inset,bounds.y+inset,bounds.w-2*inset,bounds.h-2*inset);
  const walker=doc.createTreeWalker(card,4),range=doc.createRange();
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   const cs=win.getComputedStyle(node.parentElement);if(cs.visibility==='hidden'||cs.display==='none'||!node.data.trim())continue;
   ctx.font=cs.fontStyle+' '+cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;ctx.fillStyle=cs.color;ctx.textAlign='left';ctx.textBaseline='alphabetic';
   const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(node.data)]:Array.from(node.data).reduce((arr,segment)=>{arr.push({segment,index:arr.length?arr.at(-1).index+arr.at(-1).segment.length:0});return arr},[]);
   let line=null;
   function flush(){if(!line)return;const t=line.text.replace(/\s+/g,' ').trimEnd();if(t.trim()){const m=ctx.measureText(t),a=m.fontBoundingBoxAscent??parseFloat(cs.fontSize)*.8,d=m.fontBoundingBoxDescent??parseFloat(cs.fontSize)*.2;ctx.fillText(t,line.x,line.y+(line.h-a-d)/2+a,Math.max(1,line.right-line.x+.7))}line=null}
   for(const s of segments){range.setStart(node,s.index);range.setEnd(node,s.index+s.segment.length);const rect=range.getBoundingClientRect();if(!rect.width||!rect.height)continue;const q=box(rect);if(line&&Math.abs(q.y-line.y)>2)flush();if(!line)line={x:q.x,y:q.y,h:q.h,right:q.x+q.w,text:''};line.right=Math.max(line.right,q.x+q.w);line.text+=s.segment}flush();
  }
  ctx.restore();
 }
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.type==='image/jpeg'?resolve(blob):reject(Error('JPEG export unavailable')),'image/jpeg',.98));
}
