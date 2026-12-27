// Excel files of the Students and Teacher/Staff pages: one format for export, sample and upload.
import {officeZip} from './excel-workbook.mjs';
import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
const xml=s=>String(s??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
const col=n=>{let s='';for(let x=n+1;x;x=Math.floor((x-1)/26))s=String.fromCharCode(65+(x-1)%26)+s;return s};
const HEAD='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',MAIN='http://schemas.openxmlformats.org/spreadsheetml/2006/main',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
// Style 2 keeps every cell as text, so 007, 098… and 2070-01-05 stay as they are typed.
const STYLES=HEAD+'<styleSheet xmlns="'+MAIN+'"><fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><color rgb="FF194B78"/><name val="Calibri"/></font></fonts><fills count="3"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFE8F2FC"/></patternFill></fill></fills><borders count="2"><border/><border><left style="thin"><color rgb="FFB8C9D9"/></left><right style="thin"><color rgb="FFB8C9D9"/></right><top style="thin"><color rgb="FFB8C9D9"/></top><bottom style="thin"><color rgb="FFB8C9D9"/></bottom></border></borders><cellStyleXfs count="1"><xf/></cellStyleXfs><cellXfs count="4"><xf xfId="0"/><xf numFmtId="49" fontId="1" fillId="2" borderId="1" xfId="0" applyNumberFormat="1" applyFont="1" applyFill="1" applyBorder="1" applyAlignment="1"><alignment horizontal="center" vertical="center" wrapText="1"/></xf><xf numFmtId="49" xfId="0" applyNumberFormat="1"/><xf numFmtId="49" xfId="0" applyNumberFormat="1" applyAlignment="1"><alignment vertical="top" wrapText="1"/></xf></cellXfs><cellStyles count="1"><cellStyle name="Normal" xfId="0" builtinId="0"/></cellStyles></styleSheet>';
const cells=(rows,look)=>'<sheetData>'+rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>String(v??'')===''?'':'<c r="'+col(j)+(i+1)+'" s="'+look(i,j)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('')+'</sheetData>';
const widths=list=>'<cols>'+list.map((w,j)=>'<col min="'+(j+1)+'" max="'+(j+1)+'" width="'+w+'" style="2" customWidth="1"/>').join('')+'</cols>';
// choices: {header: [values]} gives a pick list in that column. help: lines of a second sheet.
export function recordWorkbook({sheetName,headers,rows=[],choices={},help=[]}){
 if(!headers?.length||rows.some(r=>r.length!==headers.length)||rows.length>5000)throw new RangeError('Invalid Excel table');
 const size=headers.map((h,j)=>Math.min(40,Math.max(11,...String(h).split(/\s+/).map(w=>w.length+3),rows.reduce((n,r)=>Math.max(n,String(r[j]??'').length+2),0))));
 const lists=Object.entries(choices).filter(([h,v])=>headers.includes(h)&&v.length);
 const pick=lists.length?'<dataValidations count="'+lists.length+'">'+lists.map(([h,v],i)=>{const c=col(headers.indexOf(h)),l=col(i);
  // A pick list, not a lock: other wording can still be typed and is checked at upload.
  return '<dataValidation type="list" allowBlank="1" showErrorMessage="0" sqref="'+c+'2:'+c+'1501"><formula1>Lists!$'+l+'$2:$'+l+'$'+(v.length+1)+'</formula1></dataValidation>'}).join('')+'</dataValidations>':'';
 const sheets=[[sheetName,HEAD+'<worksheet xmlns="'+MAIN+'"><sheetViews><sheetView tabSelected="1" workbookViewId="0"><pane ySplit="1" topLeftCell="A2" activePane="bottomLeft" state="frozen"/></sheetView></sheetViews>'+widths(size)+cells([headers,...rows],i=>i?2:1)+pick+'</worksheet>']];
 if(help.length)sheets.push(['Help',HEAD+'<worksheet xmlns="'+MAIN+'">'+widths([34,80])+cells(help,i=>i?3:1)+'</worksheet>']);
 if(lists.length){const long=Math.max(...lists.map(([,v])=>v.length));
  sheets.push(['Lists',HEAD+'<worksheet xmlns="'+MAIN+'">'+widths(lists.map(()=>28))+cells([lists.map(([h])=>h),...Array.from({length:long},(_,i)=>lists.map(([,v])=>v[i]??''))],i=>i?2:1)+'</worksheet>']);}
 const each=f=>sheets.map(([name],i)=>f(i+1,name)).join('');
 return officeZip([
  ['[Content_Types].xml',HEAD+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>'+each(n=>'<Override PartName="/xl/worksheets/sheet'+n+'.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>')+'</Types>'],
  ['_rels/.rels',HEAD+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="'+REL+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
  ['xl/workbook.xml',HEAD+'<workbook xmlns="'+MAIN+'" xmlns:r="'+REL+'"><sheets>'+each((n,name)=>'<sheet name="'+xml(name)+'" sheetId="'+n+'" r:id="rId'+n+'"/>')+'</sheets></workbook>'],
  ['xl/_rels/workbook.xml.rels',HEAD+'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+each(n=>'<Relationship Id="rId'+n+'" Type="'+REL+'/worksheet" Target="worksheets/sheet'+n+'.xml"/>')+'<Relationship Id="rId'+(sheets.length+1)+'" Type="'+REL+'/styles" Target="styles.xml"/></Relationships>'],
  ['xl/styles.xml',STYLES],
  ...sheets.map(([,body],i)=>['xl/worksheets/sheet'+(i+1)+'.xml',body])
 ]);
}
export function downloadFile(blob,name){
 const url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=name;document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);
}
// A message for the person, already in Nepali; other errors go through neError().
export class ExcelFileError extends Error{}
const key=s=>String(s??'').normalize('NFC').toLowerCase().replace(/[\s._\-\/()\u200b-\u200d\ufeff]+/g,'');
// Rows by column name, whatever the column order. fields: {name: [accepted headings]}.
export function rowsByHeading(table,fields,required){
 const names=new Map(Object.entries(fields).flatMap(([name,heads])=>heads.map(h=>[key(h),name])));
 let at=-1,columns=[];
 for(let i=0;i<Math.min(table.length,10)&&at<0;i++){
  const found=table[i].map(v=>names.get(key(v))??null);
  if(required.every(n=>found.includes(n))){at=i;columns=found}
 }
 if(at<0)throw new ExcelFileError('Excel को पहिलो पङ्क्तिमा '+required.map(n=>'"'+fields[n][0]+'"').join(' र ')+' शीर्षक भेटिएन। "Excel Sample" डाउनलोड गरी त्यसैमा भर्नुहोस्।');
 const twice=columns.find((n,i)=>n&&columns.indexOf(n)!==i);
 if(twice)throw new ExcelFileError('Excel मा "'+fields[twice][0]+'" शीर्षक दुई पटक छ। एउटा हटाउनुहोस्।');
 const rows=[];
 for(let i=at+1;i<table.length;i++){
  const values=Object.fromEntries(Object.keys(fields).map(n=>[n,'']));
  columns.forEach((n,j)=>{if(n)values[n]=String(table[i][j]??'').normalize('NFC').replace(/[\s\u0000-\u001f\u007f\u200b\ufeff]+/g,' ').trim().replace(/^NaN$/,'')}); // IEMIS writes NaN for an empty number
  if(Object.values(values).some(Boolean))rows.push({row:i+1,values});
 }
 return rows;
}
export async function readRecordFile(file,fields,required){
 if(!file||!/\.xlsx$/i.test(file.name??''))throw new ExcelFileError('Excel (.xlsx) फाइल छान्नुहोस्। पुरानो .xls भए Excel मा खोलेर "Save As" बाट .xlsx बनाउनुहोस्।');
 let table;
 try{table=await readV47StudentXlsx(file,{columns:60,maxDataRows:1500,formulaValues:true,everyday:true})}
 catch(e){console.error('Excel file could not be read',e);throw new ExcelFileError('यो Excel फाइल पढ्न मिलेन। विवरण पहिलो Sheet मा, बढीमा १५०० पङ्क्ति हुनुपर्छ। "Excel Sample" मा राखेर फेरि प्रयास गर्नुहोस्।')}
 return rowsByHeading(table,fields,required);
}
// Excel turns a typed 2070-01-05 into a day number; give back the date that was typed.
export function typedDate(value){
 const parts=/^(\d{4})[-\/.](\d{1,2})[-\/.](\d{1,2})$/.exec(value); // 2070-1-5 and 2070-01-05 are one day
 if(parts)return parts[1]+'-'+parts[2].padStart(2,'0')+'-'+parts[3].padStart(2,'0');
 if(!/^\d{5}(\.0+)?$/.test(value)||Number(value)<20000||Number(value)>80000)return value;
 return new Date(Date.UTC(1899,11,30)+Number(value)*864e5).toISOString().slice(0,10);
}
// Excel shows a long number as 8.01E+15. Up to 15 digits it is still exact.
export function typedNumber(value){
 if(!/^\d(\.\d+)?E\+?\d{1,2}$/i.test(value))return value;
 const n=Number(value);
 if(!Number.isSafeInteger(n)||n>=1e15)throw new ExcelFileError('लामो नम्बर Excel ले बदलेको छ ('+value+')। त्यो कोठा Text बनाएर नम्बर फेरि लेख्नुहोस्');
 return String(n);
}
export const sameText=v=>String(v??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
