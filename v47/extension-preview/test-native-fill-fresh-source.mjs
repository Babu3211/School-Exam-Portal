// Execute the actual generated V1.7.1 Fetch and Fill handlers in isolation.
// The real native control core is independently covered by fictional-control tests.
// No browser network, Firebase, actual marks or native form submission.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
const code=readFileSync(join(process.argv[2],'content.js'),'utf8');
function slice(start,end){
 const a=code.indexOf(start),b=code.indexOf(end,a);
 assert.ok(a>=0&&b>a,'Expected generated handler anchors');
 return code.slice(a,b);
}
const binding=slice('  let syncRequest=null;','  function cancelSync()');
const fetchHandler=slice("  $('smss-fetch').onclick=safe(async()=>{",'  // Read native form only.');
const fillHandler=slice("  $('apply').onclick = safe(async () => {","  $('reset-position').onclick");
assert.match(code,/const eligible=.*reviewCurrent\(\)/);
assert.match(code,/function startDraft\(\) \{\s*directReview=null;/);
assert.match(code,/function forgetForm\(\) \{\s*directReview=null;/);
function fixture(){
 const context={schoolCode:'999999999',year:'2083',className:'6',term:'First Term',section:'All'};
 const columns=[{subject:'Nepali',label:'Participation(4)',index:4}];
 const row=['1','Synthetic Student','000123','001',''];
 const grid={mode:'marks',context,columns,rows:[row]};
 let source=structuredClone({context,columns,rows:[['1','Synthetic Student','000123','001','3']]});
 let calls=0,applied=0,lastError='',beforeResponse=null,loggedIn=true,confirmed=true;
 const controls=new Map();
 const $=id=>{if(!controls.has(id))controls.set(id,{value:id==='smss-version'?'v47':'',checked:false,disabled:false,hidden:false});return controls.get(id)};
 const env={structuredClone,$,grid,sourceVersion:JSON.stringify(grid),revision:0,applying:false,plan:null,file:{context,columns,rows:[row]},conversionAudit:[],
  readForm:()=>env.grid,fingerprint:JSON.stringify,pageMode:()=>env.grid.mode,
  transfer:{termKey:()=> 'first',normalizeContext:c=>['schoolCode','year','className','term','section'].map(k=>c[k]),makePlan:()=>{}},
  readLoadedForm:g=>{env.grid=g;env.sourceVersion=JSON.stringify(g);env.revision++},
  stage:g=>{env.file=structuredClone(g);env.revision++},resetPlan:()=>{env.plan=null},
  message:()=>{},window:{confirm:()=>confirmed},requestAnimationFrame:f=>f(),
  chrome:{runtime:{sendMessage:async msg=>{assert.equal(msg.type,'smss-direct');assert.equal(msg.version,'v47');calls++;
   assert.equal(msg.request.context.schoolCode,context.schoolCode);
   if(beforeResponse)beforeResponse();
   if(!loggedIn)return {ok:false,error:'Login expired'};
   return {ok:true,data:{format:'SMSS-IEMIS-DIRECT-1',savedOnly:true,mode:'marks',examTerm:'first',grid:structuredClone(source)}};
  }}},
  applyReviewedNativeMarks:async args=>{assert.equal(args.stillCurrent(),true);assert.equal(args.source.rows[0][4],'3');applied++;return {changes:1};},
  safe:action=>async()=>{try{await action()}catch(e){lastError=e.message;env.resetPlan()}},
  setValue:()=>{throw Error('Native writes are mocked in this test')}
 };
 vm.createContext(env);
 vm.runInContext(binding+'\nfunction cancelSync(){syncRequest=null;}\n'+fetchHandler+'\n'+fillHandler,env);
 return {env,$,fetch:async()=>{await $('smss-fetch').onclick();assert.equal(lastError,'');assert.ok(vm.runInContext('reviewCurrent()',env));env.plan={students:1,changes:[{row:0,column:4,value:3}]};},fill:async()=>$('apply').onclick(),changeSource:()=>{source.rows[0][4]='2'},logout:()=>{loggedIn=false},cancel:()=>{confirmed=false},during:fn=>{beforeResponse=fn},stats:()=>({calls,applied,lastError})};
}
let f=fixture();await f.fetch();await f.fill();assert.deepEqual(f.stats(),{calls:2,applied:1,lastError:''});await f.fill();assert.equal(f.stats().applied,1);
f=fixture();await f.fetch();f.changeSource();await f.fill();assert.equal(f.stats().calls,2);assert.equal(f.stats().applied,0);assert.match(f.stats().lastError,/Login फेरियो/);
f=fixture();await f.fetch();f.logout();await f.fill();assert.equal(f.stats().applied,0);assert.match(f.stats().lastError,/Login फेरियो/);
f=fixture();await f.fetch();f.env.file.rows[0][4]='1';await f.fill();assert.equal(f.stats().calls,1);assert.equal(f.stats().applied,0);
f=fixture();await f.fetch();f.during(()=>{f.env.grid.context.term='Second Term'});await f.fill();assert.equal(f.stats().applied,0);assert.match(f.stats().lastError,/draft फेरियो/);
f=fixture();await f.fetch();f.during(()=>{f.$('replace').checked=true});await f.fill();assert.equal(f.stats().applied,0);
f=fixture();await f.fetch();f.cancel();await f.fill();assert.deepEqual(f.stats(),{calls:1,applied:0,lastError:''});
f=fixture();f.env.plan={students:1,changes:[{}]};await f.fill();assert.equal(f.stats().calls,0);assert.equal(f.stats().applied,0);
console.log('PASS generated QA Fetch/Fill handlers: exact source re-fetch, changed marks/logout, local draft edit, concurrent scope/replace change, cancelled confirmation, no unbound Fill or replay');
