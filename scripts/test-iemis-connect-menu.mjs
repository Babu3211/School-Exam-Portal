import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const start=html.indexOf('let iemisConnectPending=null;');
const end=html.indexOf('void loadPublicSchoolBranding();',start);
assert.ok(start>=0&&end>start,'IEMIS Connect runtime exists');
const snippet=html.slice(start,end);
const origin='https://example.test';
const status={textContent:''},button={disabled:false};
const auth={currentUser:{uid:'admin'}},role={active:true};
let admin=true,visible=true,nonce=0,timerId=0;
const messages=[],timers=new Map(),listeners={};
const window={
 postMessage(data,target){messages.push({data,target})},
 addEventListener(type,fn){listeners[type]=fn}
};
const sandbox={window,auth,currentUserRole:role,isAdmin:()=>admin,location:{origin},
 document:{getElementById(id){return visible?(id==='iemisConnectStatus'?status:id==='iemisConnectOpen'?button:null):null},addEventListener(type,fn){listeners[type]=fn}},
 crypto:{randomUUID:()=>String(++nonce)},
 setTimeout(fn){timers.set(++timerId,fn);return timerId},
 clearTimeout(id){timers.delete(id)},
 __SMSS_IEMIS_READ_SAVED_V1__:()=>{}};
runInNewContext(snippet,sandbox);
const refresh=action=>window.refreshIemisConnectStatus(action);
const latest=()=>messages.at(-1).data;
const reply=(state,extra={})=>listeners.message({source:window,origin,data:{type:'smss-v46-connect-response',nonce:latest().nonce,state},...extra});
const expires=()=>{for(const [id,fn] of [...timers]){timers.delete(id);fn()}};
admin=false;refresh('open');assert.equal(messages.length,0);assert.equal(button.disabled,true);
admin=true;role.active=false;refresh();assert.equal(messages.length,0);
role.active=true;auth.currentUser=null;refresh();assert.equal(messages.length,0);
auth.currentUser={uid:'admin'};delete sandbox.__SMSS_IEMIS_READ_SAVED_V1__;refresh();assert.match(status.textContent,/Provider/);assert.equal(messages.length,0);
sandbox.__SMSS_IEMIS_READ_SAVED_V1__=()=>{};
refresh();assert.equal(button.disabled,false);assert.equal(latest().action,'status');assert.equal(messages.at(-1).target,origin);
const pending=status.textContent;
reply('importer-ready',{origin:'https://other.test'});assert.equal(status.textContent,pending);
reply('importer-ready',{source:{}});assert.equal(status.textContent,pending);
reply('importer-ready',{data:{type:'smss-v46-connect-response',nonce:'wrong',state:'importer-ready'}});assert.equal(status.textContent,pending);
reply('importer-ready');assert.match(status.textContent,/Preview Importer Ready/);assert.equal(timers.size,0);
for(const [state,pattern] of [['multiple-tabs',/tab/],['not-open',/Connect IEMIS/],['opened',/Login/],['importer-not-ready',/Reload/],['unavailable',/Extension/],['unexpected',/Extension/]]){
 refresh('open');assert.equal(latest().action,'open');reply(state);assert.match(status.textContent,pattern);
}
refresh();const previous=latest().nonce;refresh();const before=status.textContent;
reply('importer-ready',{data:{type:'smss-v46-connect-response',nonce:previous,state:'importer-ready'}});assert.equal(status.textContent,before);
expires();assert.match(status.textContent,/V1\.6\.7/);assert.equal(timers.size,0);
refresh();auth.currentUser={uid:'different'};const switched=status.textContent;reply('importer-ready');assert.equal(status.textContent,switched);
refresh();role.active=false;const revoked=status.textContent;reply('importer-ready');assert.equal(status.textContent,revoked);
role.active=true;refresh();visible=false;expires();assert.equal(timers.size,0);
console.log('V46 IEMIS Connect menu: admin guard, missing provider, origin/source/nonce checks, connection states, timeout and session changes passed.');

assert.match(html,/await setPersistence\(auth,browserLocalPersistence\);/,'Login explicitly requests persistent browser storage');
assert.ok(html.indexOf('await setPersistence(auth,browserLocalPersistence);')<html.indexOf('const credential=await signInWithEmailAndPassword(auth,email,password);'),'Storage must be configured before login');
assert.match(html,/catch\(storageError\)\{[^}]*throw new Error/,'Login fails visibly if persistence is unavailable');
assert.match(html,/if\(!rs\.exists\(\)\|\|rs\.data\(\)\.active!==true\)throw new Error/,'Role authorization remains fail closed');
assert.match(html,/catch\(startupError\)\{if\(auth\.currentUser!==user\)return;/,'Authenticated startup errors do not affect another session');
assert.match(html,/catch\(err\)\{console\.error\("Role authentication failed",err\);currentUserRole=null;await signOut\(auth\);/,'Role failure retains logout');
assert.match(html,/initIdleLogout\(\{auth,minutes:60,/,'One-hour idle logout preserved');
console.log('V46 preview session persistence and authorization structure checks passed.');
