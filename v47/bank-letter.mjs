// The bank letter in three forms from one description: on screen and in print (HTML), Word (.docx)
// and PDF. No external libraries or network requests.
import {officeZip} from './excel-workbook.mjs?v=letter-1';

const clean=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
const esc=v=>clean(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
export const LETTER_COLUMNS=Object.freeze(['क्र.सं.','शिक्षक कर्मचारीको नाम','खाता नं.','जम्मा रकम रु.','कैफियत']);
const WIDTHS=[.08,.34,.25,.19,.14],ALIGN=['center','left','left','right','left'];
const SUBJECT='विषय : तलब भत्ता जम्मा गरिदिने बारे',BLUE='1F1FC4',SPAN=3,DOTS='.....................';

// School name and address in Nepali and English, one per line, each once.
export function schoolLines(school){
 const seen=new Set();
 return [['nameEn',school?.nameEn],['name',school?.name],['addressEn',school?.addressEn],['address',school?.address]]
  .map(([k,v])=>[k,clean(v).trim()]).filter(([,v])=>v&&!seen.has(v)&&seen.add(v));
}
// The school's own letter paper: names, addresses, then the year it was established.
const paper=l=>{const y=clean(l.school.estd).trim();return [...schoolLines(l.school),...(y?[['estd','स्थापित: '+y.replace(/[0-9]/g,d=>'०१२३४५६७८९'[d])+' (Estd. '+toAscii(y)+' B.S.)']]:[])]};
const toAscii=t=>t.replace(/[०-९]/g,d=>'०१२३४५६७८९'.indexOf(d));
const code=l=>l.schoolCode?'School Code: '+clean(l.schoolCode):'',REF='प.सं. (Ref. No.): ',DISPATCH='च.नं. (Dpth. No.): ',DATE='मिति (Date): ';
const total=l=>'अक्षरेपी रु. '+clean(l.words);
// letter: {school,schoolCode,refNo,dispatchNo,date,bankName,bankPlace,fiscalYear,period,cheque,total,words,rows:[[sn,name,account,amount,note]]}
const greeting=l=>['श्री प्रबन्धक ज्यू,',l.bankName,l.bankPlace].map(clean);
const body=l=>[['प्रस्तुत विषयमा यस विद्यालयमा कार्यरत तपसिल बमोजिमका शिक्षक तथा कर्मचारीहरूको '],[l.period,1],[' महिनाको तलब भत्ता तपसिलमा उल्लेखित खातामा रकम जम्मा गरी सहयोग गरिदिनुहुन चेक नं. '],[l.cheque||'....................',1],[' सहित अनुरोध गर्दछु । सहयोगको लागि धन्यवाद ।']].map(([t,b])=>[clean(t),!!b]);
const signs=l=>[['तयार गर्ने',l.school.accountOfficer],['प्रधानाध्यापक',l.school.principal]].map(([a,b])=>[a,clean(b)]);

// logo: the picture's address (data: image from School Profile).
export function letterHtml(l,logo=''){
 const look={nameEn:'font-size:1.45em;font-weight:700',name:'font-size:1.4em;font-weight:700'};
 const heading='<div class="letter-paper" style="position:relative;min-height:84px;color:#'+BLUE+';border-bottom:2px solid #'+BLUE+';padding-bottom:8px;text-align:center;font-weight:600">'+(logo?'<img src="'+esc(logo)+'" alt="" style="position:absolute;left:0;top:0;height:76px;width:auto;max-width:84px;object-fit:contain">':'')+
  '<div style="padding:0 '+(logo?'88px':'0')+'">'+paper(l).map(([k,v])=>'<div style="'+(look[k]??'')+'">'+esc(v)+'</div>').join('')+'</div><div style="text-align:right;font-size:.85em">'+esc(code(l))+'</div></div>';
 const [dear,bank,place]=greeting(l),cell=(v,i)=>'<td style="text-align:'+ALIGN[i]+'"'+(i===SPAN?' class="n"':'')+'>'+esc(v)+'</td>';
 return heading+
  '<div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-end;margin:10px 0"><div>'+REF+esc(l.refNo)+'<br>'+DISPATCH+esc(l.dispatchNo)+'</div><div>'+DATE+esc(l.date)+'</div></div>'+
  '<p style="text-align:center"><b><u>'+SUBJECT+'</u></b></p>'+
  '<p>'+esc(dear)+'<br><b>'+esc(bank)+'</b><br>'+esc(place)+'</p>'+
  '<p style="text-align:justify">'+body(l).map(([t,b])=>b?'<b>'+esc(t)+'</b>':esc(t)).join('')+'</p>'+
  '<p style="text-align:center;margin:6px 0"><b><u>तपसिल</u></b></p><table><thead><tr>'+LETTER_COLUMNS.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+l.rows.map(r=>'<tr>'+r.map(cell).join('')+'</tr>').join('')+'<tr><th colspan="'+SPAN+'">जम्मा</th><td class="n" style="text-align:right"><b>'+esc(l.total)+'</b></td><td></td></tr></tbody></table><p><b>'+esc(total(l))+'</b></p>'+
  '<table style="border:0;margin-top:50px;width:100%"><tr>'+signs(l).map(([a,b])=>'<td style="border:0;text-align:center">'+DOTS+'<br>'+a+'<br>'+esc(b)+'</td>').join('')+'</tr></table>';
}

// The logo as a PNG, which every Word can show (School Profile may hold a WebP).
export async function pngLogo(src,doc=document){
 if(!src)return null;
 try{
  const img=doc.createElement('img');img.src=src;await img.decode();
  const s=Math.min(1,600/Math.max(img.naturalWidth,img.naturalHeight)),canvas=doc.createElement('canvas');
  canvas.width=Math.max(1,Math.round(img.naturalWidth*s));canvas.height=Math.max(1,Math.round(img.naturalHeight*s));
  canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height);
  const blob=await new Promise(done=>canvas.toBlob(done,'image/png'));
  return {bytes:new Uint8Array(await blob.arrayBuffer()),width:canvas.width,height:canvas.height,canvas};
 }catch{return null}
}
const fit=(logo,maxW,maxH)=>{const s=Math.min(maxW/logo.width,maxH/logo.height);return {w:logo.width*s,h:logo.height*s}};

// ---------------- Word ----------------
export function letterDocx(l,logo=null){
 const run=(t,{b=false,u=false,size=22,color=''}={})=>'<w:r><w:rPr><w:rFonts w:ascii="Nirmala UI" w:hAnsi="Nirmala UI" w:cs="Nirmala UI"/>'+(b?'<w:b/><w:bCs/>':'')+(color?'<w:color w:val="'+color+'"/>':'')+'<w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/>'+(u?'<w:u w:val="single"/>':'')+(/[\u0900-\u097F]/.test(t)?'<w:cs/>':'')+'<w:lang w:val="en-US" w:bidi="ne-NP"/></w:rPr><w:t xml:space="preserve">'+esc(t)+'</w:t></w:r>';
 const p=(inner,{jc='left',after=0,before=0,extra=''}={})=>'<w:p><w:pPr>'+extra+'<w:spacing w:before="'+before+'" w:after="'+after+'"/><w:jc w:val="'+jc+'"/></w:pPr>'+inner+'</w:p>';
 const W=9638,cols=WIDTHS.map(x=>Math.round(x*W)),none='<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(s=>'<w:'+s+' w:val="none" w:sz="0" w:space="0" w:color="auto"/>').join('')+'</w:tblBorders>';
 const cell=(w,inner,{span=1,shade=false}={})=>'<w:tc><w:tcPr><w:tcW w:w="'+w+'" w:type="dxa"/>'+(span>1?'<w:gridSpan w:val="'+span+'"/>':'')+(shade?'<w:shd w:val="clear" w:color="auto" w:fill="EEEEEE"/>':'')+'<w:vAlign w:val="center"/></w:tcPr>'+inner+'</w:tc>';
 const table=(widths,rows,borders)=>'<w:tbl><w:tblPr><w:tblW w:w="'+widths.reduce((a,b)=>a+b,0)+'" w:type="dxa"/>'+borders+'<w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>'+widths.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>'+rows.join('')+'</w:tbl>';
 const row=(inner,head=false)=>'<w:tr><w:trPr><w:cantSplit/>'+(head?'<w:tblHeader/>':'')+'</w:trPr>'+inner+'</w:tr>';
 const lines='<w:tblBorders>'+['top','left','bottom','right','insideH','insideV'].map(s=>'<w:'+s+' w:val="single" w:sz="4" w:space="0" w:color="333333"/>').join('')+'</w:tblBorders>';
 let picture='';
 if(logo){const {w,h}=fit(logo,86,72),cx=Math.round(w*9525),cy=Math.round(h*9525);
  picture='<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="1" name="Logo" descr="School logo"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>'}
 const side=1500,title=paper(l).map(([k,v])=>p(run(v,{b:true,color:BLUE,size:k==='name'||k==='nameEn'?30:20}),{jc:'center'})).join('')||p('');
 const [dear,bank,place]=greeting(l),half=W/2;
 const content=table([side,W-2*side,side],[row(cell(side,p(picture))+cell(W-2*side,title)+cell(side,p('')))],none)+
  p(run(code(l),{b:true,color:BLUE,size:18}),{jc:'right',after:100,extra:'<w:pBdr><w:bottom w:val="single" w:sz="12" w:space="4" w:color="'+BLUE+'"/></w:pBdr>'})+
  table([half,half],[row(cell(half,p(run(REF+clean(l.refNo)))+p(run(DISPATCH+clean(l.dispatchNo))))+cell(half,p('')+p(run(DATE+clean(l.date)),{jc:'right'})))],none)+
  p(run(SUBJECT,{b:true,u:true}),{jc:'center',before:160,after:160})+p(run(dear))+p(run(bank,{b:true}))+p(run(place),{after:160})+
  p(body(l).map(([t,b])=>run(t,{b})).join(''),{jc:'both',after:160})+p(run('तपसिल',{b:true,u:true}),{jc:'center',after:60,extra:'<w:keepNext/>'})+
  table(cols,[row(LETTER_COLUMNS.map((h,i)=>cell(cols[i],p(run(h,{b:true,size:20}),{jc:'center'}),{shade:true})).join(''),true),
   ...l.rows.map(r=>row(r.map((v,i)=>cell(cols[i],p(run(clean(v),{size:20}),{jc:ALIGN[i]}))).join(''))),
   row(cell(cols.slice(0,SPAN).reduce((a,b)=>a+b),p(run('जम्मा',{b:true,size:20}),{jc:'center'}),{span:SPAN})+cell(cols[SPAN],p(run(clean(l.total),{b:true,size:20}),{jc:'right'}))+cell(cols[SPAN+1],p('')))],lines)+
  p(run(total(l),{b:true}),{before:100})+p('',{before:600,extra:'<w:keepNext/>'})+table([half,half],[row(signs(l).map(([a,b])=>cell(half,[DOTS,a,b].map(t=>p(run(t),{jc:'center'})).join(''))).join(''))],none)+p('');
 const xml='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 return officeZip([
  ['[Content_Types].xml',xml+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
  ['_rels/.rels',xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="word/document.xml"/></Relationships>'],
  ['word/document.xml',xml+'<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="'+rel+'" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>'+content+'<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr></w:body></w:document>'],
  ['word/_rels/document.xml.rels',xml+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+(logo?'<Relationship Id="rId1" Type="'+rel+'/image" Target="media/logo.png"/>':'')+'</Relationships>'],
  ...(logo?[['word/media/logo.png',logo.bytes]]:[])
 ],'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

// ---------------- PDF ----------------
// The browser itself draws the Nepali letters on A4 pages, so joined letters stay right on every phone.
const A4={w:210,h:297},DPI=200,MARGIN=14,FONT='"Noto Sans Devanagari","Nirmala UI","Kohinoor Devanagari",system-ui,sans-serif';
export async function letterPages(l,logo=null,doc=document){
 if(doc.fonts?.ready)await doc.fonts.ready;
 // Slightly closer lines when that saves a page, such as one holding only the signatures.
 let pages=drawPages(l,logo,doc,1);if(pages.length>1){const closer=drawPages(l,logo,doc,.86);if(closer.length<pages.length)pages=closer}
 const out=[];
 for(const c of pages){const blob=await new Promise(done=>c.toBlob(done,'image/jpeg',.9));if(!blob)throw Error('image');out.push({blob,width:c.width,height:c.height});c.width=c.height=0}
 return out;
}
function drawPages(l,logo,doc,density){
 const scale=DPI/25.4,pages=[],left=MARGIN,right=A4.w-MARGIN,width=right-left,bottom=A4.h-MARGIN;
 let ctx,y;
 const page=()=>{const c=doc.createElement('canvas');c.width=Math.round(A4.w*scale);c.height=Math.round(A4.h*scale);ctx=c.getContext('2d');if(!ctx)throw Error('canvas');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,c.width,c.height);ctx.scale(scale,scale);ctx.fillStyle='#000';ctx.strokeStyle='#333';ctx.lineWidth=.2;ctx.textBaseline='middle';pages.push(c);y=MARGIN};
 const font=(size,bold)=>{ctx.font=(bold?'700 ':'400 ')+size+'px '+FONT};
 const letters=t=>globalThis.Intl?.Segmenter?[...new Intl.Segmenter('ne',{granularity:'grapheme'}).segment(t)].map(s=>s.segment):[...t];
 // Break at spaces; a single word wider than the line is broken between letters.
 const wrap=(runs,max,size)=>{
  const out=[[]];let used=0;
  const put=(t,b)=>{font(size,b);let w=ctx.measureText(t).width;const blank=!t.trim();
   if(used+w>max&&used>0){if(blank)return;out.push([]);used=0}
   if(blank&&!used)return;
   if(w>max){let part='';for(const g of letters(t)){if(part&&ctx.measureText(part+g).width>max){out.at(-1).push([part,b,ctx.measureText(part).width]);out.push([]);part=''}part+=g}t=part;w=ctx.measureText(t).width}
   out.at(-1).push([t,b,w]);used+=w};
  for(const [t,b] of runs)for(const word of t.split(/(\s+)/))if(word)put(word,b);
  return out;
 };
 const line=(parts,x,max,mid,size,align)=>{const w=parts.reduce((a,p)=>a+p[2],0);let at=align==='center'?x+(max-w)/2:align==='right'?x+max-w:x;for(const [t,b,pw] of parts){font(size,b);ctx.fillText(t,at,mid);at+=pw}return {x:align==='center'?x+(max-w)/2:x,w}};
 const text=(runs,{x=left,max=width,size=4,align='left',gap=1.5,underline=false,color='#000'}={})=>{ctx.fillStyle=color;for(const parts of wrap(runs,max,size)){const h=size*gap*(gap>1.45?density:1);if(y+h>bottom){page();ctx.fillStyle=color}const at=line(parts,x,max,y+h/2,size,align);if(underline)ctx.fillRect(at.x,y+h/2+size*.62,at.w,.25);y+=h}ctx.fillStyle='#000'};
 page();
 // Heading: the logo on the left, the school in the middle.
 const top=y;if(logo){const {w,h}=fit(logo,25,22);ctx.drawImage(logo.canvas,left,top,w,h)}
 const inset=logo?27:0;for(const [k,v] of paper(l))text([[v,true]],{x:left+inset,max:width-2*inset,align:'center',size:k==='name'||k==='nameEn'?5.8:3.7,gap:1.4,color:'#'+BLUE});
 if(code(l))text([[code(l),true]],{align:'right',size:3.3,color:'#'+BLUE});
 y=Math.max(y,top+(logo?23:0))+1;ctx.fillStyle='#'+BLUE;ctx.fillRect(left,y,width,.6);ctx.fillStyle='#000';y+=4;
 text([[REF+clean(l.refNo)]],{max:width*.6});const noteTop=y;text([[DATE+clean(l.date)]],{align:'right'});y=noteTop;text([[DISPATCH+clean(l.dispatchNo)]],{max:width*.6});y+=3;
 text([[SUBJECT,true]],{align:'center',underline:true});y+=3;
 const [dear,bank,place]=greeting(l);text([[dear]]);if(bank)text([[bank,true]]);if(place)text([[place]]);y+=3;text(body(l),{gap:1.65});y+=3;
 // The table; its heading is repeated on each page.
 const size=3.5,pad=1.3,cols=WIDTHS.map(w=>w*width);
 const row=(cells,{bold=false,shade=false,align=ALIGN,widths=cols}={},measure=false)=>{
  const wrapped=cells.map((t,i)=>wrap([[clean(t),bold]],widths[i]-2*pad,size)),lh=size*1.4*density,h=Math.max(...wrapped.map(w=>w.length))*lh+.8;
  if(measure)return h;
  let x=left;wrapped.forEach((parts,i)=>{if(shade){ctx.fillStyle='#eee';ctx.fillRect(x,y,widths[i],h);ctx.fillStyle='#000'}ctx.strokeRect(x,y,widths[i],h);let m=y+(h-parts.length*lh)/2+lh/2;for(const p of parts){line(p,x+pad,widths[i]-2*pad,m,size,align[i]);m+=lh}x+=widths[i]});y+=h;
 };
 const head=()=>row(LETTER_COLUMNS,{bold:true,shade:true,align:ALIGN.map(()=>'center')});
 const headHeight=row(LETTER_COLUMNS,{bold:true},true);
 if(y+7+headHeight+8>bottom)page();
 text([['तपसिल',true]],{align:'center',underline:true});y+=1;head();
 for(const r of l.rows){if(y+row(r,{},true)>bottom){page();head()}row(r)}
 const sum=[['जम्मा',l.total,''],{bold:true,align:['center','right','left'],widths:[cols.slice(0,SPAN).reduce((a,b)=>a+b),cols[SPAN],cols[SPAN+1]]}];
 if(y+row(...sum,true)>bottom){page();head()}row(...sum);
 y+=2;text([[total(l),true]]);if(y+30>bottom)page();
 y+=13;const signTop=y;signs(l).forEach(([a,b],i)=>{y=signTop;for(const t of [DOTS,a,b])if(t)text([[t]],{x:left+i*width/2,max:width/2,align:'center',gap:1.5})});
 return pages;
}
export async function pagesPdf(pages){
 const enc=new TextEncoder(),parts=[],offsets=[];let size=0;const add=v=>{const b=typeof v==='string'?enc.encode(v):v;parts.push(b);size+=b.length};
 const object=(n,...items)=>{offsets[n]=size;add(n+' 0 obj\n');items.forEach(add);add('\nendobj\n')};
 const W=(A4.w*72/25.4).toFixed(2),H=(A4.h*72/25.4).toFixed(2),draw='q '+W+' 0 0 '+H+' 0 0 cm /S Do Q',id=i=>3+i*3;
 add('%PDF-1.4\n');object(1,'<</Type/Catalog/Pages 2 0 R>>');object(2,'<</Type/Pages/Kids['+pages.map((_,i)=>id(i)+' 0 R').join(' ')+']/Count '+pages.length+'>>');
 for(const [i,p] of pages.entries()){const n=id(i),image=new Uint8Array(await p.blob.arrayBuffer());
  object(n,'<</Type/Page/Parent 2 0 R/MediaBox[0 0 '+W+' '+H+']/Resources<</XObject<</S '+(n+1)+' 0 R>>>>/Contents '+(n+2)+' 0 R>>');
  object(n+1,'<</Type/XObject/Subtype/Image/Width '+p.width+'/Height '+p.height+'/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length '+image.length+'>>stream\n',image,'\nendstream');
  object(n+2,'<</Length '+draw.length+'>>stream\n'+draw+'\nendstream')}
 const xref=size,count=offsets.length;add('xref\n0 '+count+'\n0000000000 65535 f \n'+offsets.slice(1).map(o=>String(o).padStart(10,'0')+' 00000 n \n').join('')+'trailer<</Size '+count+'/Root 1 0 R>>\nstartxref\n'+xref+'\n%%EOF\n');
 return new Blob(parts,{type:'application/pdf'});
}
