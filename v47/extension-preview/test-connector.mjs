// Exact derived bridge, synthetic Chrome APIs, no browser network or real records.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
const dir=process.argv[2],preview='https://smss-exam-portal-v47--v47-test-mkxgy83q.web.app',iemis='https://emis.cehrd.gov.np',old='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app',production='https://smss-exam-portal-v47.web.app';
const read=name=>readFileSync(join(dir,name),'utf8');
const manifest=JSON.parse(read('manifest.json'));
assert.deepEqual(manifest.host_permissions,[preview+'/*',iemis+'/*']);
assert.deepEqual(manifest.content_scripts.flatMap(s=>s.matches),[iemis+'/*',preview+'/*']);
assert.deepEqual(manifest.permissions.sort(),['scripting','storage']);
assert.equal(manifest.version,'1.7.0');
const content=read('content.js'),bridge=read('bridge.js'),relay=read('portal-relay.js');
assert.match(content,/value="v47">V47 Preview/);
assert.match(content,/id="apply" class="red" type="button" disabled hidden/);
assert.match(content,/\$\('apply'\)\.onclick = safe\(\(\) => \{throw Error/);
for(const s of [content,bridge,relay]){assert.ok(!s.includes(old));assert.ok(!s.includes(production));}
let listener,tabs=[{id:2,url:preview+'/'}],reads=0,opened=0,storage={},providerMode='valid';
const request={mode:'marks',examTerm:'first',context:{schoolCode:'999999999',year:'2083',className:'6',term:'First Term',section:'All'},columns:[{subject:'Nepali',label:'Participation(4)'}]};
const provider=async r=>{reads++;assert.equal(r.context.schoolCode,request.context.schoolCode);assert.equal(r.context.year,'2083');assert.equal(r.columns[0].label,'Participation(4)');assert.equal(Object.hasOwn(r,'credentials'),false);return {format:'SMSS-IEMIS-DIRECT-1',mode:r.mode,examTerm:r.examTerm,savedOnly:providerMode==='valid',grid:{context:r.context,columns:r.columns,rows:[['1','Synthetic','001','001','0']]}}};
const sandbox={URL,Date,setTimeout,clearTimeout,crypto:globalThis.crypto,location:{origin:preview},window:{__SMSS_IEMIS_READ_SAVED_V1__:provider},chrome:{
 runtime:{onMessage:{addListener:f=>listener=f},getManifest:()=>manifest},
 storage:{session:{get:async()=>storage,set:async v=>{storage=v}}},
 tabs:{query:async({url})=>{assert.equal(url,preview+'/*');return tabs},create:async()=>{opened++;return {id:3}},onRemoved:{addListener:()=>{}},update:async()=>{}},
 scripting:{executeScript:async({target,world,func,args})=>{assert.equal(target.tabId,2);assert.equal(world,'MAIN');assert.equal(args[0],preview);return [{result:await func(...args)}]}}
}};
vm.runInNewContext(bridge,sandbox,{filename:'V47-preview-bridge.js'});
const send=(message,url=iemis+'/result-processing/result-entry')=>new Promise(resolve=>{assert.equal(listener(message,{tab:{id:1},frameId:0,url},resolve),true);});
const direct={type:'smss-direct',version:'v47',request:{...request,credentials:'must not be forwarded'}};
const good=await send(direct);assert.equal(good.ok,true);assert.equal(good.data.savedOnly,true);assert.equal(reads,1);
for(const [msg,url] of [[{...direct,version:'v46'},iemis+'/'],[direct,old+'/'],[direct,production+'/'],[direct,'https://unrelated.invalid/'],[{...direct,request:{...request,context:{...request.context,schoolCode:'invalid'}}},iemis+'/']]){
 assert.equal((await send(msg,url)).ok,false);assert.equal(reads,1);
}
tabs=[{id:2,url:preview+'/'},{id:4,url:preview+'/'}];assert.equal((await send(direct)).ok,false);assert.equal(reads,1);
tabs=[{id:2,url:preview+'/'}];providerMode='invalid';assert.equal((await send(direct)).ok,false);assert.equal(reads,2);
sandbox.window={};assert.equal((await send(direct)).ok,false);assert.equal(reads,2);
sandbox.window={__SMSS_IEMIS_READ_SAVED_V1__:provider};sandbox.location.origin=production;assert.equal((await send(direct)).ok,false);assert.equal(reads,2);
assert.equal(opened,0);assert.deepEqual(storage,{});
console.log('PASS exact V47 preview connector scope, direct provider, version, wrong-origin, multi-tab, invalid response, missing provider, no real network and disabled Fill');
