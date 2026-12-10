// Build a native read-only reader from the exact reviewed extension package.
// No Chrome runtime, extension UI, form writers, network or credentials.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {inflateRawSync} from 'node:zlib';
import {observeMarkLoad} from './dom-load-observer.mjs';
const expected='2ce868cb7539883c004f7de568a1468df60938ead5f15acdf6e67bab437bc893';
const archivePath=new URL('../downloads/SMSS-IEMIS-V46-Inline-Preview-v1.7.0.zip',import.meta.url);
function members(archive){
 if(createHash('sha256').update(archive).digest('hex')!==expected)throw Error('Unreviewed extension archive');
 let end=archive.length-22;while(end>=0&&archive.readUInt32LE(end)!==0x06054b50)end--;
 if(end<0)throw Error('ZIP directory missing');
 let pos=archive.readUInt32LE(end+16);const result={};
 for(let i=0;i<archive.readUInt16LE(end+10);i++){
  if(archive.readUInt32LE(pos)!==0x02014b50)throw Error('ZIP entry invalid');
  const name=archive.subarray(pos+46,pos+46+archive.readUInt16LE(pos+28)).toString();
  const size=archive.readUInt32LE(pos+24),compressed=archive.readUInt32LE(pos+20),offset=archive.readUInt32LE(pos+42),method=archive.readUInt16LE(pos+10);
  pos+=46+archive.readUInt16LE(pos+28)+archive.readUInt16LE(pos+30)+archive.readUInt16LE(pos+32);
  if(!['iemis-importer/content.js','iemis-importer/transfer.js'].includes(name))continue;
  if(Object.hasOwn(result,name)||size>4*1024*1024||archive.readUInt32LE(offset)!==0x04034b50||![0,8].includes(method))throw Error('ZIP member invalid');
  const start=offset+30+archive.readUInt16LE(offset+26)+archive.readUInt16LE(offset+28);
  const bytes=archive.subarray(start,start+compressed);
  const raw=method===8?inflateRawSync(bytes,{maxOutputLength:4*1024*1024}):bytes;
  if(raw.length!==size)throw Error('ZIP member size mismatch');
  result[name]=raw.toString('utf8');
 }
 return result;
}
function between(text,start,end){
 const a=text.indexOf(start),b=text.indexOf(end,a+start.length);
 if(a<0||b<0)throw Error('Reviewed reader boundaries changed');
 return text.slice(a,b);
}
export function buildReaderSource(archive=readFileSync(archivePath)){
 const files=members(archive);
 const original=files['iemis-importer/content.js'],shared=files['iemis-importer/transfer.js'];
 if(!original||!shared)throw Error('Reader source missing');
 // Keep the original native parser, not the extension UI, message listeners,
 // detached editor construction or Fill/Save implementation.
 const basic=between(original,'  function currentContext()','  function nativeSubjectOptions(');
 const mode=between(original,'  function pageMode()','  function syncModeUI()');
 const special=between(original,'  function specialContext(','    const layout=document.createElement(')+"    return result;\n  }\n";
 const marks=between(original,'  function readForm()','    const layout = table.cloneNode(true);')+"    return {context, columns, rows, cells, route:location.pathname, mode:'marks'};\n  }\n";
 // Isolate shared transfer functions without assigning to window/globalThis.
 if(!shared.includes('})(globalThis);'))throw Error('Shared transfer wrapper changed');
 const scoped=shared.replace('})(globalThis);','})(scope);');
 return `(function(observation,allowSnapshot=false){
 'use strict';
 if(location.origin!=='https://emis.cehrd.gov.np'||window.top!==window)throw Error('Official top-level IEMIS page required');
 // The native host MUST independently observe a completed Load and the
 // exact selected context; a page-ready flag or manual checkbox is not proof.
 if(!observation||(observation.loadConfirmed!==true&&!(allowSnapshot===true&&observation.snapshotOnly===true))||observation.route!==location.pathname+location.search+location.hash||!observation.context)throw Error('Verified loaded form required');
 if([...document.querySelectorAll('input[type=password]')].some(e=>e.getBoundingClientRect().height))throw Error('Login page cannot be read');
 const scope={};
 ${scoped}
 const transfer=scope.SmssIemisTransfer;
 const loading=false,readingContext=JSON.stringify(Object.fromEntries(['schoolCode','year','className','term','section','nativeExamTerm'].filter(k=>Object.hasOwn(observation.context,k)).map(k=>[k,observation.context[k]])));
 const attendanceTableChanged=()=>false;
 ${basic}
 ${mode}
 ${special}
 ${marks}
 const g=readForm();
 if(g.localOnly||g.readOnly||!['marks','attendance','class5'].includes(g.mode))throw Error('IEMIS को सही प्रमाणित फाराम Load गर्नुहोस्।');
 const c=g.context,keys=['schoolCode','year','className','term','section'];
 if(JSON.stringify(c)!==readingContext||!keys.every(k=>typeof c[k]==='string'&&c[k].trim()&&!/UNVERIFIED/i.test(c[k]))||!/^\\d{5,20}$/.test(c.schoolCode)||c.year!=='2083'||!g.rows.length||g.rows.length>5000||!g.columns.length||g.columns.length>150)throw Error('School/Year/Class/Term/Section वा table मिलेन।');
 const data={mode:g.mode,context:Object.fromEntries(keys.map(k=>[k,c[k]])),columns:g.columns.map(({subject,label})=>({subject,label})),rows:g.rows,cells:g.cells.map(r=>r.map(({value,readonly,disabled,unavailable,max})=>({value,readonly:!!readonly,disabled:!!disabled,unavailable:!!unavailable,max:Number.isFinite(max)&&max>=0?max:null})))};
 if(c.nativeExamTerm)data.context.nativeExamTerm=c.nativeExamTerm;
 if(JSON.stringify(data).length>8*1024*1024)throw Error('Form size limit exceeded');
 return data;
 })`;
}

// Build the observer from the same exact archive and the same context parser.
// This is a factory for the trusted native host, not a script that installs
// itself on the live page. Only the known Marks form is supported here.
// Attendance/Class 5 require separately verified Load controls.
export function buildMarkObserverSource(archive=readFileSync(archivePath),{specialForms=false}={}){
 const files=members(archive);
 const original=files['iemis-importer/content.js'],shared=files['iemis-importer/transfer.js'];
 if(!original||!shared||!shared.includes('})(globalThis);'))throw Error('Observer source missing');
 const scoped=shared.replace('})(globalThis);','})(scope);');
 const context=between(original,'  function currentContext()','  function visibleControl(');
 const special=between(original,'  function specialContext(','  function readSpecialForm(');
 const mode=between(original,'  function pageMode()','  function syncModeUI()');
 return `(function(formFirst=false){
 'use strict';
 if(location.origin!=='https://emis.cehrd.gov.np'||window.top!==window)throw Error('Official top-level IEMIS page required');
 const scope={};
 ${scoped}
 const transfer=scope.SmssIemisTransfer;
 ${context}
 ${mode}
 const observe=${observeMarkLoad.toString()};
 ${special}
 const allowSpecial=${specialForms===true};
 const checkedContext=()=>{const mode=pageMode();if(mode==='marks')return currentContext();if(!allowSpecial)throw Error('Marks observation only');return specialContext(mode);};
 return observe(document,checkedContext,()=>location.pathname+location.search+location.hash,pageMode,{formFirst});
 })`;
}
