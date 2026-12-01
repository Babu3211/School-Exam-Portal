import {mountPrivateIntake} from './finance-private-intake-ui.mjs';
import {mountFundEvidence} from './nepal-payroll-fund-evidence-ui.mjs';
import {mountBankEvidence} from './nepal-payroll-bank-evidence-ui.mjs';
import {mountBankSettings} from './nepal-payroll-bank-settings-ui.mjs';
import {mountPayrollDocuments} from './nepal-payroll-documents-ui.mjs';
import {mountMonthlyPayroll} from './nepal-monthly-payroll-ui.mjs';
import {mountPayrollSettings} from './nepal-payroll-settings-ui.mjs';
import {payrollFundExcelPage} from './nepal-payroll-fund-report.mjs';
import {auxiliaryExcelPage} from './finance-auxiliary-report.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
import {connectFinanceIdentity} from './finance-firebase-identity.mjs';
import {validFiscalYear} from './settings-preview.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
// Non-hosted UI. Only a loopback test server can serve this module.
const el=id=>document.getElementById(id),val=id=>el(id).value,notice=t=>el('message').textContent=t;
if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('Local emulator only');
const bounded=new URL(location.href).searchParams.get('mode')==='bounded';
let client,session,snapshot,scope,busy=false,epoch=0,editId=null,editRevision=null,editYearRevision=null,pageView=null,pageStack=[null],linked=null,auxPage=null;
const fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const names={accountant:'लेखापाल',approver:'स्वीकृतिकर्ता',auditor:'लेखापरीक्षक'},statuses={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता',approved:'स्वीकृत'};
function clearEdit(){editId=null;editRevision=null;editYearRevision=null;linked=null;el('entry').reset();el('kind').disabled=false;el('cancelEdit').hidden=true;el('save').textContent='मस्यौदा सुरक्षित गर्नुहोस्';if(snapshot)accounts();}
function clearAux(){auxPage=null;el('auxRows').replaceChildren();el('auxStatus').textContent='';el('auxExcel').disabled=true;el('auxFundsExcel').hidden=true;el('auxFundsExcel').disabled=true;el('auxNext').disabled=true;}
function reset(){el('privateSalaryNav').hidden=true;for(const b of el('privateSalaryNav').querySelectorAll('button'))b.removeAttribute('aria-pressed');privateIntake.reset();fundEvidence.reset();bankEvidence.reset();bankSettings.reset();payrollDocuments.reset();monthlyPayroll.reset();payrollSettings.reset();clearAux();el('auxReports').hidden=true;pageView=null;pageStack=[null];el('pageControls').hidden=true;el('pageInfo').textContent='';epoch++;session=null;snapshot=null;scope=null;clearEdit();el('records').replaceChildren();el('summary').textContent='';el('identity').textContent='';el('entry').reset();el('workspace').hidden=true;el('loginPanel').hidden=false;el('password').value='';}
function options(id,rows){const old=val(id);el(id).replaceChildren(...rows.map(a=>{const o=document.createElement('option');o.value=a.id;o.textContent=a.name;return o}));if(rows.some(a=>a.id===old))el(id).value=old;}
const kindNames={income:'आम्दानी',expense:'खर्च',issue:'पेश्की दिने',settle:'पेश्की फर्छ्योट',receive:'धरौटी प्राप्ति',refund:'धरौटी फिर्ता'};
function accounts(){
 if(!snapshot)return;
 const current=val('kind'),kinds=['income','expense',...(snapshot.subledger?['issue','receive']:[]),...(linked?[linked.type==='advance'?'settle':'refund']:[])];
 options('kind',kinds.map(id=>({id,name:kindNames[id]})));if(kinds.includes(current))el('kind').value=current;
 const k=val('kind'),ordinary=['income','expense'].includes(k),advance=['issue','settle'].includes(k),follow=['settle','refund'].includes(k),settle=k==='settle';
 const field=(id,shown)=>{el(id).hidden=!shown;};
 field('accountField',ordinary||k==='issue');field('partyField',!ordinary&&!follow);field('subAccountField',!ordinary&&!follow);field('linkedInfo',follow);field('settlementField',settle);field('refundField',settle);field('billField',settle);field('amountField',!settle);
 el('amount').disabled=settle;el('amount').required=!settle;
 options('cash',snapshot.accounts.filter(a=>['cash','bank'].includes(a.type)));options('account',snapshot.accounts.filter(a=>a.type===(k==='income'?'income':'expense')));
 options('party',snapshot.parties??[]);options('subAccount',snapshot.accounts.filter(a=>a.type===(advance?'advance':'deposit')));
 el('linkedInfo').textContent=follow&&linked?'सम्बन्धित प्रमाण: '+(linked.original.reference??linked.id)+(Number.isSafeInteger(linked.outstandingPaisa)?' · बाँकी रु. '+fmt(linked.outstandingPaisa):''):'';
}
function followObligation(row){
 clearEdit();linked=row;accounts();el('kind').value=row.type==='advance'?'settle':'refund';accounts();el('kind').disabled=true;el('cancelEdit').hidden=false;el('date').value=row.lastDate??row.original.date;el('entry').scrollIntoView({block:'start'});
}
function editRecord(r){
 clearEdit();editId=r.id;editRevision=r.revision;editYearRevision=snapshot.yearRevision;const d=r.source.data,k=d.kind;
 if(['settle','refund'].includes(k)){const advance=k==='settle';linked={type:r.source.type,id:advance?d.advanceId:d.depositId,original:{...d,id:advance?d.advanceId:d.depositId,reference:advance?d.advanceId:d.depositId}};}
 accounts();el('kind').value=k;accounts();el('kind').disabled=true;el('cancelEdit').hidden=false;
 const values={date:d.date,cash:d.cashAccountId,account:d.otherAccountId??d.expenseAccountId,amount:d.amount??(d.amountPaisa===undefined?'':String(d.amountPaisa/100)),reference:d.reference,description:d.description,party:d.partyId,subAccount:d.advanceAccountId??d.depositAccountId,settlement:String((d.expensePaisa??0)/100),refund:String((d.refundPaisa??0)/100),bill:d.billReference??''};
 for(const [key,value] of Object.entries(values))if(value!==undefined)el(key).value=value;
 el('save').textContent='संशोधन सुरक्षित गर्नुहोस्';el('entry').scrollIntoView({block:'start'});
}
async function request(route,body){
 const current=epoch,token=await client.verifiedToken();
 const res=await fetch('/api/v47/accounting/emulator/'+route,{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},body:JSON.stringify(body),cache:'no-store'});
 const data=await res.json();if(current!==epoch||!session)throw Error('Login सत्र परिवर्तन भयो।');
 if(!res.ok||data.emulatorOnly!==true||data.postingAuthorized!==false)throw Error('अनुमति वा अभिलेख मिलेन। पुनः खोल्नुहोस्।');
 return data;
}
function setView(){const choices=session.role==='accountant'?[['own','आफ्ना कारोबार'],['approved','स्वीकृत कारोबार']]:session.role==='approver'?[['submitted','स्वीकृतिका लागि पेश'],['approved','स्वीकृत कारोबार']]:[['approved','स्वीकृत कारोबार']];options('recordView',choices.map(([id,name])=>({id,name})));pageView=choices[0][0];el('recordView').value=pageView;pageStack=[null];}
function updateViews(){
 if(!bounded||!snapshot)return;
 const choices=session.role==='accountant'?[['own','आफ्ना कारोबार'],['approved','स्वीकृत कारोबार']]:session.role==='approver'?[['submitted','स्वीकृतिका लागि पेश'],['approved','स्वीकृत कारोबार']]:[['approved','स्वीकृत कारोबार']];
 if(snapshot.subledger)choices.push(['advance','पेश्की बाँकी विवरण'],['deposit','धरौटी बाँकी विवरण']);
 options('recordView',choices.map(([id,name])=>({id,name})));el('recordView').value=pageView;
}
function pageButtons(){el('pageControls').hidden=!bounded||!snapshot;el('recordView').disabled=busy;el('pagePrev').disabled=busy||!snapshot||pageStack.length===1;el('pageNext').disabled=busy||!snapshot?.nextCursor;el('pageInfo').textContent=bounded&&snapshot?'पृष्ठ '+pageStack.length+' · '+snapshot.records.length+' कारोबार':'';}
async function load(){
 if(bounded&&!pageView)setView();
 const data=await request(bounded?'bounded/read':'read',bounded?{...scope,view:pageView,pageSize:25,cursor:pageStack.at(-1)}:scope);
 if(data.format!==(bounded?'smss-bounded-finance-page-v1':'smss-finance-emulator-read-v1')||data.schoolId!==scope.schoolId||data.fiscalYear!==scope.fiscalYear||data.role!==session.role||bounded&&data.view!==pageView)throw Error('लेखा विवरण मिलेन।');
 snapshot=data;privateIntake.show();fundEvidence.show();bankEvidence.show();bankSettings.show();payrollDocuments.show();monthlyPayroll.show();payrollSettings.show();el('auxReports').hidden=!bounded;updateSalaryNav();updateViews();render();pageButtons();
}
function render(){
 el('identity').textContent=session.schoolId+' · '+scope.fiscalYear+' · '+names[session.role];
 el('summary').textContent='स्वीकृत आम्दानी रु. '+fmt(snapshot.summary.incomePaisa)+' · खर्च रु. '+fmt(snapshot.summary.expensePaisa)+' · बैंक/नगद रु. '+fmt(snapshot.summary.cashBankPaisa)+(snapshot.subledger?' · बाँकी पेश्की रु. '+fmt(snapshot.summary.advancePaisa)+' · बाँकी धरौटी रु. '+fmt(snapshot.summary.depositPaisa):'');
 el('entry').hidden=session.role!=='accountant'||snapshot.yearStatus!=='open';accounts();
 if(!val('date'))el('date').value=scope.fiscalYear.slice(0,4)+'-04-01';
 const root=el('records');root.replaceChildren();
 for(const r of snapshot.records){
  const card=document.createElement('article');
  if(['advance','deposit'].includes(pageView)){
   const h=document.createElement('h3');h.textContent=r.original.reference+' · '+r.partyName;card.append(h);
   const p=document.createElement('p');p.textContent='मूल रकम रु. '+fmt(r.original.amountPaisa)+' · खर्च फर्छ्योट रु. '+fmt(r.expensePaisa)+' · फिर्ता रु. '+fmt(r.refundedPaisa)+' · बाँकी रु. '+fmt(r.outstandingPaisa);card.append(p);
   if(session.role==='accountant'&&snapshot.yearStatus==='open'&&r.outstandingPaisa>0){const b=document.createElement('button');b.type='button';b.textContent=r.type==='advance'?'फर्छ्योट गर्नुहोस्':'धरौटी फिर्ता गर्नुहोस्';b.disabled=busy;b.addEventListener('click',()=>followObligation(r));card.append(b);}
   root.append(card);continue;
  }
  const d=r.source.data;
  const h=document.createElement('h3');h.textContent=d.reference+' · '+statuses[r.status];card.append(h);
  const p=document.createElement('p');p.textContent=d.date+' · '+d.description+' · रु. '+(d.amount??fmt(d.kind==='settle'?(d.expensePaisa??0)+(d.refundPaisa??0):d.amountPaisa??0));card.append(p);
  if(r.reason){const reason=document.createElement('p');reason.textContent=r.reason;card.append(reason);}
  const actions=document.createElement('div');actions.className='actions';
  const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.textContent=label;b.disabled=busy;b.addEventListener('click',fn);actions.append(b);};
  if(snapshot.yearStatus==='open'&&session.role==='accountant'&&r.own&&['draft','returned'].includes(r.status)){
   button('सच्याउनुहोस्',()=>editRecord(r));
   button('स्वीकृतिका लागि पठाउनुहोस्',()=>act({action:'submit',recordId:r.id,expectedRevision:r.revision}));
  }
  if(snapshot.yearStatus==='open'&&session.role==='approver'&&r.status==='submitted'&&!r.own){
   button('स्वीकृत गर्नुहोस्',()=>act({action:'approve',recordId:r.id,expectedRevision:r.revision}));
   button('फिर्ता पठाउनुहोस्',()=>{const reason=prompt('फिर्ताको कारण');if(reason?.trim())void act({action:'return',recordId:r.id,expectedRevision:r.revision,reason:reason.trim()});});
  }
  card.append(actions);root.append(card);
 }
}
function locked(value){busy=value;for(const b of el('workspace').querySelectorAll('button'))b.disabled=value;el('loginButton').disabled=value||!client;pageButtons();el('auxNext').disabled=value||!auxPage?.nextCursor;el('auxExcel').disabled=value||!auxPage;el('auxFundsExcel').disabled=value||!auxPage||el('auxFundsExcel').hidden;payrollSettings.buttonState();monthlyPayroll.buttonState();payrollDocuments.buttonState();bankSettings.buttonState();bankEvidence.buttonState();fundEvidence.buttonState();privateIntake.buttonState();}
async function act(command){
 if(busy||!snapshot)return;locked(true);
 try{
  const result=await request(bounded?'bounded/transaction':'transaction',{...scope,command:{...command,expectedYearRevision:snapshot.yearRevision}});
  if(result.format!=='smss-finance-emulator-receipt-v1'||result.recordId!==command.recordId)throw Error('Save पुष्टि भएन। पुनः खोल्नुहोस्।');
  clearEdit();if(bounded&&session.role==='accountant'){pageView='own';}pageStack=[null];await load();notice('अभिलेख सुरक्षित भयो।');
 }catch(e){snapshot=null;clearEdit();el('records').replaceChildren();el('summary').textContent='';el('entry').hidden=true;notice('Save पुष्टि भएन। अभिलेख पुनः खोल्नुहोस्।');}
 finally{locked(false);}
}
el('kind').addEventListener('change',accounts);
el('cancelEdit').addEventListener('click',()=>{clearEdit();if(snapshot)render();});
el('entry').addEventListener('submit',e=>{e.preventDefault();if(busy||!snapshot||session.role!=='accountant')return;
 try{
  const k=val('kind'),id=editId??crypto.randomUUID(),old=snapshot.records.find(r=>r.id===id);
  if(editId&&(!old||old.revision!==editRevision||snapshot.yearRevision!==editYearRevision||!['draft','returned'].includes(old.status)))throw Error('कारोबार फेरिएको छ। अभिलेख पुनः खोल्नुहोस्।');
  const data={...scope,id,date:val('date'),kind:k,reference:val('reference').trim(),description:val('description').trim(),cashAccountId:val('cash')};
  const zero=id=>/^(?:0|0\.0{1,2})$/.test(val(id).trim())?0:amountToPaisa(val(id).trim());
  let type='transaction';
  if(['income','expense'].includes(k)){amountToPaisa(val('amount').trim());Object.assign(data,{amount:val('amount').trim(),otherAccountId:val('account')});}
  else if(k==='issue'){type='advance';Object.assign(data,{partyId:val('party'),advanceAccountId:val('subAccount'),expenseAccountId:val('account'),amountPaisa:amountToPaisa(val('amount').trim())});}
  else if(k==='receive'){type='deposit';Object.assign(data,{partyId:val('party'),depositAccountId:val('subAccount'),amountPaisa:amountToPaisa(val('amount').trim())});}
  else if(k==='settle'&&linked?.type==='advance'){type='advance';const o=linked.original;Object.assign(data,{advanceId:linked.id,partyId:o.partyId,advanceAccountId:o.advanceAccountId,expenseAccountId:o.expenseAccountId,expensePaisa:zero('settlement'),refundPaisa:zero('refund'),billReference:val('bill').trim()});}
  else if(k==='refund'&&linked?.type==='deposit'){type='deposit';const o=linked.original;Object.assign(data,{depositId:linked.id,partyId:o.partyId,depositAccountId:o.depositAccountId,amountPaisa:amountToPaisa(val('amount').trim())});}
  else throw Error('सम्बन्धित स्वीकृत कारोबार छान्नुहोस्।');
  void act({action:editId?'edit':'create',recordId:id,expectedRevision:editId?editRevision:0,source:{type,data}});
 }catch(e){notice(e.message);}
});
el('login').addEventListener('submit',async e=>{e.preventDefault();if(busy||!client)return;locked(true);const password=val('password');el('password').value='';
 try{if(!validFiscalYear(val('year')))throw Error('आर्थिक वर्ष मिलेन।');session=await client.login({schoolId:val('school'),email:val('email'),password});scope={schoolId:session.schoolId,fiscalYear:val('year')};await load();el('loginPanel').hidden=true;el('workspace').hidden=false;notice('सुरक्षित नमुना अभिलेख खुल्यो।');}
 catch{reset();await client.logout().catch(()=>{});notice('Login वा लेखा अनुमति पुष्टि भएन।');}finally{locked(false);}
});
el('refresh').addEventListener('click',async()=>{if(busy)return;locked(true);try{clearEdit();pageStack=[null];await load();notice('अभिलेख पुनः खोलियो।');}catch{reset();await client.logout().catch(()=>{});notice('Login वा अनुमति समाप्त भयो।');}finally{locked(false);}});
async function changePage(change){
 if(!bounded||busy||!snapshot)return;locked(true);
 try{clearEdit();change();await load();notice('कारोबार सूची खुल्यो।');}
 catch{snapshot=null;pageStack=[null];el('records').replaceChildren();el('entry').hidden=true;el('summary').textContent='';notice('सूची परिवर्तन भयो वा अनुमति समाप्त भयो। अभिलेख पुनः खोल्नुहोस्।');}
 finally{locked(false);}
}
el('recordView').addEventListener('change',()=>{void changePage(()=>{pageView=val('recordView');pageStack=[null];});});
el('pagePrev').addEventListener('click',()=>{if(pageStack.length>1)void changePage(()=>pageStack.pop());});
el('pageNext').addEventListener('click',()=>{if(snapshot?.nextCursor)void changePage(()=>pageStack.push(snapshot.nextCursor));});
async function loadAux(cursor=null){
 if(!bounded||busy||!session)return;
 locked(true);const module=val('auxModule');
 try{
  const page=await request('auxiliary/read',{...scope,module,view:'register',pageSize:25,cursor});
  if(page.schoolId!==scope.schoolId||page.fiscalYear!==scope.fiscalYear||page.role!==session.role||page.module!==module)throw Error('Scope mismatch');
  const report=auxiliaryExcelPage(page);auxPage=page;
  el('auxFundsExcel').hidden=true;if(page.module==='payroll'&&page.rows.length){try{payrollFundExcelPage(page);el('auxFundsExcel').hidden=false;}catch{/* legacy or incomplete lines cannot produce a reliable fund schedule */}}
  const table=document.createElement('table');table.style.borderCollapse='collapse';
  for(const [i,row] of [report.headers.slice(4),...report.rows.map(r=>r.slice(4))].entries()){
   const tr=document.createElement('tr');for(const v of row){const cell=document.createElement(i?'td':'th');cell.textContent=String(v??'');cell.style.padding='8px';cell.style.border='1px solid #d8e5f0';tr.append(cell);}table.append(tr);
  }
  el('auxRows').replaceChildren(table);el('auxStatus').textContent='हालको पृष्ठ '+page.rows.length+' अभिलेख · परीक्षण रिपोर्ट मात्र';
 }catch{clearAux();el('auxStatus').textContent='रिपोर्ट उपलब्ध भएन वा सूची बदलियो। पुनः खोल्नुहोस्।';}
 finally{locked(false);}
}
el('auxModule').addEventListener('change',clearAux);
el('auxLoad').addEventListener('click',()=>{clearAux();void loadAux();});
el('auxNext').addEventListener('click',()=>{if(auxPage?.nextCursor)void loadAux(auxPage.nextCursor);});
el('auxExcel').addEventListener('click',async()=>{
 if(busy||!auxPage||!session)return;locked(true);
 try{await client.reverify();const report=auxiliaryExcelPage(auxPage);const blob=excelWorkbook(report.headers,report.rows,{sheetName:report.sheetName});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=report.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 catch{clearAux();el('auxStatus').textContent='Excel निकाल्न अनुमति पुष्टि भएन।';}finally{locked(false);}
});
el('auxFundsExcel').addEventListener('click',async()=>{
 if(busy||!auxPage||!session||el('auxFundsExcel').hidden)return;locked(true);
 try{await client.reverify();const report=payrollFundExcelPage(auxPage);const blob=excelWorkbook(report.headers,report.rows,{sheetName:report.sheetName});const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=report.filename;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
 catch{clearAux();el('auxStatus').textContent='कोष कट्टी Excel निकाल्न अनुमति वा विवरण मिलेन।';}finally{locked(false);}
});
el('logout').addEventListener('click',async()=>{reset();await client.logout();notice('Logout भयो।');});
const payrollSettings=mountPayrollSettings({request,getContext:()=>session&&scope&&bounded?{session,scope}:null,isBusy:()=>busy,lock:locked});
const monthlyPayroll=mountMonthlyPayroll({request,getContext:()=>session&&scope&&bounded?{session,scope}:null,isBusy:()=>busy,lock:locked});
const payrollDocuments=mountPayrollDocuments({request,getContext:()=>session&&scope&&bounded?{session,scope}:null,isBusy:()=>busy,lock:locked});
const bankSettings=mountBankSettings({request,getContext:()=>session&&scope&&bounded?{session,scope}:null,isBusy:()=>busy,lock:locked});
const bankEvidence=mountBankEvidence({request,getContext:()=>session&&scope&&bounded?{session,scope}:null,isBusy:()=>busy,lock:locked});
const fundEvidence=mountFundEvidence({request,getContext:()=>session&&scope&&bounded?{session,scope}:null,isBusy:()=>busy,lock:locked});
// Navigation only: do not load reports, export, post, or grant permissions.
function updateSalaryNav(){const nav=el('privateSalaryNav');nav.hidden=!bounded||!session||scope?.fiscalYear!=='2083/84';for(const b of nav.querySelectorAll('button[data-private-salary]')){const target=el(b.dataset.target);b.hidden=nav.hidden||!target||target.hidden||(session?.role==='auditor'&&['bank','letter'].includes(b.dataset.report));}}
for(const b of el('privateSalaryNav').querySelectorAll('button[data-private-salary]'))b.addEventListener('click',()=>{if(busy||!session||!bounded||el('privateSalaryNav').hidden||b.hidden)return;const target=el(b.dataset.target);if(!target||target.hidden)return;if(b.dataset.report){const select=el('pdKind');if(![...select.options].some(o=>o.value===b.dataset.report))return;select.value=b.dataset.report;select.dispatchEvent(new Event('change'));}if(b.dataset.target==='fiSettings')el('payrollDocuments').open=true;target.open=true;for(const item of el('privateSalaryNav').querySelectorAll('button'))item.setAttribute('aria-pressed',String(item===b));target.scrollIntoView({block:'start'});});
const privateIntake=mountPrivateIntake({getContext:()=>session&&scope&&bounded&&snapshot?{session,scope,snapshot}:null,verify:()=>client.reverify(),isBusy:()=>busy,lock:locked});
try{client=await connectFinanceIdentity();client.observe(()=>{if(session){reset();notice('Login सत्र समाप्त भयो।');}});for(const event of ['pointerdown','keydown'])document.addEventListener(event,()=>client.touch(),{passive:true});document.addEventListener('visibilitychange',()=>{if(!document.hidden&&session&&!busy)client.reverify().catch(async()=>{reset();await client.logout().catch(()=>{});});});setInterval(()=>{if(session&&!busy&&client.isExpired()){reset();void client.logout();}},30000);locked(false);}catch{notice('Emulator Login जडान भएन।');}
