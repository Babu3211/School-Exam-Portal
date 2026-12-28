// Dependency-free Office Open XML writer. Produces a real .xlsx ZIP workbook, not renamed CSV.
const enc=new TextEncoder();
const xml=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;').replace(/'/g,'&apos;');
const col=n=>{let s='';for(let x=n+1;x;x=Math.floor((x-1)/26))s=String.fromCharCode(65+(x-1)%26)+s;return s};
const u16=(a,n)=>{a.push(n&255,(n>>>8)&255)};
const u32=(a,n)=>{a.push(n&255,(n>>>8)&255,(n>>>16)&255,(n>>>24)&255)};
const crcTable=Array.from({length:256},(_,n)=>{let c=n;for(let i=0;i<8;i++)c=c&1?0xedb88320^(c>>>1):c>>>1;return c>>>0});
const crc32=bytes=>{let c=0xffffffff;for(const b of bytes)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0};
export function officeZip(files,type='application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'){
 const chunks=[],central=[];let offset=0;
 for(const [name,body] of files){
  const n=enc.encode(name),data=body instanceof Uint8Array?body:enc.encode(body),crc=crc32(data),h=[];
  u32(h,0x04034b50);u16(h,20);u16(h,0x0800);u16(h,0);u16(h,0);u16(h,0);u32(h,crc);u32(h,data.length);u32(h,data.length);u16(h,n.length);u16(h,0);
  chunks.push(Uint8Array.from(h),n,data);
  const c=[];u32(c,0x02014b50);u16(c,20);u16(c,20);u16(c,0x0800);u16(c,0);u16(c,0);u16(c,0);u32(c,crc);u32(c,data.length);u32(c,data.length);u16(c,n.length);u16(c,0);u16(c,0);u16(c,0);u16(c,0);u32(c,0);u32(c,offset);
  central.push(Uint8Array.from(c),n);offset+=h.length+n.length+data.length;
 }
 const centralSize=central.reduce((n,c)=>n+c.length,0),end=[];u32(end,0x06054b50);u16(end,0);u16(end,0);u16(end,files.length);u16(end,files.length);u32(end,centralSize);u32(end,offset);u16(end,0);
 return new Blob([...chunks,...central,Uint8Array.from(end)],{type});
}
// Ledgers only (printable): columns as wide as their content, borders, and an A4 landscape page one sheet wide.
function printableColumns(headers,rows){
 return headers.map((h,j)=>{
  const body=rows.reduce((n,r)=>Math.max(n,String(r[j]??'').length),1),word=Math.max(...String(h).split(/\s+/).map(w=>w.length));
  return Math.min(42,Math.max(body,Math.min(word,14))*1.12+1.6);
 });
}
const PRINT_STYLES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="10"/><name val="Arial"/></font><font><b/><sz val="9"/><name val="Arial"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE9F0FA"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"/><right style="thin"/><top style="thin"/><bottom style="thin"/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="4"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="2" borderId="1" xfId="0" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center"/></xf><xf numFmtId="0" fontId="0" fillId="0" borderId="1" xfId="0" applyBorder="1" applyAlignment="1"><alignment horizontal="left" vertical="center"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
// Upload files (template: column widths): like a template saved by Excel itself: shared texts, text cells, bold centred heading, no empty cells.
const TEMPLATE_STYLES='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills><borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders><cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs><cellXfs count="3"><xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/><xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1" applyAlignment="1"><alignment horizontal="center"/></xf><xf numFmtId="49" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
export function excelWorkbook(headers,rows,{sheetName='Records',maxColumns=100,printable=false,template=null}={}){
 if(![100,256].includes(maxColumns)||!Array.isArray(headers)||!headers.length||headers.length>maxColumns||!Array.isArray(rows)||rows.length>50000)throw new RangeError('Invalid Excel table dimensions');
 if(rows.some(row=>!Array.isArray(row)||row.length!==headers.length))throw new TypeError('Excel row column mismatch');
 const safeName=String(sheetName).replace(/[\\/*?:\[\]]/g,'').slice(0,31)||'Records';
 const styled=printable||!!template,texts=[],textIndex=new Map();let textCount=0;
 const cells=[headers,...rows].map((row,i)=>'<row r="'+(i+1)+'">'+row.map((value,j)=>{
  const ref=col(j)+(i+1),look=!printable?'':' s="'+(i===0?1:/\bName$/.test(headers[j])||/^(?:Notice|PREVIEW ONLY)/.test(headers[j])?3:2)+'"';
  if(typeof value==='number'&&Number.isFinite(value))return '<c r="'+ref+'"'+look+'><v>'+value+'</v></c>';
  if(template&&!String(value??''))return '';
  // Text is stored as inlineStr; user-provided formulas cannot execute.
  const v=String(value??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'');
  if(template){textCount++;if(!textIndex.has(v)){textIndex.set(v,texts.length);texts.push(v)}return '<c r="'+ref+'" s="'+(i===0?1:2)+'" t="s"><v>'+textIndex.get(v)+'</v></c>'}
  return '<c r="'+ref+'"'+look+' t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>';
 }).join('')+'</row>').join('');
 const sheet='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">'
  +(printable?'<sheetPr><pageSetUpPr fitToPage="1"/></sheetPr><sheetViews><sheetView workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews><cols>'+printableColumns(headers,rows).map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w.toFixed(2)+'" customWidth="1"/>').join('')+'</cols>':'')
  +(template?'<cols>'+template.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" customWidth="1"/>').join('')+'</cols>':'')
  +'<sheetData>'+cells+'</sheetData>'
  +(printable?'<printOptions horizontalCentered="1"/><pageMargins left="0.3" right="0.3" top="0.4" bottom="0.4" header="0.2" footer="0.2"/><pageSetup paperSize="9" orientation="landscape" fitToWidth="1" fitToHeight="0"/>':'')+'</worksheet>';
 const workbook='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="'+xml(safeName)+'" sheetId="1" r:id="rId1"/></sheets>'+(printable?'<definedNames><definedName name="_xlnm.Print_Titles" localSheetId="0">\''+xml(safeName.replaceAll("'","''"))+'\'!$1:$1</definedName></definedNames>':'')+'</workbook>';
 return officeZip([
  ['[Content_Types].xml','<?xml version="1.0" encoding="UTF-8"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>'+(template?'<Override PartName="/xl/sharedStrings.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sharedStrings+xml"/>':'')+(styled?'<Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>':'')+'</Types>'],
  ['_rels/.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml',workbook],
  ['xl/_rels/workbook.xml.rels','<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>'+(template?'<Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/sharedStrings" Target="sharedStrings.xml"/>':'')+(styled?'<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>':'')+'</Relationships>'],
  ...(styled?[['xl/styles.xml',template?TEMPLATE_STYLES:PRINT_STYLES]]:[]),
  ...(template?[['xl/sharedStrings.xml','<?xml version="1.0" encoding="UTF-8" standalone="yes"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" count="'+textCount+'" uniqueCount="'+texts.length+'">'+texts.map(t=>'<si><t xml:space="preserve">'+xml(t)+'</t></si>').join('')+'</sst>']]:[]),
  ['xl/worksheets/sheet1.xml',sheet]
 ]);
}
