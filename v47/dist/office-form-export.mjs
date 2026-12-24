// Printed forms as real Word (.docx) and Excel (.xlsx) files, merged cells included.
// Ported from V46 cdcOfficeExport. Each `.form-page` element holds one <table>;
// headings and paragraphs before and after it are kept in their order.
//   page: data-orientation="portrait|landscape", data-sheet="Excel tab name", data-fit (Excel: one page)
//   cell: data-n="number" (a number in Excel), data-plain (no border), data-align, data-title
import {officeZip} from './excel-workbook.mjs';
const WORD_TYPE='application/vnd.openxmlformats-officedocument.wordprocessingml.document';
const xml=s=>String(s??'').replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
const pkg='http://schemas.openxmlformats.org/package/2006/relationships';
const types='http://schemas.openxmlformats.org/package/2006/content-types';
const word='http://schemas.openxmlformats.org/wordprocessingml/2006/main';
const sheet='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
// Four rating criteria sit in one cell as separate lines; keep them apart in the file.
const nodeLines=n=>{const parts=[...n.querySelectorAll('.line,p')];return (parts.length?parts.map(p=>p.textContent):[n.textContent]).map(s=>s.replace(/\s+/g,' ').trim()).filter(Boolean)};

export function formGrid(table){
 const occupied=[],rows=[];let width=0;const all=[...table.rows];
 for(const [r,tr] of all.entries()){
  occupied[r]??=[];const cells=[];let c=0;
  for(const td of tr.cells){
   while(occupied[r][c])c++;
   const h=Math.min(Math.max(td.rowSpan,1),all.length-r),w=Math.max(td.colSpan,1);
   const header=td.tagName==='TH',d=td.dataset;
   const item={r,c,h,w,lines:nodeLines(td),header,plain:'plain' in d,title:'title' in d,align:d.align||(header?'center':'left'),number:d.n===undefined||d.n===''?null:Number(d.n)};
   cells.push(item);
   for(let i=r;i<r+h;i++){occupied[i]??=[];for(let j=c;j<c+w;j++){if(occupied[i][j])throw Error('Overlapping form cells');occupied[i][j]=item}}
   c+=w;
  }
  width=Math.max(width,occupied[r].length);
  rows.push({cells,header:tr.parentElement.tagName==='THEAD'});
 }
 return {occupied,rows,width};
}
function model(page,i){
 const table=page.querySelector('table');
 if(!table||page.querySelector('input,select,button,textarea'))throw Error('Saved form required');
 const kids=[...page.children],at=kids.indexOf(table);
 if(at<0)throw Error('Form table must be a direct child');
 const grid=formGrid(table),source=[...table.querySelectorAll('colgroup col')].map(c=>parseFloat(c.style.width));
 return {grid,fit:'fit' in page.dataset,orientation:page.dataset.orientation==='portrait'?'portrait':'landscape',
  sheetName:(page.dataset.sheet||String(i+1)).replace(/[\\/*?:[\]]/g,' ').trim().slice(0,28)||String(i+1),
  before:kids.slice(0,at).filter(n=>n.tagName!=='STYLE'),after:kids.slice(at+1).filter(n=>n.tagName!=='STYLE'),
  weights:source.length===grid.width&&source.every(v=>v>0)?source:Array(grid.width).fill(1)};
}
const widths=(m,total)=>{const sum=m.weights.reduce((a,b)=>a+b,0),a=m.weights.map(v=>Math.floor(v/sum*total));a[a.length-1]+=total-a.reduce((x,y)=>x+y,0);return a};
const contentTypes=list=>declaration+'<Types xmlns="'+types+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'+list.map(([path,type])=>'<Override PartName="/'+path+'" ContentType="'+type+'"/>').join('')+'</Types>';
const relationships=list=>declaration+'<Relationships xmlns="'+pkg+'">'+list.map(([id,type,target])=>'<Relationship Id="'+id+'" Type="'+rel+'/'+type+'" Target="'+target+'"/>').join('')+'</Relationships>';
const isHeading=n=>/^H[1-6]$/.test(n.tagName);

function docx(models){
 const para=(text,{bold=false,align='left',size=18}={})=>'<w:p><w:pPr><w:spacing w:after="0"/>'+(align==='left'?'':'<w:jc w:val="'+align+'"/>')+'</w:pPr><w:r><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Noto Sans Devanagari"/>'+(bold?'<w:b/><w:bCs/>':'')+'<w:sz w:val="'+size+'"/><w:szCs w:val="'+size+'"/></w:rPr><w:t xml:space="preserve">'+xml(text)+'</w:t></w:r></w:p>';
 const block=n=>nodeLines(n).map(t=>para(t,isHeading(n)?{bold:true,align:'center',size:24}:{})).join('');
 const border=['top','left','bottom','right','insideH','insideV'].map(s=>'<w:'+s+' w:val="single" w:sz="4" w:color="222222"/>').join('');
 const none='<w:tcBorders>'+['top','left','bottom','right'].map(s=>'<w:'+s+' w:val="nil"/>').join('')+'</w:tcBorders>';
 const section=o=>'<w:sectPr><w:type w:val="nextPage"/><w:pgSz w:w="'+(o==='portrait'?11906:16838)+'" w:h="'+(o==='portrait'?16838:11906)+'" w:orient="'+o+'"/><w:pgMar w:top="567" w:right="567" w:bottom="567" w:left="567" w:header="0" w:footer="0" w:gutter="0"/></w:sectPr>';
 const body=models.map((m,i)=>{
  const total=m.orientation==='portrait'?10772:15704,ws=widths(m,total),g=m.grid;
  let out=i?(models[i-1].orientation===m.orientation?'<w:p><w:r><w:br w:type="page"/></w:r></w:p>':'<w:p><w:pPr>'+section(models[i-1].orientation)+'</w:pPr></w:p>'):'';
  out+=m.before.map(block).join('');
  out+='<w:tbl><w:tblPr><w:tblW w:w="'+total+'" w:type="dxa"/><w:tblBorders>'+border+'</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="40" w:type="dxa"/><w:left w:w="60" w:type="dxa"/><w:bottom w:w="40" w:type="dxa"/><w:right w:w="60" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>'+ws.map(w=>'<w:gridCol w:w="'+w+'"/>').join('')+'</w:tblGrid>';
  for(let r=0;r<g.rows.length;r++){
   out+='<w:tr><w:trPr><w:cantSplit/>'+(g.rows[r].header?'<w:tblHeader/>':'')+'</w:trPr>';
   for(let c=0;c<g.width;){
    const x=g.occupied[r][c],span=x?.w||1,size=ws.slice(c,c+span).reduce((a,b)=>a+b,0);
    const style={bold:!!x&&(x.header||x.title),align:x?.align??'left',size:x?.title?28:18};
    out+='<w:tc><w:tcPr><w:tcW w:w="'+size+'" w:type="dxa"/>'+(span>1?'<w:gridSpan w:val="'+span+'"/>':'')+(x?.h>1?(x.r===r?'<w:vMerge w:val="restart"/>':'<w:vMerge/>'):'')+(x?.plain?none:'')+'<w:vAlign w:val="center"/></w:tcPr>'+(x&&x.r===r&&x.lines.length?x.lines.map(t=>para(t,style)).join(''):para(''))+'</w:tc>';
    c+=span;
   }
   out+='</w:tr>';
  }
  return out+'</w:tbl>'+(m.after.map(block).join('')||para(''));
 }).join('');
 return officeZip([
  ['[Content_Types].xml',contentTypes([['word/document.xml','application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml']])],
  ['_rels/.rels',relationships([['rId1','officeDocument','word/document.xml']])],
  ['word/document.xml',declaration+'<w:document xmlns:w="'+word+'"><w:body>'+body+section(models.at(-1).orientation)+'</w:body></w:document>']
 ],WORD_TYPE);
}

function xlsx(models){
 const col=n=>{let s='';for(n++;n;n=Math.floor((n-1)/26))s=String.fromCharCode(65+(n-1)%26)+s;return s};
 const formats=[],styleOf=(font,border,align,number)=>{const key=[font,border,align,number?1:0].join();let i=formats.indexOf(key);if(i<0)i=formats.push(key)-1;return i};
 styleOf(0,0,'left',false);
 const names=[],files=[],overrides=[],links=[];
 for(const [i,m] of models.entries()){
  let name=m.sheetName;for(let k=2;names.some(n=>n.toLowerCase()===name.toLowerCase());k++)name=m.sheetName.slice(0,24)+' ('+k+')';names.push(name);
  const g=m.grid,ws=widths(m,m.orientation==='portrait'?100:150),merges=[],rows=[];let row=0;
  const cell=(r,c,value,style)=>'<c r="'+col(c)+r+'" s="'+style+'" t="inlineStr"><is><t xml:space="preserve">'+xml(value)+'</t></is></c>';
  const paragraph=n=>{for(const value of nodeLines(n)){row++;const h=isHeading(n);rows.push('<row r="'+row+'" ht="'+Math.min(180,Math.max(h?24:18,16*Math.ceil(value.length/(m.orientation==='portrait'?85:125))))+'" customHeight="1">'+cell(row,0,value,styleOf(h?1:0,0,h?'center':'left',false))+'</row>');if(g.width>1)merges.push('A'+row+':'+col(g.width-1)+row)}};
  m.before.forEach(paragraph);const head=row;
  for(let r=0;r<g.rows.length;r++){
   row++;let line='',height=18;
   for(let c=0;c<g.width;c++){
    const x=g.occupied[r][c];if(!x){line+='<c r="'+col(c)+row+'" s="'+styleOf(0,1,'left',false)+'"/>';continue}
    const top=x.r===r&&x.c===c,style=styleOf(x.title?2:x.header?1:0,x.plain?0:1,x.number===null?x.align:'right',x.number!==null);
    if(top&&x.number!==null&&Number.isFinite(x.number))line+='<c r="'+col(c)+row+'" s="'+style+'"><v>'+x.number+'</v></c>';
    else line+=top&&x.lines.length?cell(row,c,x.lines.join('\n'),style):'<c r="'+col(c)+row+'" s="'+style+'"/>';
    if(top){
     if(x.w>1||x.h>1)merges.push(col(c)+row+':'+col(c+x.w-1)+(row+x.h-1));
     const wide=Math.max(ws.slice(c,c+x.w).reduce((a,b)=>a+b,0),5);
     if(x.h===1)height=Math.max(height,x.title?26:0,Math.min(300,15*x.lines.reduce((n,t)=>n+Math.ceil(Math.max(1,t.length)/(wide*.95)),0)+3));
    }
   }
   rows.push('<row r="'+row+'" ht="'+height+'" customHeight="1">'+line+'</row>');
  }
  m.after.forEach(paragraph);
  const headRows=g.rows.filter(r=>r.header).length,path='xl/worksheets/sheet'+(i+1)+'.xml';
  files.push([path,declaration+'<worksheet xmlns="'+sheet+'"><sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0" showGridLines="0"/></sheetViews><sheetFormatPr defaultRowHeight="18"/><cols>'+ws.map((w,c)=>'<col min="'+(c+1)+'" max="'+(c+1)+'" width="'+Math.max(4,w)+'" customWidth="1"/>').join('')+'</cols><sheetData>'+rows.join('')+'</sheetData>'+(merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(ref=>'<mergeCell ref="'+ref+'"/>').join('')+'</mergeCells>':'')+'<pageMargins left="0.39" right="0.39" top="0.39" bottom="0.39" header="0" footer="0"/><pageSetup paperSize="9" orientation="'+m.orientation+'" fitToWidth="1" fitToHeight="'+(m.fit?1:0)+'"/></worksheet>']);
  m.titles=headRows?[name,head+1,head+headRows]:null;
  overrides.push([path,'application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml']);links.push(['rId'+(i+1),'worksheet','worksheets/sheet'+(i+1)+'.xml']);
 }
 // Heading rows repeat on every printed page of a long form.
 const titles=models.flatMap((m,i)=>m.titles?['<definedName name="_xlnm.Print_Titles" localSheetId="'+i+'">'+xml("'"+m.titles[0].replace(/'/g,"''")+"'!$"+m.titles[1]+':$'+m.titles[2])+'</definedName>']:[]);
 const edge=['left','right','top','bottom'].map(n=>'<'+n+' style="thin"><color rgb="FF222222"/></'+n+'>').join('');
 const font=(size,bold,line)=>'<font>'+(bold?'<b/>':'')+(line?'<u/>':'')+'<sz val="'+size+'"/><name val="Arial"/></font>';
 const xf=formats.map(k=>{const [f,b,a,n]=k.split(',');return '<xf numFmtId="'+(+n?4:0)+'" fontId="'+f+'" fillId="0" borderId="'+b+'" xfId="0" applyNumberFormat="1" applyFont="1" applyBorder="1" applyAlignment="1"><alignment horizontal="'+a+'" vertical="center" wrapText="1"/></xf>'}).join('');
 return officeZip([
  ['[Content_Types].xml',contentTypes([['xl/workbook.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml'],['xl/styles.xml','application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml'],...overrides])],
  ['_rels/.rels',relationships([['rId1','officeDocument','xl/workbook.xml']])],
  ['xl/workbook.xml',declaration+'<workbook xmlns="'+sheet+'" xmlns:r="'+rel+'"><sheets>'+names.map((n,i)=>'<sheet name="'+xml(n)+'" sheetId="'+(i+1)+'" r:id="rId'+(i+1)+'"/>').join('')+'</sheets>'+(titles.length?'<definedNames>'+titles.join('')+'</definedNames>':'')+'</workbook>'],
  ['xl/_rels/workbook.xml.rels',relationships([...links,['rIdStyles','styles','styles.xml']])],
  ['xl/styles.xml',declaration+'<styleSheet xmlns="'+sheet+'"><fonts count="3">'+font(10,false)+font(10,true)+font(16,true,true)+'</fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="2"><border><left/><right/><top/><bottom/><diagonal/></border><border>'+edge+'<diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="'+formats.length+'">'+xf+'</cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>'],
  ...files
 ]);
}

// root: an element or document holding `.form-page` pages. Returns a Blob.
export function formOfficeFile(root,format){
 const models=[...root.querySelectorAll('.form-page')].map(model);
 if(!models.length)throw Error('Saved form required');
 if(format==='docx')return docx(models);
 if(format==='xlsx')return xlsx(models);
 throw Error('Unsupported format');
}
export const formPagesFromHtml=html=>new DOMParser().parseFromString(html,'text/html');
export function downloadBlob(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
}
