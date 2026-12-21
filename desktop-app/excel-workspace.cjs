'use strict';
const {createHash}=require('node:crypto');
const {attendancePeriods}=require('./attendance-period.cjs');
const contextKeys=['schoolCode','year','className','term','section'];
const contextOf=g=>Object.fromEntries(contextKeys.map(k=>[k,g.context[k]]));
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const workbookDigest=bytes=>createHash('sha256').update(bytes).digest('hex');
const fail=m=>{throw Error(m);};
function selectedColumns(grid,selection){
 if(grid.mode==='attendance')return attendancePeriods(grid,selection).columns;
 if(grid.mode!=='marks')fail('Marks or Attendance only');
 const cols=grid.columns.filter(c=>!selection||c.subject===selection).map(({subject,label})=>({subject,label}));
 if(!cols.length)fail('Selected subject not loaded');
 return cols;
}
function sampleGrid(grid,selection){
 const columns=selectedColumns(grid,selection);
 const indexes=columns.map(c=>grid.columns.findIndex(x=>eq([x.subject,x.label],[c.subject,c.label]))+4);
 return {context:contextOf(grid),columns,rows:grid.rows.map(r=>[...r.slice(0,4),...indexes.map(i=>r[i])])};
}
async function exportSample({T,ExcelJS,grid,selection,blank=false}){
 if(!grid||!['marks','attendance'].includes(grid.mode))fail('Read IEMIS first');
 return Buffer.from(await T.makeWorkbook(ExcelJS,sampleGrid(grid,selection),blank));
}
// Check ZIP central directory limits before ExcelJS allocates worksheet data.
// Reject path traversal, encrypted members, external relationships and macros.
async function inspectXlsx(bytes){
 if(!Buffer.isBuffer(bytes)||!bytes.length||bytes.length>5*1024*1024)fail('Excel file must be under 5 MB');
 const yauzl=require('yauzl');
 await new Promise((resolve,reject)=>{
  yauzl.fromBuffer(bytes,{lazyEntries:true,validateEntrySizes:true},(err,zip)=>{
   if(err)return reject(Error('Invalid XLSX archive'));
   let total=0,count=0,ended=false;
   const stop=e=>{if(ended)return;ended=true;zip.close();reject(e);};
   zip.on('error',stop);zip.on('end',()=>{if(!ended){ended=true;resolve();}});
   zip.on('entry',entry=>{
    total+=entry.uncompressedSize;count++;
    if(count>200||total>25*1024*1024||entry.uncompressedSize>12*1024*1024||(entry.generalPurposeBitFlag&1)||/vbaProject|externalLinks|embeddings|activeX/i.test(entry.fileName)){stop(Error('Unsupported or oversized XLSX'));return;}
    zip.readEntry();
   });zip.readEntry();
  });
 });
}
async function prepareExcel({T,ExcelJS,grid,selection='',examTerm,overwrite=false,bytes,fillTarget,fillSource,fillChanges}){
 if(!grid?.loadVerified||!['marks','attendance'].includes(grid.mode))fail('Verified official Load required before Excel import');
 await inspectXlsx(bytes);
 const raw=await T.workbookData(ExcelJS,bytes);
 const expected=sampleGrid(grid,selection);
 if(!eq(contextOf(raw),contextOf(grid)))fail('School / Academic Year / Class / Term / Section mismatch');
 if(!eq(raw.columns.map(({subject,label})=>({subject,label})),expected.columns))fail('Excel subject/month headings changed; download the current sample');
 if(raw.rows.length!==grid.rows.length)fail('Student roster changed; download a fresh sample');
 const targets=new Map(grid.rows.map((r,i)=>[T.clean(r[2]),{r,i}]));
 if(targets.has('')||targets.size!==grid.rows.length)fail('Unique IEMIS student registration IDs required');
 const seen=new Set();
 const source={context:contextOf(grid),columns:raw.columns,rows:raw.rows.map(row=>{
  const id=T.clean(row[2]),target=targets.get(id);
  if(!target||seen.has(id)||T.key(row[1])!==T.key(target.r[1])||T.clean(row[3])!==T.clean(target.r[3]))fail('Student identity mismatch or duplicate');
  seen.add(id);
  const values=raw.columns.map((c,j)=>{
   const v=T.clean(row[j+4]),i=grid.columns.findIndex(x=>x.subject===c.subject&&x.label===c.label)+4;
   const cell=grid.cells[target.i][i],kind=T.componentKey(c.label);
   if(v===''||v==='N/A')return '';
   if(cell.unavailable||cell.disabled||cell.readonly&&kind!=='full'){
    const old=T.clean(target.r[i]);
    if(v!==old)fail('Read-only or unavailable IEMIS cell edited');
    return ''; // never send read-only values
   }
   if(kind==='absent'){
    if(!/^(?:true|false|yes|no|1|0)$/i.test(v))fail('Invalid IsAbsent value');
    return v;
   }
   if(!/^\d+(?:\.\d+)?$/.test(v)||!Number.isFinite(Number(v)))fail('Numeric values only');
   const n=Number(v);
   if(grid.mode==='attendance'&&(!Number.isInteger(n)||n>366||n>(cell.max??366)))fail('Attendance days exceed official limit');
   return n;
  });
  return [...target.r.slice(0,4),...values];
 })};
 const plan=T.makePlan(source,grid,overwrite,{autoConvert:false,allowUnchanged:true});
 const rows=grid.rows.map(r=>[...r]);
 for(const c of plan.changes){
  rows[c.row][c.column]=c.value;
  if(c.kind==='count'){const i=grid.columns.findIndex(x=>T.subjectKey(x.subject)===T.subjectKey(c.subject)&&T.componentKey(x.label)==='full');if(i>=0&&!grid.cells[c.row][i+4].unavailable)rows[c.row][i+4]=c.value*4;}
 }
 const byId=new Map(source.rows.map(r=>[T.clean(r[2]),r]));
 const sourceValues=grid.rows.map(r=>grid.columns.map(c=>{const i=source.columns.findIndex(x=>x.subject===c.subject&&x.label===c.label);return i<0?null:byId.get(T.clean(r[2]))?.[i+4]??null;}));
 const target=grid.mode==='attendance'?{target:fillTarget(grid),nativeExamTerm:grid.context.nativeExamTerm??null}:fillTarget(grid);
 const term=grid.mode==='marks'?T.termKey(grid.context.term):(grid.context.nativeExamTerm||examTerm);
 if(!['first','second','third','final'].includes(term))fail('Select the verified term');
 const request={mode:grid.mode,examTerm:term,context:contextOf(grid),columns:grid.columns.map(({subject,label})=>({subject,label}))};
 const h={request,overwrite,sourceKind:'excel',workbookHash:workbookDigest(bytes),sourceHash:digest(fillSource(source)),targetHash:digest(target),planHash:digest(fillChanges(plan))};
 if(grid.mode==='attendance'){h.monthSelection=selection;h.months=attendancePeriods(grid,selection).months;}
 return {source,handoff:plan.changes.length?h:null,result:{mode:grid.mode,context:grid.context,columns:grid.columns,rows,originalRows:grid.rows,sourceValues,changes:plan.changes,matchedStudents:plan.students,loadVerified:true,sourceKind:'excel'}};
}
// Manual entry is a sparse, in-memory workbook, checked by the same Excel validator.
async function prepareManual({T,ExcelJS,grid,selection='',drafts,overwrite=false,...tools}){
 if(!grid?.loadVerified||grid.mode!=='marks')fail('Verified Marks Load required');
 if(!Array.isArray(drafts)||!drafts.length||drafts.length>15000)fail('Enter marks or absence first');
 const sample=sampleGrid(grid,selection),seen=new Set();
 const indexes=sample.columns.map(c=>grid.columns.findIndex(x=>eq([x.subject,x.label],[c.subject,c.label]))+4);
 sample.rows=sample.rows.map(r=>[...r.slice(0,4),...sample.columns.map(()=>'')]);
 for(const entry of drafts){
  if(!entry||!Number.isInteger(entry.row)||!Number.isInteger(entry.column)||entry.row<0||entry.row>=grid.rows.length)fail('Invalid draft cell');
  const {row,column,value}=entry,i=indexes.indexOf(column),key=row+':'+column;
  if(i<0||seen.has(key))fail('Draft outside selected subject or duplicate');
  seen.add(key);
  const cell=grid.cells[row][column],kind=T.componentKey(grid.columns[column-4].label);
  if(!cell||cell.readonly||cell.disabled||cell.unavailable||kind==='full')fail('Read-only IEMIS cell');
  if(kind==='absent'?typeof value!=='boolean':typeof value!=='string'||!/^\d+(?:\.\d+)?$/.test(value)||value.length>20)fail('Invalid draft value');
  sample.rows[row][i+4]=value;
 }
 const bytes=Buffer.from(await T.makeWorkbook(ExcelJS,sample,false));
 const data=await prepareExcel({T,ExcelJS,grid,selection,overwrite,bytes,...tools});
 return {...data,bytes};
}
module.exports={prepareManual,exportSample,prepareExcel,selectedColumns,workbookDigest,inspectXlsx};
