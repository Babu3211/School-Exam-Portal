// Create the demo mount from the EXACT reviewed V47 dist, not a second UI.
// Explicit rehearsal only; main production build does not invoke this script.
import assert from 'node:assert/strict';
import {cp,mkdir,readdir,readFile,writeFile,stat} from 'node:fs/promises';
import {resolve,join,extname} from 'node:path';
import {V47_FIREBASE_CONFIG as live} from './v47-firebase-config.mjs';
import {DEMO_FIREBASE_CONFIG as demo,DEMO_LOGIN} from './native-demo-public-config.mjs';
const root=resolve('v47/dist'),target=join(root,'demo');
assert.equal(live.projectId,'smss-exam-portal-v47');assert.equal(demo.projectId,'smss-v47-demo');
assert.ok((await stat(join(root,'index.html'))).isFile());
const names=[];
async function walk(base,prefix=''){
 for(const e of await readdir(base,{withFileTypes:true})){
  const name=prefix+e.name;if(name==='demo')continue;
  if(e.isDirectory())await walk(join(base,e.name),name+'/');
  else if(e.isFile())names.push(name);
  else throw Error('Unexpected file type');
 }
}
await walk(root);assert.ok(names.length>250&&names.length<1000);
await mkdir(target,{recursive:true});
const replacements=Object.entries(live).map(([key,value])=>[value,demo[key]]).filter(([a,b])=>a!==b).sort((a,b)=>b[0].length-a[0].length);
const storageKeys=new Set(['smss-v47-dashboard-school','smss-v47-last-activity']);
for(const name of names.filter(n=>/\.(?:mjs|js)$/.test(n))){
 const src=await readFile(join(root,name),'utf8');
 // Only key literals and named *_KEY constants, not schema/format strings.
 for(const m of src.matchAll(/\b(?:const|let)\s+\w*(?:KEY|Key)\s*=\s*(['"])(smss[-_][^'"\r\n]+)\1/g))storageKeys.add(m[2]);
 for(const m of src.matchAll(/(?:localStorage|sessionStorage|storage)\.(?:getItem|setItem|removeItem)\(\s*(['"])(smss[-_][^'"\r\n]+)\1/g))storageKeys.add(m[2]);
}
for(const name of names){
 const from=join(root,name),to=join(target,name);
 await mkdir(resolve(to,'..'),{recursive:true});
 if(!['.mjs','.js','.html','.css','.json','.webmanifest'].includes(extname(name))){await cp(from,to);continue}
 let code=await readFile(from,'utf8');
 for(const [a,b] of replacements)code=code.replaceAll(a,b);
 for(const key of storageKeys)code=code.replaceAll("'"+key+"'","'demo:"+key+"'").replaceAll('"'+key+'"','"demo:'+key+'"');
 // Never issue a request to the real school API. Static demo-only operations
 // use the dedicated Firebase project; server-only features remain gated.
 code=code.replace(/(['"`])\/api\//g,'$1/demo/api/');
 for(const [a] of replacements)assert.ok(!code.includes(a),'Production configuration retained in '+name);
 if(name==='dashboard-console.mjs'){
  const start=code.indexOf("$('dashboardConnect').onclick=");
  const end=code.indexOf("$('dashboardLoginForm').onsubmit=",start);
  assert.ok(start>=0&&end>start);
  const block=code.slice(start,end),anchor='finally{busy=false}};';
  assert.equal(block.split(anchor).length,2);
  code=code.slice(0,start)+block.replace(anchor,"finally{busy=false;document.documentElement.dataset.demoConnected='true';window.dispatchEvent(new Event('smss-demo-connected'))}};")+code.slice(end);
 }
 // The demo is a workspace in the installed V47 app, not another installable PWA.
 if(name.endsWith('.html')){
  code=code.replace(/<link\b[^>]*\brel=["']manifest["'][^>]*>/gi,'');
  code=code.replace(/<script\b[^>]*\bsrc=["']\.\/pwa-install\.mjs["'][^>]*>\s*<\/script>/gi,'');
 }
 if(name==='index.html'){
  assert.ok(code.includes('id="dashboardLoginForm"'));
  code=code.replace('</body>','<script type="module" src="./native-demo-start.mjs"></script></body>');
 }
 await writeFile(to,code);
}
const startup=`
import {DEMO_LOGIN,DEMO_FIREBASE_CONFIG} from './native-demo-public-config.mjs';
import {V47_FIREBASE_CONFIG} from './v47-firebase-config.mjs';
if(V47_FIREBASE_CONFIG.projectId!==DEMO_FIREBASE_CONFIG.projectId||!location.pathname.startsWith('/demo/'))throw Error('Demo scope required');
const $=id=>document.getElementById(id);
for(const id of ['tryFreeDemo','schoolRegistration','nativeRegistrationPanel','forgotPasswordToggle','forgotPasswordPanel','installBanner'])if($(id))$(id).hidden=true;
const form=$('dashboardLoginForm'),login=$('dashboardLogin');
const banner=document.createElement('p');banner.className='warning';banner.textContent='DEMO ONLY — काल्पनिक विद्यालय। डाटा २४ घण्टापछि Reset हुन्छ। वास्तविक विवरण नराख्नुहोस्।';
const back=document.createElement('a');back.href='../index.html';back.textContent='Return to School Login';back.style.display='block';
form.before(banner,back);
const notice=document.createElement('div');notice.id='nativeDemoWorkspaceNotice';notice.setAttribute('role','status');notice.style.cssText='margin:8px 0;padding:10px 12px;border:1px solid #a7c4e7;background:#eaf4ff;border-radius:8px;color:#164678;display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap';
const noticeText=document.createElement('span');noticeText.textContent='DEMO MODE — नमुना विद्यालय। वास्तविक विवरण नराख्नुहोस्। Demo डाटा २४ घण्टामा Reset हुन्छ।';
const exit=document.createElement('button');exit.id='exitNativeDemo';exit.type='button';exit.textContent='Exit Demo';exit.style.cssText='min-height:44px;padding:8px 14px;border-radius:8px;background:#124e91;color:white;border:0;font-weight:700';
exit.onclick=()=>{const logout=$('dashboardLogout');if(logout.disabled)return;logout.click()};
notice.append(noticeText,exit);$('verifiedOverview').prepend(notice);

const fill=()=>{if(!$('rememberedSchool').hidden)$('changeSchool').click();$('dashboardSchool').value=DEMO_LOGIN.schoolId;$('dashboardEmail').value=DEMO_LOGIN.email;$('dashboardPassword').value=DEMO_LOGIN.password;};
fill();
let attempted=false;
const attempt=()=>{if(attempted||document.documentElement.dataset.demoConnected!=='true'||login.disabled||$('dashboardLoginFields').hidden)return;attempted=true;fill();form.requestSubmit(login)};
window.addEventListener('smss-demo-connected',attempt);
attempt();
// Exit only after the real dashboard clears its verified session.
let exiting=false;
$('dashboardLogout').addEventListener('click',()=>{exiting=true;if($('dashboardLoginFields').hidden===false)location.assign('../index.html')});
new MutationObserver(()=>{if(exiting&&!$('dashboardLoginFields').hidden)location.assign('../index.html')}).observe($('dashboardLoginFields'),{attributes:true,attributeFilter:['hidden']});
`;
await writeFile(join(target,'native-demo-start.mjs'),startup);
const main=await readFile(join(root,'v47-firebase-config.mjs'),'utf8'),demoCfg=await readFile(join(target,'v47-firebase-config.mjs'),'utf8');
assert.ok(main.includes(live.projectId)&&!main.includes(demo.projectId));assert.ok(demoCfg.includes(demo.projectId)&&!demoCfg.includes(live.projectId));
console.log('Native same-origin V47 demo mount:',names.length,'original assets; isolated storage keys:',[...storageKeys].sort().join(', '));
