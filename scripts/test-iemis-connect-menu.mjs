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
const reply=(state,extra={})=>listeners.message({source:window,origin,data:{type:'smss-v46-connect-response',nonce:latest().nonce,state,importerVersion:'1.6.9'},...extra});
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
reply('importer-ready');assert.match(status.textContent,/Preview Importer Ready.*V1\.6\.9/);
refresh();reply('importer-ready',{data:{type:'smss-v46-connect-response',nonce:latest().nonce,state:'importer-ready',importerVersion:'1.6.8'}});assert.match(status.textContent,/संस्करण पुष्टि भएन/);
refresh();reply('importer-ready',{data:{type:'smss-v46-connect-response',nonce:latest().nonce,state:'importer-ready'}});assert.match(status.textContent,/संस्करण पुष्टि भएन/);assert.equal(timers.size,0);
for(const [state,pattern] of [['multiple-tabs',/tab/],['not-open',/Connect IEMIS/],['opened',/Login/],['importer-not-ready',/Reload/],['unavailable',/Extension/],['version-mismatch',/संस्करण/],['unexpected',/Extension/]]){
 refresh('open');assert.equal(latest().action,'open');reply(state);assert.match(status.textContent,pattern);
}
refresh();const previous=latest().nonce;refresh();const before=status.textContent;
reply('importer-ready',{data:{type:'smss-v46-connect-response',nonce:previous,state:'importer-ready'}});assert.equal(status.textContent,before);
expires();assert.match(status.textContent,/V1\.6\.9/);assert.equal(timers.size,0);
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

// Run the actual V46 login and authentication callbacks with controlled SDK
// doubles. These are behavioural regression checks, not real Firebase login.
const loginStart=html.indexOf('loginForm.addEventListener("submit",async event=>');
const loginEnd=html.indexOf('const forgotPanel=',loginStart);
const authStart=html.indexOf('onAuthStateChanged(auth,async user=>{clearCdcCoverageCache();');
const authEnd=html.indexOf('</script>',authStart);
assert.ok(loginStart>=0&&loginEnd>loginStart&&authStart>=0&&authEnd>authStart);

function sessionHarness({storageDenied=false,startupDenied=false,roleActive=true,roleDenied=false}={}){
 const events=[],elements=new Map(),calls=[];
 const admin={uid:'test-admin'},teacher={uid:'test-teacher'};
 const auth={currentUser:null},gate={style:{display:'flex'}},shell={style:{display:'none'},prepend(node){elements.set(node.id,node)}};
 const loginButton={disabled:false,textContent:''},errorBox={textContent:''},statusBox={textContent:''};
 const node=id=>({id,textContent:'',value:'',style:{},setAttribute(){},remove(){elements.delete(this.id)}});
 const document={getElementById(id){return elements.get(id)||null},createElement(){return node('')}};
 elements.set('loginEmail',{value:'test@example.invalid'});
 elements.set('loginPassword',{value:'synthetic-only'});
 let submit,observe;
 const env={auth,gate,shell,loginButton,errorBox,statusBox,document,
  loginForm:{addEventListener(type,fn){assert.equal(type,'submit');submit=fn}},
  currentUserRole:null,ADMIN_UID:admin.uid,browserLocalPersistence:{type:'LOCAL'},
  setPersistence:async(a,p)=>{assert.equal(a,auth);assert.equal(p.type,'LOCAL');calls.push('persistence');if(storageDenied)throw Error('storage unavailable')},
  signInWithEmailAndPassword:async(a)=>{assert.equal(a,auth);calls.push('sign-in');auth.currentUser=admin;return {user:admin}},
  onAuthStateChanged(a,fn){assert.equal(a,auth);observe=fn},
  signOut:async(a)=>{assert.equal(a,auth);calls.push('sign-out');auth.currentUser=null},
  db:{},doc(...parts){return parts},
  getDoc:async()=>{calls.push('role-read');if(roleDenied)throw Error('role unavailable');return {exists:()=>roleActive,data:()=>({active:roleActive,roles:['viewer']})}},
  normalizeRoleKey:r=>r,
  clearLoginSecret(){events.push('clear-password');elements.get('loginPassword').value=''},
  clearCdcCoverageCache(){},
  idleSession:{start(){calls.push('idle-start')},stop(){calls.push('idle-stop')}},
  userActivity:{async onAuth(){},async login(){calls.push('activity-login')}},
  safeNoticeError:e=>String(e?.message||e||''),
  isAdmin:()=>env.currentUserRole?.roles?.includes('admin'),
  window:{currentPage:'dashboard',renderSmssUserActivity(){}},
  applyRoleNavigation(){},
  loadSchoolSettings:async()=>{calls.push('startup');if(startupDenied)throw Error('temporary startup failure')},
  rolePageAllowed:()=>true,render(){calls.push('render')},
  console:{warn(){},error(){}}
 };
 runInNewContext(html.slice(loginStart,loginEnd),env);
 runInNewContext(html.slice(authStart,authEnd),env);
 return {env,auth,admin,teacher,calls,elements,gate,shell,errorBox,loginButton,
  login:()=>submit({preventDefault(){}}),
  observe:async user=>{auth.currentUser=user;await observe(user)}};
}
{
 const h=sessionHarness();
 await h.login();
 assert.deepEqual(h.calls,['persistence','sign-in','activity-login']);
 assert.equal(h.elements.get('loginPassword').value,'');
 await h.observe(h.admin);
 assert.equal(h.shell.style.display,'flex');assert.equal(h.gate.style.display,'none');
 assert.ok(h.calls.includes('idle-start'));assert.ok(h.calls.includes('render'));
 assert.ok(!h.calls.includes('sign-out'));
}
{
 const h=sessionHarness({storageDenied:true});
 await h.login();
 assert.deepEqual(h.calls,['persistence']);
 assert.match(h.errorBox.textContent,/Storage/);
 assert.equal(h.loginButton.disabled,false);
 assert.equal(h.elements.get('loginPassword').value,'');
}
{
 const h=sessionHarness({startupDenied:true});
 await h.observe(h.admin);
 assert.equal(h.auth.currentUser,h.admin);
 assert.ok(!h.calls.includes('sign-out'));
 assert.match(h.elements.get('smssStartupWarning').textContent,/Login/);
 assert.equal(h.shell.style.display,'flex');
}
for(const options of [{roleActive:false},{roleDenied:true}]){
 const h=sessionHarness(options);
 await h.observe(h.teacher);
 assert.equal(h.auth.currentUser,null);
 assert.ok(h.calls.includes('role-read'));assert.ok(h.calls.includes('sign-out'));
 assert.ok(!h.calls.includes('startup'));assert.equal(h.shell.style.display,'none');
}
{
 const h=sessionHarness();
 await h.observe(h.teacher);
 assert.equal(h.auth.currentUser,h.teacher);
 assert.equal(h.env.currentUserRole.roles[0],'viewer');
 await h.observe(null);
 assert.equal(h.env.currentUserRole,null);assert.equal(h.shell.style.display,'none');
 assert.ok(h.calls.includes('idle-stop'));
}
console.log('Executed login callback and auth observer: persistent sign-in order, storage-denied failure, dashboard error without logout, role denial and signed-out UI passed.');
