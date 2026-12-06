// Build public demonstration login around the exact reviewed synthetic workspace.
// This is a local demonstration gate, not real account authentication.
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
const [source,destination]=process.argv.slice(2);
assert.ok(source&&destination);
let html=readFileSync(source,'utf8');
function change(a,b){assert.equal(html.split(a).length,2,'Unexpected base marker: '+a);html=html.replace(a,()=>b)}
const css=`[hidden]{display:none!important}.demo-login{max-width:460px;margin:24px auto;border:1px solid #c6daed;border-radius:16px;padding:24px;background:#fff;box-shadow:0 8px 28px #184a7814}.demo-login h2{margin:0;color:#175eb5;font-size:1.5rem}.demo-login label{font-weight:600;margin:14px 0 5px}.demo-login input{width:100%;font-size:16px}.demo-login .primary{width:100%;margin-top:18px}.demo-login .credentials{background:#edf5ff;border-radius:10px;padding:12px;line-height:1.65;overflow-wrap:anywhere}.demo-login .feedback{color:#a12f26;min-height:1.5em}.demo-login .demo-help{font-size:.88rem;color:#536b82}.demo-login .password-row{display:flex;gap:8px}.demo-login .password-row input{min-width:0;flex:1}.demo-login .password-row button{flex:none}#demoLogout{margin-left:auto}@media(max-width:460px){.demo-login{padding:16px;margin:14px auto}}`;
const login=`<section class="demo-login" id="demoLogin" aria-label="Free Demo Login"><h2>Free Demo Login</h2><p class="muted">नमुना विद्यालय · Academic Year 2083</p><div class="credentials"><strong>Demo Login Details</strong><br>IEMIS Code: <b>999999999</b><br>Email: <b>demo@smssportal.com</b><br>Password: <b>SMSSDemo@2083</b></div><form id="demoLoginForm" autocomplete="off"><label for="demoSchoolCode">School IEMIS ID</label><input id="demoSchoolCode" inputmode="numeric" autocomplete="off" required pattern="[0-9]{9}" placeholder="Enter demo IEMIS code"><label for="demoEmail">Email Address</label><input id="demoEmail" type="email" autocomplete="off" required placeholder="Enter demo email" autocapitalize="none" spellcheck="false"><label for="demoPassword">Password</label><div class="password-row"><input id="demoPassword" type="password" autocomplete="off" required placeholder="Enter demo password"><button id="demoShowPassword" type="button" aria-pressed="false">Show</button></div><button type="submit" class="primary">Login to Demo</button><p class="feedback" id="demoLoginStatus" role="status" aria-live="polite"></p></form><p class="demo-help">यी सार्वजनिक Demo विवरण मात्र हुन्। वास्तविक विद्यालयको Email वा Password नराख्नुहोस्। कुनै डाटा सर्भरमा पठाइँदैन।</p></section><div id="demoWorkspace" hidden>`;
const gate=`(()=>{
'use strict';
const get=id=>document.getElementById(id);
const login=get('demoLogin'),workspace=get('demoWorkspace'),form=get('demoLoginForm'),password=get('demoPassword'),show=get('demoShowPassword'),status=get('demoLoginStatus');
const finance=get('demoFinance'),panel=get('demoPanel'),frames=new Map(),nav=get('demoNav');
const resetFinance=()=>{for(const f of frames.values())f.remove();frames.clear();finance.hidden=true;panel.hidden=false};
const showFinance=name=>{
 if(!['Salary','Accounting'].includes(name)||get('demoRole').value!=='admin'){finance.hidden=true;panel.hidden=false;for(const f of frames.values())f.hidden=true;return;}
 const key=name.toLowerCase();
 if(!frames.has(key)){const f=document.createElement('iframe');f.title='V47 '+name+' Demo';f.setAttribute('sandbox','allow-scripts allow-forms allow-downloads allow-modals');f.referrerPolicy='no-referrer';f.src='./finance/'+key+'.html';finance.append(f);frames.set(key,f)}
 for(const [k,f] of frames)f.hidden=k!==key;
 panel.hidden=true;finance.hidden=false;
};
nav.addEventListener('click',e=>{const b=e.target.closest('button');if(b)showFinance(b.textContent.trim())});
get('demoRole').addEventListener('change',()=>{resetFinance()});
get('demoReset').addEventListener('click',resetFinance);
let sessionStarted=null;
const maxSession=86400000;
const logout=message=>{
 sessionStarted=null;resetFinance();get('demoRole').value='admin';get('demoRole').dispatchEvent(new Event('change'));get('demoReset').click();
 workspace.hidden=true;login.hidden=false;form.reset();hidePassword();status.textContent=message||'';get('demoSchoolCode').focus();
};
const expire=()=>{if(sessionStarted!==null&&Date.now()-sessionStarted>=maxSession){logout('२४ घण्टा पूरा भयो। सबै नमुना विवरण स्वतः Reset भएका छन्। पुनः Login गर्नुहोस्।');return true}return false};
setInterval(expire,1000);
document.addEventListener('visibilitychange',expire);
window.addEventListener('pageshow',e=>{if(e.persisted)logout('नमुना विवरण Reset भयो। पुनः Login गर्नुहोस्।');else expire()});
document.addEventListener('pointerdown',expire,true);
document.addEventListener('keydown',expire,true);
const hidePassword=()=>{password.type='password';show.textContent='Show';show.setAttribute('aria-pressed','false')};
show.addEventListener('click',()=>{const visible=password.type==='password';password.type=visible?'text':'password';show.textContent=visible?'Hide':'Show';show.setAttribute('aria-pressed',String(visible))});
form.addEventListener('submit',event=>{
 event.preventDefault();
 const valid=get('demoSchoolCode').value.trim()==='999999999'&&get('demoEmail').value.trim().toLowerCase()==='demo@smssportal.com'&&password.value==='SMSSDemo@2083';
 if(!valid){status.textContent='Demo IEMIS Code, Email वा Password मिलेन।';password.value='';hidePassword();password.focus();return}
 status.textContent='';password.value='';hidePassword();sessionStarted=Date.now();login.hidden=true;workspace.hidden=false;
});
get('demoLogout').addEventListener('click',()=>logout('सबै नमुना विवरण Reset भएका छन्।'));
})();`;
const hash=createHash('sha256').update(gate).digest('base64');
change("script-src 'sha256-tzHZ69a+yTdHE2/ezNReVWl99xr8/qUMVKiV+xjirts='","script-src 'sha256-tzHZ69a+yTdHE2/ezNReVWl99xr8/qUMVKiV+xjirts=' 'sha256-"+hash+"'");
change('</style>',css+'#demoFinance{min-width:0}#demoFinance iframe{width:100%;height:78vh;min-height:420px;border:1px solid #bcd1e9;border-radius:10px;background:white}</style>');
change("frame-src 'none'","frame-src 'self'");
change('id="demoPanel" aria-live="polite"></section></div>','id="demoPanel" aria-live="polite"></section><div id="demoFinance" hidden></div></div>');
change('<div class="toolbar">',login+'<div class="toolbar">');
change('<span>Offline practice copy</span>','<span>Demo IEMIS: 999999999</span><button id="demoLogout" type="button">Logout</button>');
change('<footer>Register Your School','</div><footer>Register Your School');
change('Offline demonstration from verified build 5fc6eb5. No real login or password required. Practice data resets on reload and after 24 hours.','Public sample login · Verified demo build 5fc6eb5. No real school account required. All sample data resets on logout, reload, Reset Demo and after 24 hours.');
change('</script></body>','</script><script>'+gate+'</script></body>');
assert.ok(html.includes("connect-src 'none'")&&html.includes("form-action 'none'"));
writeFileSync(destination,html);
console.log('Prepared fixed public demo login; original sample workspace unchanged.');
