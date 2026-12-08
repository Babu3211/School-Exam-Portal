import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,mkdirSync,writeFileSync,rmSync} from 'node:fs';
import {inflateRawSync} from 'node:zlib';
import {execFileSync} from 'node:child_process';
import {join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {JSDOM} from 'jsdom';
import '../iemis-importer/vendor/exceljs.min.js';
import '../iemis-importer/transfer.js';
import {validateTarget,mountInlineImporter} from '../iemis-inline-importer.js';
const T=globalThis.SmssIemisTransfer;
const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
assert.match(html,/data-page="iemis-importer"/);
assert.match(html,/if\(page==="iemis-importer"\)return !!auth.currentUser&&isAdmin\(\)&&currentUserRole\?\.active===true/);
const context={schoolCode:'999990001',year:'2083',className:'6',term:'First Term',section:'All'};
const columns=[{subject:'English',label:'Participation(10)'}];
const rows=[['1','Synthetic Student','123','S1','']];
const cells=rows.map(r=>r.map((value,i)=>({value,readonly:i<4,disabled:false,unavailable:false,max:i===4?10:null})));
const grid={mode:'marks',context,columns,rows,cells};
assert.equal(validateTarget(T,grid).columns[0].index,4);
for(const bad of [{...grid,context:{...context,schoolCode:'UNVERIFIED'}},{...grid,cells:[]},{...grid,rows:[['1','Synthetic','','','']]},{...grid,columns:[...columns,...columns]}])assert.throws(()=>validateTarget(T,bad));
const blocked=structuredClone(grid);blocked.cells[0][4].disabled=true;assert.equal(validateTarget(T,blocked).cells[0][4].readonly,true);
const markup=html.match(/^if\(p==="iemis-importer"\)h=head\(.*?\)\+(".*");$/m)[1];
const dom=new JSDOM(JSON.parse(markup),{url:'https://example.test'});
globalThis.document=dom.window.document;globalThis.location=dom.window.location;
const root=document.getElementById('inlineIemisRoot');
const archive=readFileSync(new URL('../'+root.querySelector('a[download]').getAttribute('href'),import.meta.url));
assert.equal(createHash('sha256').update(archive).digest('hex'),'2ce868cb7539883c004f7de568a1468df60938ead5f15acdf6e67bab437bc893');
const get=id=>root.querySelector('[data-import="'+id+'"]');
let nativeGrid=grid;
const actions=[];
const bridge={listener:null,addEventListener(t,f){this.listener=f},removeEventListener(){this.listener=null},postMessage(d,o){assert.equal(o,location.origin);actions.push(d.action);assert(['open','read'].includes(d.action));queueMicrotask(()=>this.listener?.({source:this,origin:o,data:{type:'smss-v46-inline-response',nonce:d.nonce,action:d.action,ok:true,importerVersion:'1.7.0',...(d.action==='open'?{state:'opened'}:{grid:structuredClone(nativeGrid)})}}));}};
let active=true,user={id:'admin'},readCount=0,scopeCount=0;
const savedMarks={context,columns:[{...columns[0],index:4}],rows:[['1','Synthetic Student','123','S1','8']]};
let saved=savedMarks,expectedTerm='first';
let copied='';
Object.defineProperty(globalThis,'navigator',{configurable:true,value:{clipboard:{writeText:async text=>{copied=text}}}});
const dispose=mountInlineImporter(root,{T,bridge,authorized:()=>active,session:()=>user,verifyScope:async c=>{scopeCount++;assert.deepEqual(c,nativeGrid.context)},readSaved:async q=>{readCount++;assert.equal(q.examTerm,expectedTerm);return {format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:nativeGrid.mode,examTerm:q.examTerm,grid:saved}},excel:async()=>globalThis.ExcelJS});
assert.equal(get('fetch').disabled,true);assert.equal(get('fill').disabled,true);
await get('connect').onclick();assert.equal(actions[0],'open');assert.match(get('status').textContent,/Connection: opened/);assert.equal(get('fetch').disabled,true);assert.equal(get('fill').disabled,true);
await get('read').onclick();assert.equal(scopeCount,1);assert.equal(get('fetch').disabled,false);
await get('fetch').onclick();assert.equal(readCount,1);assert.match(get('grid').textContent,/8/);
await get('preview').onclick();assert.match(get('status').textContent,/Preview सफल/);assert.equal(get('fill').disabled,true);
get('replace').checked=true;get('replace').onchange();assert.match(get('status').textContent,/पुनः Preview/);
get('paste').value='invalid';await get('pasteuse').onclick();assert.equal(get('preview').disabled,true);assert.equal(get('export').disabled,true);assert.equal(get('copy').disabled,true);assert.equal(get('grid').querySelector('tbody tr').lastElementChild.textContent,'');
await get('fetch').onclick();assert.equal(readCount,3);assert.equal(get('preview').disabled,false);
await get('preview').onclick();assert.match(get('status').textContent,/Preview सफल/);
await get('clear').onclick();assert.equal(get('grid').textContent,'');assert.equal(get('fetch').disabled,true);
await get('read').onclick();
await get('fetch').onclick();
await get('preview').onclick();
const beforeTrial=JSON.stringify(nativeGrid);
await get('trial').onclick();
assert.match(get('status').textContent,/Test Fill पूरा भयो/);
assert.equal(JSON.stringify(nativeGrid),beforeTrial);
assert.equal(get('trial').disabled,true);
await get('preview').onclick();
nativeGrid=structuredClone(grid);nativeGrid.cells[0][4].value=nativeGrid.rows[0][4]='9';
await get('trial').onclick();assert.match(get('status').textContent,/फाराम फेरियो/);assert.equal(get('export').disabled,true);
assert.equal(nativeGrid.rows[0][4],'9');

// The exact V1.7.0 special-form descriptors leave four identity values empty.
function specialGrid(mode,term,cols,values){
 const ctx={...context,className:'5',term,...(mode==='attendance'?{nativeExamTerm:'second'}:{})};
 const rows=[['1','Synthetic Student','123','S1',...values]];
 const cells=rows.map(row=>row.map((value,i)=>({value:i<4?'':value,readonly:i<4||T.componentKey(cols[i-4]?.label)==='full',disabled:false,unavailable:false,max:i>=4?T.maximum(cols[i-4].label):null})));
 return {mode,context:ctx,columns:cols,rows,cells};
}
for(const [mode,term,cols,values,incoming,expected] of [
 ['attendance','Attendance / Asar',[{subject:'Attendance',label:'Asar Attendance (30)'}],[''],['0'],'second'],
 ['class5','Class 5 Final / Final Term',['No. Of Learning Achievement','Full Marks','Obtained Learning Achievement'].map(label=>({subject:'English',label})),['','',''],['4','16','12'],'final'],
]){
 nativeGrid=specialGrid(mode,term,cols,values);expectedTerm=expected;
 const original=JSON.stringify(nativeGrid);
 const normalized=validateTarget(T,nativeGrid);assert.equal(normalized.cells[0][1].value,'Synthetic Student');
 const bad=structuredClone(nativeGrid);bad.cells[0][1].readonly=false;assert.throws(()=>validateTarget(T,bad));
 saved={context:nativeGrid.context,columns:cols.map((c,i)=>({...c,index:i+4})),rows:[[...nativeGrid.rows[0].slice(0,4),...incoming]]};
 await get('read').onclick();await get('fetch').onclick();await get('preview').onclick();
 assert.match(get('status').textContent,/Preview सफल/);
 await get('trial').onclick();assert.match(get('status').textContent,/Test Fill पूरा/);
 await get('copy').onclick();get('paste').value=copied;await get('pasteuse').onclick();await get('preview').onclick();
 assert.match(get('status').textContent,/Preview सफल/);
 const bytes=await T.makeWorkbook(globalThis.ExcelJS,saved);
 Object.defineProperty(get('file'),'files',{configurable:true,value:[{name:'fixture.xlsx',size:bytes.byteLength,arrayBuffer:async()=>bytes}]});
 await get('file').onchange();await get('preview').onclick();assert.match(get('status').textContent,/Preview सफल/);
 if(mode==='class5')assert.equal(get('grid').querySelector('tbody tr').cells[5].textContent,'16');
 assert.equal(JSON.stringify(nativeGrid),original);
}
nativeGrid=structuredClone(grid);expectedTerm='first';
nativeGrid.columns.push({subject:'Mathematics',label:'Participation(20)'});
nativeGrid.rows[0].push('');nativeGrid.cells[0].push({...nativeGrid.cells[0][4],max:20});
saved={context,columns:[{subject:'Mathematics',label:'Participation(10)',index:4},{subject:'English',label:'Participation(10)',index:5}],rows:[['1','Synthetic Student','123','S1',4,8]]};
await get('read').onclick();await get('fetch').onclick();await get('copy').onclick();
get('paste').value=copied;await get('pasteuse').onclick();await get('preview').onclick();
assert.match(get('status').textContent,/Preview सफल/);
assert.deepEqual([...get('grid').querySelectorAll('table:first-child tbody tr td')].slice(4).map(c=>c.textContent),['8','8']);
assert.match(get('grid').querySelector('table:nth-child(2)').textContent,/4 \/ 108 \/ 20/);
get('paste').value=copied.replace('999990001','999990002');await get('pasteuse').onclick();
assert.equal(get('trial').disabled,true);assert.equal(get('export').disabled,true);
assert(actions.length>8);
// A fetched source is an immutable snapshot; a later saved-mark edit must
// invalidate both the preview and all export paths. Imported workbooks remain explicit offline drafts.
 nativeGrid=structuredClone(grid);saved=structuredClone(savedMarks);expectedTerm='first';
 await get('read').onclick();await get('fetch').onclick();await get('preview').onclick();
 saved.rows[0][4]='7';await get('trial').onclick();assert.match(get('status').textContent,/पुनः Fetch/);assert(get('export').disabled&&get('trial').disabled);assert.equal(nativeGrid.rows[0][4],'');
 await get('fetch').onclick();saved.rows[0][4]='6';const previousCopy=copied;await get('copy').onclick();assert.equal(copied,previousCopy);assert(get('export').disabled);
 await get('fetch').onclick();saved.rows[0][4]='5';await get('export').onclick();assert.match(get('status').textContent,/पुनः Fetch/);assert(get('export').disabled);
 await get('fetch').onclick();saved.rows[0][4]='4';await get('preview').onclick();assert.match(get('status').textContent,/पुनः Fetch/);assert(get('trial').disabled);
 console.log('PASS: desktop saved-mark freshness before Preview, Test Fill, Copy and Excel; stale source discarded without writing to IEMIS.');
 const beforeLogout=scopeCount;
active=false;await get('read').onclick();assert.equal(scopeCount,beforeLogout);
dispose();assert.equal(root.children.length,0);
console.log('PASS: V1.7.0 inline marks, attendance, Class 5, identity placeholders, clipboard, XLSX, score scales, changed form rejection and read-only One Click Fill rehearsal.');

// Packaged extension bridge regression: test the actual downloadable ZIP,
// not the legacy source manifest or a mock of the entire extension.
const packageDir=mkdtempSync(fileURLToPath(new URL('../.iemis-package-ci-',import.meta.url)));
try {
 let end=archive.length-22;
 while(end>=0&&archive.readUInt32LE(end)!==0x06054b50)end--;
 assert(end>=0,'ZIP end record missing');
 let pos=archive.readUInt32LE(end+16);
 const names=new Set();
 for(let i=0;i<archive.readUInt16LE(end+10);i++){
  assert.equal(archive.readUInt32LE(pos),0x02014b50);
  const nameLength=archive.readUInt16LE(pos+28);
  const name=archive.subarray(pos+46,pos+46+nameLength).toString('utf8');
  const compressedSize=archive.readUInt32LE(pos+20);
  const size=archive.readUInt32LE(pos+24);
  const method=archive.readUInt16LE(pos+10);
  const offset=archive.readUInt32LE(pos+42);
  pos+=46+nameLength+archive.readUInt16LE(pos+30)+archive.readUInt16LE(pos+32);
  assert.match(name,/^(iemis-importer|portal-integration|tests)\/|^VERIFICATION\.md$/);
  assert(!name.includes('..')&&!name.includes('\\')&&!name.startsWith('/'));
  assert(!names.has(name),'Duplicate ZIP member');names.add(name);
  if(name.endsWith('/'))continue;
  assert(size<=4*1024*1024,'Oversized ZIP member');
  assert.equal(archive.readUInt32LE(offset),0x04034b50);
  const start=offset+30+archive.readUInt16LE(offset+26)+archive.readUInt16LE(offset+28);
  const compressed=archive.subarray(start,start+compressedSize);
  assert([0,8].includes(method),'Unsupported ZIP compression');
  const data=method===8?inflateRawSync(compressed,{maxOutputLength:4*1024*1024}):compressed;
  assert.equal(data.length,size);
  const dest=join(packageDir,name);mkdirSync(dirname(dest),{recursive:true});writeFileSync(dest,data);
 }
 const manifest=JSON.parse(readFileSync(join(packageDir,'iemis-importer/manifest.json'),'utf8'));
 const preview='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app/*';
 const iemis='https://emis.cehrd.gov.np/*';
 assert.equal(manifest.version,'1.7.0');
 assert.equal(manifest.manifest_version,3);
 assert.deepEqual([...manifest.host_permissions].sort(),[preview,iemis].sort());
 assert.deepEqual([...manifest.permissions].sort(),['scripting','storage']);
 assert.equal(manifest.background.service_worker,'bridge.js');
 assert(manifest.content_scripts.some(s=>s.matches.length===1&&s.matches[0]===preview&&s.js.includes('portal-relay.js')));
 assert(manifest.content_scripts.some(s=>s.matches.length===1&&s.matches[0]===iemis&&s.js.includes('content.js')));
 for(const test of ['connect-preview.cjs','inline-read.cjs']){
  const testPath=join(packageDir,'tests',test);
  assert(names.has('tests/'+test),'Missing packaged test '+test);
  execFileSync(process.execPath,[testPath],{cwd:packageDir,stdio:'inherit',timeout:30000});
 }
 console.log('PASS: exact downloadable V1.7.0 extension manifest, preview-only origins, packaged Connect and Inline Read tests.');
} finally {rmSync(packageDir,{recursive:true,force:true});}
