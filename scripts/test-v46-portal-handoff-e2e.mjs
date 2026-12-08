import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {JSDOM} from 'jsdom';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import '../iemis-importer/transfer.js';
import {mountInlineImporter} from '../iemis-inline-importer.js';
import {fillDigest,fillTarget,fillSource,fillChanges} from '../mobile-iemis-connector/fill-handoff.mjs';
const T=globalThis.SmssIemisTransfer;
const origin='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app';
const ctx={schoolCode:'999990001',year:'2083',className:'6',term:'First Term',section:'All'};
const columns=[{subject:'English',label:'Participation(10)'}],rows=[['1','Fictional Student','123','S1','']];
const native={mode:'marks',context:ctx,columns,rows,cells:rows.map(r=>r.map((value,i)=>({value,readonly:i<4,disabled:false,unavailable:false,max:i===4?10:null})))};
const initial={context:ctx,columns:[{...columns[0],index:4}],rows:[['1','Fictional Student','123','S1','8']]};
let saved=structuredClone(initial),version='1.7.1',active=true,stageCalls=0,handoff;
const html=readFileSync('index.html','utf8'),markup=html.match(/^if\(p==="iemis-importer"\)h=head\(.*?\)\+(".*");$/m)[1];
const dom=new JSDOM(JSON.parse(markup),{url:origin});
globalThis.document=dom.window.document;globalThis.location=dom.window.location;
const root=document.getElementById('inlineIemisRoot'),get=id=>root.querySelector('[data-import="'+id+'"]');
const response=()=>({format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:'marks',examTerm:'first',grid:structuredClone(saved)});
const bridge={listener:null,addEventListener(t,f){this.listener=f},removeEventListener(){this.listener=null},postMessage(d,o){
 assert.equal(o,origin);
 if(d.action==='stage'){stageCalls++;handoff=structuredClone(d.handoff);}
 queueMicrotask(()=>this.listener?.({source:this,origin:o,data:{type:'smss-v46-inline-response',nonce:d.nonce,action:d.action,ok:true,importerVersion:version,...(d.action==='read'?{grid:structuredClone(native)}:{staged:true})}}));
}};
const user={id:'admin'};
const dispose=mountInlineImporter(root,{T,bridge,authorized:()=>active,session:()=>user,verifyScope:async()=>{},readSaved:async()=>response()});
async function preview(){await get('read').onclick();await get('fetch').onclick();await get('preview').onclick();}
assert(get('handoff').disabled);
await preview();assert(!get('handoff').disabled);assert(get('fill').disabled);
await get('handoff').onclick();assert.equal(stageCalls,1);assert.match(get('status').textContent,/Draft/);
assert.equal(handoff.sourceHash,await fillDigest(fillSource(saved)));assert.equal(handoff.targetHash,await fillDigest(fillTarget(native)));assert.equal(handoff.planHash,await fillDigest(fillChanges(T.makePlan(saved,native,false,{autoConvert:'labeled',allowUnchanged:true}))));
assert(!JSON.stringify(handoff).includes('Fictional Student'));
await preview();saved.rows[0][4]='7';await get('handoff').onclick();assert.equal(stageCalls,1);assert(get('handoff').disabled);
saved=structuredClone(initial);version='1.7.0';await preview();assert(get('handoff').disabled);
version='1.7.1';await preview();active=false;await get('handoff').onclick();assert.equal(stageCalls,1);dispose();
console.log('PASS: actual Portal handoff button, V1.7.0 compatibility, changed saved source and logout rejection.');
// Exercise the assembled service worker, not the legacy repository extension.
const dir=process.argv[2];assert(dir);
const code=readFileSync(dir+'/iemis-importer/bridge.js','utf8');
let handler,tabCount=1,deliveries=0,fetches=0,focuses=0,providerOk=true;
const chrome={runtime:{onMessage:{addListener(f){handler=f}},getManifest:()=>({version:'1.7.1'})},storage:{session:{get:async()=>({}),set:async()=>{}}},tabs:{query:async()=>Array.from({length:tabCount},(_,i)=>({id:20+i,url:'https://emis.cehrd.gov.np/result-processing/result-entry'})),sendMessage:async(id,msg)=>{assert.equal(id,20);assert.equal(msg.type,'smss-inline-native-stage');assert.equal(msg.handoff.sourceHash,handoff.sourceHash);deliveries++;return {ok:true,staged:true}},update:async()=>{focuses++},onRemoved:{addListener(){}}},scripting:{executeScript:async q=>{assert.equal(q.target.tabId,10);assert.equal(q.args[0],origin);fetches++;return [{result:providerOk?{ok:true,data:response()}:{ok:false}}]}}};
vm.runInNewContext(code,{chrome,URL,TextEncoder,Uint8Array,crypto:webcrypto,console,setTimeout,clearTimeout});
function send(msg,sender={tab:{id:10},frameId:0,url:origin+'/'}){
 return new Promise(resolve=>{if(handler(msg,sender,resolve)!==true)resolve({ok:false});});
}
const msg={type:'smss-v46-inline-stage',handoff};
assert.equal((await send(msg)).ok,true);assert.equal(deliveries,1);assert.equal(focuses,1);
saved.rows[0][4]='6';assert.equal((await send(msg)).ok,false);assert.equal(deliveries,1);
saved=structuredClone(initial);providerOk=false;assert.equal((await send(msg)).ok,false);assert.equal(deliveries,1);
providerOk=true;tabCount=2;const before=fetches;assert.equal((await send(msg)).ok,false);assert.equal(fetches,before);
tabCount=1;assert.equal((await send(msg,{tab:{id:10},frameId:1,url:origin+'/'})).ok,false);
assert.equal((await send(msg,{tab:{id:10},frameId:0,url:'https://other.example/'})).ok,false);assert.equal(deliveries,1);
console.log('PASS: assembled extension service worker handoff, authenticated sender binding, stale source, failed login, multiple tabs, cross-origin and iframe rejection.');
