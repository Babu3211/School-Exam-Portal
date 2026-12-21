// V47 IEMIS transfer: use the existing importer contract, not a generic ledger.
// All inputs originate from the verified, saved configured report snapshot.
// This module creates a local file; it never writes or publishes marks.
import './iemis-importer-transfer.js';
import {officeZip} from './excel-workbook.mjs';
const T=globalThis.SmssIemisTransfer;
const terms=Object.freeze({'1st':'first','2nd':'second','3rd':'third','final':'final'});
const fail=message=>{throw Error(message)};
const identityValue=v=>typeof v==='string'?T.clean(v):Number.isSafeInteger(v)&&v>=0?String(v):'';
const firstIdentity=(s,keys)=>{
 const values=[...new Set(keys.map(k=>identityValue(s[k])).filter(Boolean))];
 if(values.length>1)fail('विद्यार्थीको IEMIS दर्ता वा Symbol नम्बरका अभिलेख आपसमा मिलेनन्।');
 return values[0]||'';
};
const reg=s=>firstIdentity(s,['studentIemisId','studentIemisNo','iemisStudentNo','iemisNumber','iemisNo','studentIemisNumber','registrationNo','regdNo','regNo']);
const sym=s=>firstIdentity(s,['symbolNo','symbolNumber','examSymbolNo']);
export function configuredIemisTransferGrid({schoolId,classNo,term,students,subjects,index}){
 if(!/^\d{5,20}$/.test(schoolId)||!/^(?:[1-9]|10)$/.test(classNo)||!Object.hasOwn(terms,term)||!Array.isArray(students)||!students.length||students.length>1500||!Array.isArray(subjects)||!subjects.length||subjects.length>30||!(index instanceof Map)||index.size!==subjects.length)fail('IEMIS Export का लागि कक्षा १–१० र प्रमाणित Term चाहिन्छ।');
 const context={schoolCode:schoolId,year:'2083',className:'Class '+classNo,term:terms[term],section:'All'};
 const byName=new Map(subjects.map(s=>[s.name,s]));
 if(byName.size!==subjects.length||new Set(subjects.map(s=>T.subjectKey(s.name))).size!==subjects.length||subjects.some(s=>s.schoolId!==schoolId||s.class!==classNo||s.active!==true||!T.clean(s.name)))fail('विषय पहिचान मिलेन वा दोहोरियो।');
 const ordered=T.orderSubjects([...byName.keys()],classNo).map(n=>byName.get(n));
 const schemas=ordered.map(s=>{
  const config=index.get(s.id);
  if(!config||!(config.verified instanceof Map)||config.verified.size!==students.length)fail('सम्पूर्ण सुरक्षित विषयगत अभिलेख चाहिन्छ।');
  if(Number(classNo)<=5){
   if(!config.pair)fail('IEMIS प्राथमिक Learning Achievement Settings मिलेन।');
   return {s,config,columns:[{key:'absent',label:'IsAbsent'},{key:'count',label:'No. Of Learning Achievement'},{key:'full',label:'Full Marks'},{key:'obtained',label:'Obtained Learning Achievement'}]};
  }
  const required=term==='final'?['participation','practical','term','theory']:['participation','practical','term'];
  const mapped=new Map(config.parts.map(p=>[T.componentKey(p.name),p]));
  if(mapped.size!==config.parts.length||mapped.size!==required.length||required.some(k=>!mapped.has(k)))fail('IEMIS को component सँग यो विषयको Assessment Settings मिलेन। प्राप्ताङ्क रूपान्तरण गरिएको छैन।');
  // Preserve the exact saved Settings maxima; the outgoing importer converts against the live IEMIS form.
  const labels={participation:'Participation',practical:'Practical/Project',term:term==='final'?'Total of Term':({ '1st':'First','2nd':'Second','3rd':'Third'}[term]+' Term Examination'),theory:'Total of final marks'};
  return {s,config,columns:[{key:'absent',label:'IsAbsent'},...required.map(k=>({key:k,source:mapped.get(k).key,label:labels[k]+'('+mapped.get(k).fullMarks+')'}))]};
 });
 const regs=new Set(),syms=new Set(),ids=new Set();
 const rows=students.map((st,i)=>{
  if(st.schoolId!==schoolId||st.class!==classNo||st.active!==true||ids.has(st.id))fail('विद्यार्थीको विद्यालय वा कक्षा पहिचान मिलेन।');
  ids.add(st.id);
  const r=reg(st),y=sym(st),name=T.clean(st.studentNameEnglish??st.nameEnglish??st.studentName??st.name);
  if(!name||(!r&&!y)||r&&regs.has(r)||y&&syms.has(y))fail('IEMIS विद्यार्थीको Regd. No. वा Symbol No. खाली वा दोहोरिएको छ।');
  if(r)regs.add(r);if(y)syms.add(y);
  const row=[String(i+1),name,r,y];
  for(const {config,columns} of schemas){
   const record=config.verified.get(st.id);
   if(!record||typeof record.isAbsent!=='boolean')fail('सुरक्षित विद्यार्थी अङ्क अभिलेख अपूर्ण छ।');
   const absent=record.isAbsent;
   for(const c of columns){
    if(c.key==='absent'){row.push(absent?'TRUE':'FALSE');continue}
    if(absent){row.push('');continue}
    const values=record.values;
    const value=c.key==='count'?values[config.pair.countKey]:c.key==='full'?values[config.pair.countKey]*4:c.key==='obtained'?values[config.pair.scoreKey]:values[c.source];
    if(typeof value!=='number'||!Number.isFinite(value)||value<0)fail('सुरक्षित अङ्कको मान अमान्य छ।');
    row.push(String(value));
   }
  }
  return row;
 });
 return {context,columns:schemas.flatMap(({s,columns})=>columns.map(c=>({subject:s.name,label:c.label}))),rows};
}
// The visible ledger omits some transfer details and normalizes others.
// Revalidate the exact source payload, including identity aliases and headers,
// before giving any refreshed workbook to the existing V46 importer.
export function assertSameIemisTransferSnapshot(snapshot,fresh){
 if(snapshot?.configuredMarksPreview!==true||fresh?.configuredMarksPreview!==true||
    snapshot.unconfiguredSubjectCount!==0||fresh.unconfiguredSubjectCount!==0||
    typeof snapshot.iemisTransferGridFor!=='function'||typeof fresh.iemisTransferGridFor!=='function'||
    typeof snapshot.ledgerTableFor!=='function'||typeof fresh.ledgerTableFor!=='function')
  fail('Saved marks or Settings changed; reload');
 const before=snapshot.iemisTransferGridFor(),after=fresh.iemisTransferGridFor();
 if(JSON.stringify(before)!==JSON.stringify(after)||
    JSON.stringify(snapshot.ledgerTableFor('entry'))!==JSON.stringify(fresh.ledgerTableFor('entry')))
  fail('Saved marks or Settings changed; reload');
}
// PR #92's existing SMSS-IEMIS-DIRECT-1 envelope. Use the same verified
// saved report as the Excel transfer; do not implement another marks reader.
export function savedReportDirectIemisGrid(request,grid){
 const class5=request?.mode==='class5',context=request?.context;
 // Match the existing Class 5 Final importer route exactly, not a generic
 // term alias. Keep the original requested form label for its import planner.
 const class5Form=class5&&request.examTerm==='final'&&T.classKey(context?.className)==='5'&&
    /^Class 5 Final(?:\s*\/\s*(?:Final(?: Term)?|Annual|वार्षिक))?$/i.test(T.clean(context?.term));
 const comparable=class5Form?{...context,term:'final'}:context;
 if((!class5&&request?.mode!=='marks')||(class5&&!class5Form)||!['first','second','third','final'].includes(request?.examTerm)||
    !context||!grid?.context||T.termKey(comparable.term)!==request.examTerm||
    T.termKey(grid.context.term)!==request.examTerm||
    T.key(context.section)!=='all'||
    JSON.stringify(T.normalizeContext(comparable))!==JSON.stringify(T.normalizeContext(grid.context))||
    !Array.isArray(request.columns)||!request.columns.length||request.columns.length>150)
  fail('IEMIS को विद्यालय, वर्ष, कक्षा, Term वा Section मिलेन। All Sections को Marks form आवश्यक छ।');
 const available=new Map();
 grid.columns.forEach((c,i)=>{const k=T.columnKey(c.subject,c.label);if(available.has(k))fail('Duplicate saved IEMIS component');available.set(k,{...c,index:i+4})});
 const selected=[],seen=new Set();
 for(const col of request.columns){
  if(typeof col?.subject!=='string'||typeof col.label!=='string')fail('Invalid IEMIS column');
  const k=T.columnKey(col.subject,col.label),source=available.get(k);
  if(!source||seen.has(k))fail('IEMIS विषय वा component मिलेन वा दोहोरियो।');
  seen.add(k);selected.push(source);
 }
 for(const c of selected){
  const subject=T.subjectKey(c.subject),kind=T.componentKey(c.label);
  if(['obtained','full'].includes(kind)&&!seen.has(subject+'::count'))fail('Learning Achievement count column आवश्यक छ।');
  const absent=available.get(subject+'::absent');
  if(absent&&!seen.has(subject+'::absent')&&grid.rows.some(row=>row[absent.index]==='TRUE'))fail('IsAbsent column आवश्यक छ।');
 }
 return {format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:class5?'class5':'marks',examTerm:request.examTerm,grid:{
  context:{...grid.context,...(class5?{term:context.term}:{})},columns:selected.map(({subject,label},i)=>({subject,label,index:i+4})),
  rows:grid.rows.map(row=>[...row.slice(0,4),...selected.map(c=>row[c.index])])
 }};
}
const xml=v=>String(v??'').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g,'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
const col=i=>{let v='';for(let n=i+1;n;n=Math.floor((n-1)/26))v=String.fromCharCode(65+(n-1)%26)+v;return v};
const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main', rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships',pkg='http://schemas.openxmlformats.org/package/2006/relationships',ct='http://schemas.openxmlformats.org/package/2006/content-types';
const declaration='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
function sheet(rows,{freeze=false,merges=[]}={}){
 const width=Math.max(...rows.map(r=>r.length));
 const cells=rows.map((row,i)=>'<row r="'+(i+1)+'">'+row.map((v,j)=>'<c r="'+col(j)+(i+1)+'" t="inlineStr"><is><t xml:space="preserve">'+xml(v)+'</t></is></c>').join('')+'</row>').join('');
 return declaration+'<worksheet xmlns="'+ns+'"><dimension ref="A1:'+col(width-1)+rows.length+'"/>'+(freeze?'<sheetViews><sheetView workbookViewId="0"><pane xSplit="4" ySplit="2" topLeftCell="E3" activePane="bottomRight" state="frozen"/></sheetView></sheetViews>':'')+'<cols><col min="1" max="1" width="24" customWidth="1"/><col min="2" max="2" width="34" customWidth="1"/>'+(width>2?'<col min="3" max="'+width+'" width="23" customWidth="1"/>':'')+'</cols><sheetData>'+cells+'</sheetData>'+(merges.length?'<mergeCells count="'+merges.length+'">'+merges.map(ref=>'<mergeCell ref="'+ref+'"/>').join('')+'</mergeCells>':'')+'</worksheet>';
}
// The two sheet names, metadata version, identity columns and component
// headers are the exact existing extension's workbookData contract.
export function configuredIemisTransferWorkbook(input){
 const grid=configuredIemisTransferGrid(input),c=grid.context;
 const info=[['Format','SMSS-IEMIS-1'],['School IEMIS Code',c.schoolCode],['Year',c.year],['Class',c.className],['Term',c.term],['Section',c.section],['निर्देशन','समीक्षा गरिएको Excel मात्र। IEMIS मा Preview गरी वास्तविक विषय, विद्यार्थी र प्राप्ताङ्क जाँच्नुहोस्। स्वतः Save हुँदैन।']];
 const marks=[[...T.identity,...grid.columns.map(c=>c.subject)],['','','','',...grid.columns.map(c=>c.label)],...grid.rows];
 const merges=T.identity.map((_,i)=>col(i)+'1:'+col(i)+'2');
 for(let i=0;i<grid.columns.length;){let end=i+1;while(end<grid.columns.length&&grid.columns[end].subject===grid.columns[i].subject)end++;if(end-i>1)merges.push(col(i+4)+'1:'+col(end+3)+'1');i=end}
 return officeZip([
 ['[Content_Types].xml',declaration+'<Types xmlns="'+ct+'"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'],
 ['_rels/.rels',declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'],
 ['xl/workbook.xml',declaration+'<workbook xmlns="'+ns+'" xmlns:r="'+rel+'"><sheets><sheet name="Context" sheetId="1" r:id="rId1"/><sheet name="Marks" sheetId="2" r:id="rId2"/></sheets></workbook>'],
 ['xl/_rels/workbook.xml.rels',declaration+'<Relationships xmlns="'+pkg+'"><Relationship Id="rId1" Type="'+rel+'/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="'+rel+'/worksheet" Target="worksheets/sheet2.xml"/></Relationships>'],
 ['xl/worksheets/sheet1.xml',sheet(info)],
 ['xl/worksheets/sheet2.xml',sheet(marks,{freeze:true,merges})]
 ]);
}
