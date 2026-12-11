import {readFileSync} from 'node:fs';
import {attendancePeriods} from '../desktop-app/attendance-period.cjs';
import {mobileAssessmentPlan} from './mobile-assessment-plan.mjs';
export function buildMobileExcelSource(){
 const raw=readFileSync(new URL('../desktop-app/excel-workspace.cjs',import.meta.url),'utf8');
 const first=raw.indexOf('const contextKeys='),end=raw.indexOf('module.exports='),zipStart=raw.indexOf('async function inspectXlsx('),zipEnd=raw.indexOf('async function prepareExcel(');
 if(first<0||end<0||zipStart<0||zipEnd<0)throw Error('Desktop Excel boundary changed');
 let src=raw.slice(first,zipStart)+raw.slice(zipEnd,end);
 src=src.replace("const digest=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');","const digest=v=>hash(new TextEncoder().encode(JSON.stringify(v)));");
 src=src.replace("const workbookDigest=bytes=>createHash('sha256').update(bytes).digest('hex');","const workbookDigest=bytes=>hash(bytes);");
 src=src.replace("return Buffer.from(await T.makeWorkbook(ExcelJS,sampleGrid(grid,selection),blank));","return new Uint8Array(await T.makeWorkbook(ExcelJS,sampleGrid(grid,selection),blank));");
 // Native host validates ZIP sizes and members before handing bytes to the local parser.
 src=src.replace(' await inspectXlsx(bytes);','');
 src=src.replace("const plan=T.makePlan(source,grid,overwrite,{autoConvert:false,allowUnchanged:true});","const plan=mobileAssessmentPlan(T,source,grid,overwrite,{autoConvert:'labeled',allowUnchanged:true});");
 src=src.replace("workbookHash:workbookDigest(bytes),sourceHash:digest(fillSource(source)),targetHash:digest(target),planHash:digest(fillChanges(plan))","workbookHash:await workbookDigest(bytes),sourceHash:await digest(fillSource(source)),targetHash:await digest(target),planHash:await digest(fillChanges(plan))");
 if(src.includes('createHash')||src.includes('Buffer.from')||src.includes('inspectXlsx(bytes)'))throw Error('Native Excel source boundary');
 const hashes=readFileSync(new URL('./fill-handoff.mjs',import.meta.url),'utf8').replace(/^export /gm,'');
 return `(async function(options){
 const T=globalThis.SmssIemisTransfer,ExcelJS=globalThis.ExcelJS;
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 const attendancePeriods=${attendancePeriods.toString()},mobileAssessmentPlan=${mobileAssessmentPlan.toString()};
 ${hashes}
 ${src}
 const grid=options.grid,selection=grid.mode==='attendance'&&options.selection?(()=>{const all=attendancePeriods(grid);const i=grid.columns.findIndex(c=>c.label===options.selection);if(i<0)throw Error('Selected month not loaded');return all.options[i].value;})():options.selection||'';
 if(!grid?.loadVerified||!['marks','attendance'].includes(grid.mode)||!/^(?:20|21)\\d{2}$/.test(grid.context.year))throw Error('Verified IEMIS scope required');
 if(options.operation==='export'){
  const bytes=await exportSample({T,ExcelJS,grid,selection,blank:options.blank===true});
  if(bytes.length>524288)throw Error('XLSX exceeds mobile file limit');
  let binary='';for(let i=0;i<bytes.length;i+=8192)binary+=String.fromCharCode(...bytes.subarray(i,i+8192));
  return {base64:btoa(binary)};
 }
 if(options.operation!=='import'||typeof options.base64!=='string')throw Error('Invalid Excel operation');
 const bytes=Uint8Array.from(atob(options.base64),c=>c.charCodeAt(0));
 if(!bytes.length||bytes.length>524288)throw Error('XLSX size limit');
 const packet=await prepareExcel({T,ExcelJS,grid,selection,examTerm:options.term,overwrite:options.overwrite===true,bytes,fillTarget,fillSource,fillChanges});
 return packet;
 })`;
}
