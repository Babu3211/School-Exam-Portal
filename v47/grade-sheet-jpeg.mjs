// Local, read-only Grade Sheet JPEG. No external libraries or network requests.
// Draw only the known, watermarked IEMIS sheet structure at print resolution.
export function gradeSheetPaper(term,paired){
 if(paired&&!['1st','2nd','3rd'].includes(term))throw Error('Terminal pair only');
 return paired?{width:297,height:210,margin:6}:term==='final'?{width:210,height:297,margin:10}:{width:148,height:210,margin:6};
}
export function gradeSheetJpegSupported(doc,paired=false){
 const cards=doc?.querySelectorAll?.('.sheet');
 return !!cards&&cards.length===(paired?2:1)&&Array.from(cards).every(card=>
  // Either the marked draft with both notices, or the sheet of a published result with neither.
  (card.textContent.includes('NOT VALID FOR OFFICIAL USE')&&card.textContent.includes('GRADE SHEET — UNAPPROVED PREVIEW')||
   !/NOT VALID|UNAPPROVED/.test(card.textContent)&&/Published (?:online )?by the school\./.test(card.querySelector('footer')?.textContent||''))&&
  // Only the school logo (data: image) and the vector Progress Report Card ribbon are drawn as pictures.
  !card.querySelector('img:not(.school-logo),svg:not(.ribbon),canvas,video,iframe,input,script,foreignObject,image,use')&&
  Array.from(card.querySelectorAll('img.school-logo')).every(img=>/^data:image\/(?:png|jpeg|webp);base64,/.test(img.getAttribute('src')||''))&&
  // The IEMIS-style school-name watermark must be present (drawn again in the JPG).
  !!card.dataset.watermark&&!!card.querySelector(':scope > .wm'));
}
export async function renderGradeSheetJpeg(doc,term,paired=false){
 // The on-screen fit (phone zoom) must not change the A4 image.
 const fit=doc.getElementById?.('smssFitToScreen');fit?.remove();
 try{return await renderA4Jpeg(doc,term,paired)}finally{if(fit)doc.head.append(fit)}
}
// One-page PDF around the finished JPG, so a phone without a PDF printer can still save one.
export async function gradeSheetPdf(jpeg,term){
 const image=new Uint8Array(await jpeg.arrayBuffer()),paper=gradeSheetPaper(term,false),bitmap=await createImageBitmap(jpeg);
 const pt=v=>(v*72/25.4).toFixed(2),W=pt(paper.width),H=pt(paper.height),draw='q '+W+' 0 0 '+H+' 0 0 cm /S Do Q';
 const parts=[],offsets=[];let size=0;const text=new TextEncoder(),add=v=>{const b=typeof v==='string'?text.encode(v):v;parts.push(b);size+=b.length};
 const object=(n,...body)=>{offsets[n]=size;add(n+' 0 obj\n');body.forEach(add);add('\nendobj\n')};
 add('%PDF-1.4\n');
 object(1,'<</Type/Catalog/Pages 2 0 R>>');object(2,'<</Type/Pages/Kids[3 0 R]/Count 1>>');
 object(3,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+W+' '+H+']/Resources<</XObject<</S 4 0 R>>>>/Contents 5 0 R>>');
 object(4,'<</Type/XObject/Subtype/Image/Width '+bitmap.width+'/Height '+bitmap.height+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+image.length+'>>stream\n',image,'\nendstream');
 object(5,'<</Length '+draw.length+'>>stream\n'+draw+'\nendstream');bitmap.close?.();
 const xref=size;add('xref\n0 6\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer<</Size 6/Root 1 0 R>>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
async function renderA4Jpeg(doc,term,paired){
 if(!gradeSheetJpegSupported(doc,paired))throw Error('Watermarked Grade Sheet required');
 if(doc.fonts?.ready)await doc.fonts.ready;
 const win=doc.defaultView,paper=gradeSheetPaper(term,paired),cards=[...doc.querySelectorAll('.sheet')];
 const px=96/25.4,scale=300/96,margin=paper.margin*px;
 // Canvas and pictures belong to the calling page: the sheet's own frame is sandboxed without scripts.
 const canvas=(globalThis.document??doc).createElement('canvas');canvas.width=Math.round(paper.width*300/25.4);canvas.height=Math.round(paper.height*300/25.4);
 const ctx=canvas.getContext('2d');if(!ctx)throw Error('JPEG export unavailable');
 ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.scale(scale,scale);
 const region=paired?doc.querySelector('.terminal-pair'):cards[0],origin=region.getBoundingClientRect();
 const maxW=(paper.width-2*paper.margin)*px,maxH=(paper.height-2*paper.margin)*px;
 if(origin.width>maxW+1||origin.height>maxH+1||cards.some(c=>c.scrollWidth>c.clientWidth+2||c.scrollHeight>c.clientHeight+2))throw Error('Grade Sheet exceeds paper size; use single sheet or Print / PDF');
 const left=(paper.width*px-origin.width)/2,top=margin;
 const box=r=>({x:left+r.left-origin.left,y:top+r.top-origin.top,w:r.width,h:r.height});
 function borders(el,style,r){
  for(const [side,x,y,w,h] of [['Top',r.x,r.y,r.w,parseFloat(style.borderTopWidth)],['Bottom',r.x,r.y+r.h-parseFloat(style.borderBottomWidth),r.w,parseFloat(style.borderBottomWidth)],['Left',r.x,r.y,parseFloat(style.borderLeftWidth),r.h],['Right',r.x+r.w-parseFloat(style.borderRightWidth),r.y,parseFloat(style.borderRightWidth),r.h]]){
   const kind=style['border'+side+'Style'];if(!(w>0&&h>0)||kind==='none'||kind==='hidden')continue;
   // Neighbouring cells of a collapsed table share one line, centred on their common edge.
   const across=side==='Top'||side==='Bottom',shared=/^(?:TD|TH)$/.test(el.tagName)&&style.borderCollapse==='collapse',shift=shared?(side==='Top'||side==='Left'?-.5:.5)*(across?h:w):0;
   const X=across?x:x+shift,Y=across?y+shift:y;
   if(kind==='dashed'){ctx.save();ctx.strokeStyle=style['border'+side+'Color'];ctx.lineWidth=across?h:w;ctx.setLineDash([3,2]);ctx.beginPath();
    if(across){ctx.moveTo(X,Y+h/2);ctx.lineTo(X+w,Y+h/2)}else{ctx.moveTo(X+w/2,Y);ctx.lineTo(X+w/2,Y+h)}ctx.stroke();ctx.restore()}
   else{ctx.fillStyle=style['border'+side+'Color'];ctx.fillRect(X,Y,w,h)}
  }
 }
 for(const card of cards){
  const bounds=box(card.getBoundingClientRect());ctx.save();ctx.beginPath();ctx.rect(bounds.x,bounds.y,bounds.w,bounds.h);ctx.clip();
  const elems=[card,...card.querySelectorAll('*')];
  for(const el of elems){const cs=win.getComputedStyle(el),r=box(el.getBoundingClientRect());if(cs.display==='none'||cs.visibility==='hidden')continue;if(cs.backgroundColor!=='rgba(0, 0, 0, 0)'&&cs.backgroundColor!=='transparent'){ctx.fillStyle=cs.backgroundColor;ctx.fillRect(r.x,r.y,r.w,r.h)}borders(el,cs,r)}
  // Same IEMIS-style school-name background as the sheet (small light text, alternate rows shifted).
  {const mark=String(card.dataset.watermark||'').replace(/\s+/g,' ').trim().slice(0,160)||'SCHOOL';
  ctx.save();ctx.globalAlpha=.045;ctx.fillStyle='#000';const markSize=parseFloat(win.getComputedStyle(card.querySelector(':scope > .wm')).fontSize)||10.7;ctx.font=(markSize*px/3.78).toFixed(2)+'px Arial';ctx.textAlign='left';ctx.textBaseline='alphabetic';
  const tw=ctx.measureText(mark).width+6*px/3.78,row=markSize*1.22*px/3.78;
  for(let i=0,y=bounds.y+10*px/3.78;y<bounds.y+bounds.h+row;i++,y+=row)for(let x=bounds.x+(i%2?-tw/2:0);x<bounds.x+bounds.w;x+=tw)ctx.fillText(mark,x+4*px/3.78,y);
  ctx.restore();}
  for(const el of card.querySelectorAll('img.school-logo,svg.ribbon')){
   const cs=win.getComputedStyle(el);if(cs.display==='none'||cs.visibility==='hidden')continue;
   const r=box(el.getBoundingClientRect());if(!r.w||!r.h)continue;
   const src=el.tagName.toLowerCase()==='img'?el.getAttribute('src'):'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(new win.XMLSerializer().serializeToString(el));
   const pic=new Image();await new Promise((ok,bad)=>{pic.onload=ok;pic.onerror=()=>bad(Error('Grade Sheet picture unavailable'));pic.src=src});
   ctx.drawImage(pic,r.x,r.y,r.w,r.h);
  }
  const inset=1.2*px+parseFloat(win.getComputedStyle(card).borderTopWidth);ctx.strokeStyle='#1000cc';ctx.lineWidth=.55*px;ctx.strokeRect(bounds.x+inset,bounds.y+inset,bounds.w-2*inset,bounds.h-2*inset);
  const walker=doc.createTreeWalker(card,4),range=doc.createRange();
  for(let node=walker.nextNode();node;node=walker.nextNode()){
   if(node.parentElement.closest('svg,.wm'))continue;const cs=win.getComputedStyle(node.parentElement);if(cs.visibility==='hidden'||cs.display==='none'||!node.data.trim())continue;
   ctx.font=cs.fontStyle+' '+cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;ctx.fillStyle=cs.color;ctx.textAlign='left';ctx.textBaseline='alphabetic';
   const segments=typeof Intl.Segmenter==='function'?[...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(node.data)]:Array.from(node.data).reduce((arr,segment)=>{arr.push({segment,index:arr.length?arr.at(-1).index+arr.at(-1).segment.length:0});return arr},[]);
   let line=null;
   function flush(){if(!line)return;const shown=line.text.replace(/\s+/g,' ').trimEnd(),t=cs.textTransform==='uppercase'?shown.toUpperCase():shown;if(t.trim()){const m=ctx.measureText(t),a=m.fontBoundingBoxAscent??parseFloat(cs.fontSize)*.8,d=m.fontBoundingBoxDescent??parseFloat(cs.fontSize)*.2;ctx.fillText(t,line.x,line.y+(line.h-a-d)/2+a,Math.max(1,line.right-line.x+.7))}line=null}
   for(const s of segments){range.setStart(node,s.index);range.setEnd(node,s.index+s.segment.length);const rect=range.getBoundingClientRect();if(!rect.width||!rect.height)continue;const q=box(rect);if(line&&Math.abs(q.y-line.y)>2)flush();if(!line)line={x:q.x,y:q.y,h:q.h,right:q.x+q.w,text:''};line.right=Math.max(line.right,q.x+q.w);line.text+=s.segment}flush();
  }
  ctx.restore();
 }
 return new Promise((resolve,reject)=>canvas.toBlob(blob=>blob&&blob.type==='image/jpeg'?resolve(blob):reject(Error('JPEG export unavailable')),'image/jpeg',.98));
}
