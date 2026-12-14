import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createContext,runInContext} from 'node:vm';
import {verifySchoolSession} from './verified-school-session.mjs';
import {neError} from './nepali-feedback.mjs';

const source=readFileSync(new URL('./report-preview-console.mjs',import.meta.url),'utf8');
const begin=source.indexOf('async function withVerifiedReportSnapshot(');
const end=source.indexOf("\nconst onVisibility=",begin);
assert.ok(begin>=0&&end>begin,'Report access guard must exist');
const guard=source.slice(begin,end);
const session={schoolId:'12345',verifiedUid:'admin123'};
function fixture(){
 const messages=[],state={cleared:0,reads:0,rendered:0,valid:true,expire:false,schoolActive:true,role:'viewer',schoolId:'12345'};
 const auth={currentUser:{uid:'admin123'}},controls={primaryAnnualReportArea:{hidden:true},primaryAnnualReportOpen:{disabled:true}};
 const context=createContext({
  $:id=>{assert.ok(controls[id],'Unexpected control '+id);return controls[id]},reportRows:session,busy:false,loggingOut:false,auth,authSdk:{},db:{},
  firestoreApi:{doc:(_db,...segments)=>segments.join('/'),getDocFromServer:async path=>{
   state.reads++;
   if(!state.valid)throw Error('Membership revoked');
   if(path==='schools/12345')return {exists:()=>true,data:()=>({id:state.schoolId,active:state.schoolActive})};
   if(path==='schools/12345/members/admin123')return {exists:()=>true,data:()=>({uid:'admin123',schoolId:state.schoolId,role:state.role,active:state.valid})};
   throw Error('Unexpected Firestore path: '+path);
  }},
  epoch:1,active:()=>state.mounted!==false,expectedRole:null,
  enforceSchoolIdle:async()=>!state.expire,
  verifySchoolSession,neError,
  currentSession:(attempt,uid)=>state.mounted!==false&&attempt===1&&auth.currentUser?.uid===uid,
  clear:()=>{state.cleared++;context.reportRows=null;context.epoch++},
  status:message=>messages.push(message),
  Error,
 });
 runInContext('let verifyingReport=false; '+guard+'; globalThis.runReportGuard=withVerifiedReportSnapshot',context);
 return {state,auth,context,messages,controls,run:callback=>context.runReportGuard(callback)};
}
{
 const test=fixture();
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,1);
 assert.equal(test.state.reads,2);
 assert.equal(test.state.cleared,0);assert.equal(test.controls.primaryAnnualReportArea.hidden,true);assert.equal(test.controls.primaryAnnualReportOpen.disabled,true);
 test.state.role='school_admin';await test.run((rows,s)=>{assert.equal(s.role,'school_admin');assert.equal(rows.schoolId,'12345')});assert.equal(test.controls.primaryAnnualReportArea.hidden,false);assert.equal(test.controls.primaryAnnualReportOpen.disabled,false);
 test.state.role='viewer';await test.run(()=>{});assert.equal(test.controls.primaryAnnualReportArea.hidden,true);assert.equal(test.controls.primaryAnnualReportOpen.disabled,true);
}
{
 const test=fixture();test.state.valid=false;
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,0);
 assert.equal(test.state.cleared,1);
 assert.match(test.messages[0],/फेरि Login/);
 assert.match(test.messages[0],/अनुरोध पूरा भएन/);
 assert.doesNotMatch(test.messages[0],/Membership revoked/);
}
{
 const test=fixture();test.state.expire=true;
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,0);
 assert.equal(test.state.cleared,1);
 assert.equal(test.state.reads,0);
}
{
 const test=fixture();
 test.context.firestoreApi.getDocFromServer=async path=>{
  const response=path==='schools/12345'?{id:'12345',active:true}:{uid:'admin123',schoolId:'12345',role:'viewer',active:true};
  test.auth.currentUser={uid:'other'};return {exists:()=>true,data:()=>response};
 };
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,0);
 assert.equal(test.state.cleared,1);
}
{
 const test=fixture();
 let release;
 const barrier=new Promise(resolve=>{release=resolve});
 test.context.enforceSchoolIdle=()=>barrier;
 const first=test.run(()=>test.state.rendered++);
 await test.run(()=>test.state.rendered++);
 release(true);await first;
 assert.equal(test.state.rendered,1,'Repeated clicks must not render twice');
}
{
 const test=fixture();test.state.schoolActive=false;
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,0);
 assert.equal(test.state.cleared,1);
}
{
 const test=fixture();test.state.role='invalid-role';
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,0);
 assert.equal(test.state.cleared,1);
}
{
 const test=fixture();test.state.schoolId='67890';
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,0);
 assert.equal(test.state.cleared,1);
}
console.log('V47 report access guard dynamic tests passed: valid, revoked, expired, swapped login and concurrent checks');

{
 const test=fixture();test.context.expectedRole='viewer';test.state.role='school_admin';
 await test.run(()=>test.state.rendered++);
 assert.equal(test.state.rendered,0,'Native route rejects role changes');assert.equal(test.state.cleared,1);
}
{
 const test=fixture();test.state.mounted=false;
 await test.run(()=>test.state.rendered++);assert.equal(test.state.reads,0);assert.equal(test.state.rendered,0);
}
{
 const test=fixture();let release;
 test.context.enforceSchoolIdle=()=>new Promise(resolve=>{release=resolve});
 const pending=test.run(()=>test.state.rendered++);test.state.mounted=false;release(true);await pending;
 assert.equal(test.state.rendered,0,'Disposed view must not render pending data');
}
console.log('PASS native report role changes and disposed route protection');
