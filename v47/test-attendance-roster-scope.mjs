import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
const src=readFileSync(new URL('./attendance-console.mjs',import.meta.url),'utf8');
const start=src.indexOf('async function showRoster('),end=src.indexOf('\nfunction resetRoster()',start);
assert.ok(start>=0&&end>start);
function fixture(){
 const actor={uid:'admin1',schoolId:'12345',role:'school_admin',active:true};
 const controls={schoolClass:{value:'9'},rosterNext:{disabled:false},teacherBulkArea:{hidden:true}};
 let resolve,reject;
 const request=new Promise((a,b)=>{resolve=a;reject=b});
 const state={rendered:0,active:true,calls:[],messages:[]};
 const ctx=createContext({actor,schoolId:actor.schoolId,auth:{currentUser:{uid:actor.uid}},db:{},api:{},store:{},rosterEpoch:1,rosterBusy:false,dailyAllowed:true,savingAttendance:false,rosterCursor:{id:'old'},rosterStudents:[{id:'old'}],rosterSelections:new Map([['old','true']]),teacherDuty:null,
 active:()=>state.active,$:id=>{assert.ok(controls[id],id);return controls[id]},canSelectRoster:()=>true,isActiveEnrolledStudent:s=>s.active!==false,
 loadClassRoster:async args=>{state.calls.push(args);return request},renderRoster:()=>state.rendered++,status:s=>state.messages.push(s),neError:e=>e.message});
 runInContext(src.slice(start,end)+';globalThis.showRoster=showRoster',ctx);
 return {ctx,controls,state,resolve,reject,run:()=>ctx.showRoster(false)};
}
{
 const f=fixture(),p=f.run();assert.equal(f.state.calls[0].schoolClass,'9');assert.equal(f.state.calls[0].schoolId,'12345');
 f.resolve({students:[{id:'new',active:true}],cursor:{id:'new'},hasMore:false});await p;
 assert.equal(f.ctx.rosterStudents.map(s=>s.id).join(','),'old,new');assert.equal(f.controls.rosterNext.disabled,true);assert.equal(f.ctx.rosterBusy,false);
}
for(const change of [f=>f.controls.schoolClass.value='10',f=>f.ctx.schoolId='99999',f=>f.ctx.actor={...f.ctx.actor}]){
 const f=fixture(),p=f.run();change(f);f.resolve({students:[{id:'wrong'}],cursor:{id:'wrong'},hasMore:true});await p;
 assert.equal(f.ctx.rosterStudents.length,0);assert.equal(f.ctx.rosterCursor,null);assert.equal(f.ctx.rosterSelections.size,0);assert.equal(f.controls.rosterNext.disabled,true);
}
{
 const f=fixture(),p=f.run();f.reject(Error('Network'));await p;
 assert.equal(f.ctx.rosterCursor,null);assert.equal(f.ctx.rosterStudents.length,0);assert.equal(f.controls.rosterNext.disabled,true);
}
{
 const f=fixture(),p=f.run();f.state.active=false;f.resolve({students:[{id:'wrong'}],hasMore:true});await p;
 assert.equal(f.state.rendered,0);assert.equal(f.state.messages.length,0);
}
{
 const f=fixture(),p=f.run();f.ctx.rosterEpoch++;f.ctx.rosterStudents=[{id:'current'}];f.resolve({students:[{id:'wrong'}],hasMore:true});await p;
 assert.equal(f.ctx.rosterStudents[0].id,'current');assert.equal(f.state.rendered,0);
}
{
 const f=fixture();f.ctx.dailyAllowed=false;await f.run();
 assert.equal(f.state.calls.length,0,'Subject-only teacher cannot load daily roster');
 assert.equal(f.state.rendered,0);
}
console.log('PASS attendance roster scope, stale class/school/session, disposed route, daily duty and pagination error reset');
