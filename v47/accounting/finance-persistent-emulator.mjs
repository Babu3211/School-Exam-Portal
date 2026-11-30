import {connectFinanceIdentity} from './finance-firebase-identity.mjs';
import {validFiscalYear} from './settings-preview.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
// Non-hosted UI. Only a loopback test server can serve this module.
const el=id=>document.getElementById(id),val=id=>el(id).value,notice=t=>el('message').textContent=t;
if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('Local emulator only');
let client,session,snapshot,scope,busy=false,epoch=0,editId=null,editRevision=null,editYearRevision=null;
const fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const names={accountant:'लेखापाल',approver:'स्वीकृतिकर्ता',auditor:'लेखापरीक्षक'},statuses={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता',approved:'स्वीकृत'};
function clearEdit(){editId=null;editRevision=null;editYearRevision=null;el('entry').reset();el('save').textContent='मस्यौदा सुरक्षित गर्नुहोस्';}
function reset(){epoch++;session=null;snapshot=null;scope=null;clearEdit();el('records').replaceChildren();el('summary').textContent='';el('identity').textContent='';el('entry').reset();el('workspace').hidden=true;el('loginPanel').hidden=false;el('password').value='';}
function options(id,rows){const old=val(id);el(id).replaceChildren(...rows.map(a=>{const o=document.createElement('option');o.value=a.id;o.textContent=a.name;return o}));if(rows.some(a=>a.id===old))el(id).value=old;}
function accounts(){if(!snapshot)return;options('cash',snapshot.accounts.filter(a=>['cash','bank'].includes(a.type)));options('account',snapshot.accounts.filter(a=>a.type===val('kind')));}
async function request(route,body){
 const current=epoch,token=await client.verifiedToken();
 const res=await fetch('/api/v47/accounting/emulator/'+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),cache:'no-store'});
 const data=await res.json();if(current!==epoch||!session)throw Error('Login सत्र परिवर्तन भयो।');
 if(!res.ok||data.emulatorOnly!==true||data.postingAuthorized!==false)throw Error('अनुमति वा अभिलेख मिलेन। पुनः खोल्नुहोस्।');
 return data;
}
async function load(){
 const data=await request('read',scope);
 if(data.format!=='smss-finance-emulator-read-v1'||data.schoolId!==scope.schoolId||data.fiscalYear!==scope.fiscalYear||data.role!==session.role)throw Error('लेखा विवरण मिलेन।');
 snapshot=data;render();
}
function render(){
 el('identity').textContent=session.schoolId+' · '+scope.fiscalYear+' · '+names[session.role];
 el('summary').textContent='स्वीकृत आम्दानी रु. '+fmt(snapshot.summary.incomePaisa)+' · खर्च रु. '+fmt(snapshot.summary.expensePaisa)+' · बैंक/नगद रु. '+fmt(snapshot.summary.cashBankPaisa);
 el('entry').hidden=session.role!=='accountant'||snapshot.yearStatus!=='open';accounts();
 if(!val('date'))el('date').value=scope.fiscalYear.slice(0,4)+'-04-01';
 const root=el('records');root.replaceChildren();
 for(const r of snapshot.records){
  const card=document.createElement('article'),d=r.source.data;
  const h=document.createElement('h3');h.textContent=d.reference+' · '+statuses[r.status];card.append(h);
  const p=document.createElement('p');p.textContent=d.date+' · '+d.description+' · रु. '+(d.amount??fmt(d.amountPaisa??0));card.append(p);
  if(r.reason){const reason=document.createElement('p');reason.textContent=r.reason;card.append(reason);}
  const actions=document.createElement('div');actions.className='actions';
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=busy;b.addEventListener('click',fn);actions.append(b);};
  if(snapshot.yearStatus==='open'&&session.role==='accountant'&&r.own&&['draft','returned'].includes(r.status)){
   if(r.source.type==='transaction')button('सच्याउनुहोस्',()=>{editId=r.id;editRevision=r.revision;editYearRevision=snapshot.yearRevision;el('kind').value=d.kind;accounts();for(const [key,value] of Object.entries({date:d.date,cash:d.cashAccountId,account:d.otherAccountId,amount:d.amount,reference:d.reference,description:d.description}))el(key).value=value;el('save').textContent='संशोधन सुरक्षित गर्नुहोस्';});
   button('स्वीकृतिका लागि पठाउनुहोस्',()=>act({action:'submit',recordId:r.id,expectedRevision:r.revision}));
  }
  if(snapshot.yearStatus==='open'&&session.role==='approver'&&r.status==='submitted'&&!r.own){
   button('स्वीकृत गर्नुहोस्',()=>act({action:'approve',recordId:r.id,expectedRevision:r.revision}));
   button('फिर्ता पठाउनुहोस्',()=>{const reason=prompt('फिर्ताको कारण');if(reason?.trim())void act({action:'return',recordId:r.id,expectedRevision:r.revision,reason:reason.trim()});});
  }
  card.append(actions);root.append(card);
 }
}
function locked(value){busy=value;for(const b of el('workspace').querySelectorAll('button'))b.disabled=value;el('loginButton').disabled=value||!client;}
async function act(command){
 if(busy||!snapshot)return;locked(true);
 try{
  const result=await request('transaction',{...scope,command:{...command,expectedYearRevision:snapshot.yearRevision}});
  if(result.format!=='smss-finance-emulator-receipt-v1'||result.recordId!==command.recordId)throw Error('Save पुष्टि भएन। पुनः खोल्नुहोस्।');
  clearEdit();await load();notice('अभिलेख सुरक्षित भयो।');
 }catch(e){snapshot=null;clearEdit();el('records').replaceChildren();el('summary').textContent='';el('entry').hidden=true;notice('Save पुष्टि भएन। अभिलेख पुनः खोल्नुहोस्।');}
 finally{locked(false);}
}
el('kind').addEventListener('change',accounts);
el('entry').addEventListener('submit',e=>{e.preventDefault();if(busy||!snapshot||session.role!=='accountant')return;
 try{
  amountToPaisa(val('amount'));const id=editId??crypto.randomUUID(),old=snapshot.records.find(r=>r.id===id);
  if(editId&&(!old||old.revision!==editRevision||snapshot.yearRevision!==editYearRevision||!['draft','returned'].includes(old.status)))throw Error('कारोबार फेरिएको छ। अभिलेख पुनः खोल्नुहोस्।');
  const data={...scope,id,date:val('date'),kind:val('kind'),reference:val('reference').trim(),description:val('description').trim(),amount:val('amount').trim(),cashAccountId:val('cash'),otherAccountId:val('account')};
  void act({action:editId?'edit':'create',recordId:id,expectedRevision:editId?editRevision:0,source:{type:'transaction',data}});
 }catch(e){notice(e.message);}
});
el('login').addEventListener('submit',async e=>{e.preventDefault();if(busy||!client)return;locked(true);const password=val('password');el('password').value='';
 try{if(!validFiscalYear(val('year')))throw Error('आर्थिक वर्ष मिलेन।');session=await client.login({schoolId:val('school'),email:val('email'),password});scope={schoolId:session.schoolId,fiscalYear:val('year')};await load();el('loginPanel').hidden=true;el('workspace').hidden=false;notice('सुरक्षित नमुना अभिलेख खुल्यो।');}
 catch{reset();await client.logout().catch(()=>{});notice('Login वा लेखा अनुमति पुष्टि भएन।');}finally{locked(false);}
});
el('refresh').addEventListener('click',async()=>{if(busy)return;locked(true);try{clearEdit();await load();notice('अभिलेख पुनः खोलियो।');}catch{reset();await client.logout().catch(()=>{});notice('Login वा अनुमति समाप्त भयो।');}finally{locked(false);}});
el('logout').addEventListener('click',async()=>{reset();await client.logout();notice('Logout भयो।');});
try{client=await connectFinanceIdentity();client.observe(()=>{if(session){reset();notice('Login सत्र समाप्त भयो।');}});for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>client.touch(),{passive:true});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session&&!busy)client.reverify().catch(async()=>{reset();await client.logout().catch(()=>{});});});setInterval(()=>{if(session&&!busy&&client.isExpired()){reset();void client.logout();}},30000);locked(false);}catch{notice('Emulator Login जडान भएन।');}
