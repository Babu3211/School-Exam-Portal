/** Word (.docx) of a CDC-model paper, built from the same block list as the print page.
 * Text, tables and fractions stay editable; only drawings are pictures. */
import {paperBlocks,answerBlocks,gridTable,paperHeader,cvOf,tokens} from './cdc-model-render.mjs';
import {drawFigure} from './cdc-model-figures.mjs';
import {storedZip} from './cdc-optional-math-render.mjs';
const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g,'').replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
const FONT='<w:rFonts w:ascii="Times New Roman" w:hAnsi="Times New Roman" w:cs="Nirmala UI" w:eastAsia="Nirmala UI"/>';
const run=(text,{b,i,u,va,size=22}={})=>`<w:r><w:rPr>${FONT}${b?'<w:b/><w:bCs/>':''}${i?'<w:i/><w:iCs/>':''}<w:sz w:val="${size}"/><w:szCs w:val="${size-2}"/>${u?'<w:u w:val="single"/>':''}${va?`<w:vertAlign w:val="${va}"/>`:''}${/[\u0900-\u097f]/.test(text)?'<w:cs/>':''}</w:rPr><w:t xml:space="preserve">${xml(text)}</w:t></w:r>`;
const flat=list=>list.map(x=>x.t==='text'?x.v:x.t==='frac'?'('+flat(x.n)+')/('+flat(x.d)+')':x.t==='sup'?flat(x.c).replace(/[0-9]/g,d=>'⁰¹²³⁴⁵⁶⁷⁸⁹'[d]):flat(x.c)).join('');
function runs(text,cv,o){
 return tokens(text).map(x=>x.t==='text'?run(cv(x.v),o):x.t==='frac'?`<m:oMath><m:f><m:num><m:r><m:t>${xml(flat(x.n))}</m:t></m:r></m:num><m:den><m:r><m:t>${xml(flat(x.d))}</m:t></m:r></m:den></m:f></m:oMath>`:x.t==='u'?run(cv(flat(x.c)),{...o,u:true}):x.t==='b'?run(cv(flat(x.c)),{...o,b:true}):run(cv(flat(x.c)),{...o,va:x.t==='sup'?'superscript':'subscript'})).join('');
}
const RIGHT=10100;
const para=(inner,{jc='',left=0,hang=0,keep=false,after=40,brk=false}={})=>`<w:p><w:pPr>${keep?'<w:keepNext/>':''}${brk?'<w:pageBreakBefore/>':''}<w:tabs><w:tab w:val="left" w:pos="${left}"/><w:tab w:val="right" w:pos="${RIGHT}"/></w:tabs><w:spacing w:after="${after}" w:line="276" w:lineRule="auto"/><w:ind w:left="${left}"${hang?` w:hanging="${hang}"`:''}/>${jc?`<w:jc w:val="${jc}"/>`:''}</w:pPr>${inner}</w:p>`;
const TAB='<w:r><w:tab/></w:r>';
const STYLE={q:[440,440],part:[900,460],task:[900,460],line:[900,0],cont:[900,0],clues:[440,0],passage:[440,0],verse:[1300,0],extract:[1300,0],instr:[0,0],instr2:[440,0],ans:[800,800],agroup:[0,0],by:[6500,0],ptitle:[0,0],or:[0,0],time:[0,0]};
/** figurePng(svgText) → {bytes,w,h}; the browser version draws on a canvas. */
export async function svgToPng(svg){
 const size=/width="([\d.]+)" height="([\d.]+)"/.exec(svg),w=Number(size[1]),h=Number(size[2]),img=new Image();
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);await img.decode();
 const c=document.createElement('canvas');c.width=w*3;c.height=h*3;const g=c.getContext('2d');g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);g.drawImage(img,0,0,c.width,c.height);
 const blob=await new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(Error('Figure export')), 'image/png'));
 return {bytes:new Uint8Array(await blob.arrayBuffer()),w,h};
}
export async function buildPaperDocx(spec,paper,o={},figurePng=svgToPng){
 const lang=o.lang||spec.lang,cv=cvOf(spec,lang),h=paperHeader(spec,{...o,lang}),media=[],rels=[];
 const line=(b,x={})=>{const cls=b.cls.split(' ')[0],s=STYLE[cls]||[0,0],bold=['task','instr','instr2','agroup','ptitle','or','time'].includes(cls),i=cls==='clues';
  const left=s[0]+(cls==='part'&&b.ind?400:0);
  const body=[b.ne!=null&&b.ne!==''?runs(b.ne,cv,{b:bold,i}):'',b.en!=null&&b.en!==''&&b.en!==b.ne?runs(b.en,v=>v,{b:bold,i}):''].filter(Boolean).join(run(' '));
  return para((b.num?run(b.num,{b:bold||cls==='q'})+TAB:'')+body+(b.marks?TAB+run(b.marks,{b:true}):''),{left,hang:b.num?s[1]:0,keep:['q','instr','instr2','task','ptitle'].includes(cls)&&!x.last,jc:cls==='ptitle'||cls==='or'?'center':cls==='time'?'right':''});};
 const table=b=>{
  const all=[...(b.head?[b.head]:[]),...b.rows],cols=Math.max(...all.map(r=>r.length)),len=Array.from({length:cols},(_,i)=>Math.max(5,...all.map(r=>flat(tokens(r[i]||'')).length))),sum=len.reduce((a,c)=>a+c),total=b.plain?9300:Math.min(9300,Math.max(3000,sum*150)),w=len.map(x=>Math.round(total*x/sum));
  const edge=b.plain?'none':'single';
  return (b.cap?para(runs(b.cap,cv,{b:true}),{jc:'center',keep:true}):'')+`<w:tbl><w:tblPr><w:tblW w:w="${total}" w:type="dxa"/><w:jc w:val="center"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(k=>`<w:${k} w:val="${edge}" w:sz="4" w:space="0" w:color="000000"/>`).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${w.map(x=>`<w:gridCol w:w="${x}"/>`).join('')}</w:tblGrid>${all.map((r,ri)=>`<w:tr><w:trPr><w:cantSplit/></w:trPr>${w.map((x,i)=>`<w:tc><w:tcPr><w:tcW w:w="${x}" w:type="dxa"/></w:tcPr>${para(runs(r[i]??'',cv,{b:b.head&&ri===0,size:20}),{after:0})}</w:tc>`).join('')}</w:tr>`).join('')}</w:tbl>`+para('',{after:20});};
 const figure=async f=>{
  const svg=drawFigure(f),{bytes,w,h:ht}=await figurePng(svg),id=media.length+1,cx=Math.round(w*9525),cy=Math.round(ht*9525);
  media.push([`word/media/figure${id}.png`,bytes]);rels.push(`<Relationship Id="rIdFigure${id}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/figure${id}.png"/>`);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Figure ${id}"/><a:graphic><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic><pic:nvPicPr><pic:cNvPr id="${id}" name="Figure ${id}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rIdFigure${id}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;};
 const body=async blocks=>{let out='';
  for(const [i,b] of blocks.entries()){
   const last=blocks[i+1]?.k==='gap';
   if(b.k==='gap'){continue;}
   if(b.k==='group'){out+=para(runs([b.ne,b.en].filter(Boolean).join('  '),cv,{b:true,size:24}),{jc:'center',keep:true,after:20});continue;}
   if(b.k==='table'){out+=table(b);continue;}
   if(b.k==='opts'){const two=b.list.length===4&&b.list.every(x=>x[1].length<34),at=x=>run(x[0]+' ')+runs(x[1],cv);
    if(two)for(const k of [0,2])out+=`<w:p><w:pPr><w:tabs><w:tab w:val="left" w:pos="5300"/></w:tabs><w:spacing w:after="20"/><w:ind w:left="700"/></w:pPr>${at(b.list[k])}${TAB}${at(b.list[k+1])}</w:p>`;
    else out+=b.list.map(x=>para(at(x),{left:1060,hang:360,after:20})).join('');continue;}
   if(b.k==='fig'){const cells=[];for(const f of b.f)cells.push(await figure(f));const w=Math.round(9300/cells.length),x=cells.length===1?para(cells[0],{jc:'center'}):`<w:tbl><w:tblPr><w:tblW w:w="9300" w:type="dxa"/><w:jc w:val="center"/><w:tblLayout w:type="fixed"/></w:tblPr><w:tblGrid>${cells.map(()=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid><w:tr><w:trPr><w:cantSplit/></w:trPr>${cells.map((c,i)=>`<w:tc><w:tcPr><w:tcW w:w="${w}" w:type="dxa"/><w:vAlign w:val="bottom"/></w:tcPr>${para(c,{jc:'center',after:0})}${b.f[i].cap?para(run('('+b.f[i].cap+')'),{jc:'center',after:0}):''}</w:tc>`).join('')}</w:tr></w:tbl>`+para('',{after:20});if(b.side&&blocks[i+1]?.k==='p'&&blocks[i+1].num){out+=line(blocks[i+1])+x;blocks[i+1]={k:'done'};}else out+=x;continue;}
   if(b.k==='done')continue;
   out+=line(b,{last});
  }
  return out;};
 const row=(a,b)=>para(run(a,{b:true})+TAB+run(b,{b:true}),{after:10});
 let doc=(h.school?para(run(h.school,{b:true,size:32}),{jc:'center',after:10}):'')+(h.exam?para(run(h.exam,{b:true,size:26}),{jc:'center',after:20}):'')+row(h.grade,h.marks)+row(h.subject+(h.set?'   '+h.set:''),h.time)+(h.all?para(run(h.all,{i:true})):'');
 doc+=await body(paperBlocks(spec,paper,{lang}))+para(run('–०–'),{jc:'center'});
 if(o.answers)doc+=para(run('उत्तर कुञ्जिका (शिक्षकका लागि)',{b:true,size:26}),{jc:'center',brk:true})+await body(answerBlocks(spec,paper));
 if(o.grid)doc+=para(run('विशिष्टीकरण तालिकासँग मिलान',{b:true,size:26}),{jc:'center',brk:true})+await body(gridTable(spec,paper))+para(run(spec.source,{size:18}));
 const head='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',R='http://schemas.openxmlformats.org/package/2006/relationships';
 return storedZip([
  ['[Content_Types].xml',head+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>'],
  ['_rels/.rels',head+`<Relationships xmlns="${R}"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`],
  ['word/document.xml',head+`<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing" xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><w:body>${doc}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="800" w:right="850" w:bottom="800" w:left="950" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`],
  ['word/_rels/document.xml.rels',head+`<Relationships xmlns="${R}">${rels.join('')}</Relationships>`],...media]);
}
