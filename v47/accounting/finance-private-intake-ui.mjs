// Local browser rehearsal only. Direct writes are limited to the candidate
// immutable proposal and decision paths, never ledger documents.
import {amountToPaisa} from './voucher-draft.mjs';
const fail=()=>{throw Error('सुरक्षित प्रस्तावको अनुमति वा विवरण मिलेन।');};
const packetPattern=/^[a-f0-9]{32}$/;
const userPattern=/^[A-Za-z0-9_-]{1,128}$/;
const datePattern=/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/;
export function mountPrivateIntake({getContext,verify,isBusy,lock}){
 if(location.protocol!=='http:'||location.hostname!=='127.0.0.1')throw Error('Local intake rehearsal only');
 const root=document.getElementById('privateIntake'),el=id=>document.getElementById(id),val=id=>el(id).value;
 root.innerHTML=`<summary>सुरक्षित आय–व्यय प्रस्ताव (परीक्षण)</summary>
 <p>यो प्रस्ताव र स्वीकृति मात्र हो। वास्तविक लेखा Posting वा भुक्तानी होइन।</p>
 <form id="intakeEntry" class="fields" hidden>
 <label>प्रकार<select id="intakeKind"><option value="income">आम्दानी</option><option value="expense">खर्च</option></select></label>
 <label>नेपाली मिति<input id="intakeDate" value="2083-04-01" required></label>
 <label>बैंक / नगद<select id="intakeCash" required></select></label>
 <label>शीर्षक<select id="intakeAccount" required></select></label>
 <label>रकम रु.<input id="intakeAmount" inputmode="decimal" required></label>
 <label>प्रमाण नम्बर<input id="intakeReference" maxlength="100" required></label>
 <label>विवरण<input id="intakeDescription" maxlength="300" required></label>
 <label>अधिकृत स्वीकृतकर्ताको User ID<input id="intakeApprover" maxlength="128" required autocomplete="off"></label>
 <button id="intakeSubmit" type="submit">सुरक्षित प्रस्ताव पठाउनुहोस्</button>
 <button id="intakeNew" type="button" hidden>अर्को नयाँ प्रस्ताव</button></form>
 <form id="intakeLookup" class="fields"><label>प्रस्ताव ID<input id="intakeId" maxlength="32" pattern="[a-f0-9]{32}" required autocomplete="off"></label><button id="intakeLoad" type="submit">प्रस्ताव खोल्नुहोस्</button></form>
 <p id="intakePreview"></p><div class="actions" id="intakeDecision" hidden>
 <button id="intakeApprove" type="button">प्रस्ताव स्वीकृत</button><button id="intakeReject" type="button">प्रस्ताव अस्वीकृत</button></div>
 <p id="intakeStatus" role="status" aria-live="polite"></p>`;
 let pendingId=null,loaded=null,epoch=0;
 const say=t=>{el('intakeStatus').textContent=t;};
 const allowed=c=>c&&c.scope.fiscalYear==='2083/84'&&c.snapshot?.yearStatus==='open'&&!c.snapshot?.subledger&&['accountant','approver'].includes(c.session.role);
 const same=(a,b)=>allowed(a)&&allowed(b)&&a.session===b.session&&a.scope===b.scope;
 function clearLoaded(){loaded=null;el('intakePreview').textContent='';el('intakeDecision').hidden=true;}
 function options(id,rows){const old=val(id);el(id).replaceChildren(...rows.map(a=>{const o=document.createElement('option');o.value=a.id;o.textContent=a.name;return o;}));if(rows.some(a=>a.id===old))el(id).value=old;}
 function accounts(){const c=getContext();if(!allowed(c))return;const rows=c.snapshot.accounts;options('intakeCash',rows.filter(a=>['cash','bank'].includes(a.type)));options('intakeAccount',rows.filter(a=>a.type===val('intakeKind')));}
 function buttonState(){const c=getContext(),busy=isBusy(),ready=allowed(c);
  el('intakeSubmit').disabled=busy||!ready||!!pendingId;
  el('intakeNew').disabled=busy||!ready;
  el('intakeLoad').disabled=busy||!ready;
  const can=ready&&c.session.role==='approver'&&loaded&&loaded.packet.packetId===val('intakeId')&&!loaded.decision;
  el('intakeDecision').hidden=!can;
  el('intakeApprove').disabled=busy||!can;el('intakeReject').disabled=busy||!can;
 }
 function show(){const c=getContext();root.hidden=!allowed(c);el('intakeEntry').hidden=!allowed(c)||c.session.role!=='accountant';if(allowed(c))accounts();buttonState();}
 function reset(){epoch++;pendingId=null;clearLoaded();el('intakeEntry').reset();el('intakeLookup').reset();el('intakeNew').hidden=true;say('');root.open=false;root.hidden=true;buttonState();}
 async function guarded(fn){
  const c=getContext(),generation=epoch;if(isBusy()||!allowed(c))return;
  lock(true);
  const active=()=>{if(epoch!==generation||!same(c,getContext()))fail();};
  try{
   const verified=await verify();active();
   if(verified.uid!==c.session.uid||verified.schoolId!==c.scope.schoolId||verified.role!==c.session.role)fail();
   const cdn='https://www.gstatic.com/firebasejs/11.10.0/';
   const [appSdk,api]=await Promise.all([import(cdn+'firebase-app.js'),import(cdn+'firebase-firestore.js')]);active();
   const app=appSdk.getApps().find(a=>a.name==='smss-v47-finance-identity');
   if(app?.options?.projectId!=='demo-smss-v47-accounting')fail();
   const db=api.getFirestore(app),base='schools/'+c.scope.schoolId;
   await fn({c,api,db,base,active});active();
  }catch{if(epoch===generation&&same(c,getContext())){clearLoaded();say('प्रस्ताव सुरक्षित भएको/नभएको ID बाट रुजु गर्नुहोस्। अनुमति वा विवरण नमिलेको हुन सक्छ।');}}
  finally{lock(false);}
 }
 const paths=(base,id)=>({proposal:base+'/accounting_intake/'+id,decision:base+'/accounting_intake_decisions/'+id});
 async function read({c,api,db,base,active},id){
  if(!packetPattern.test(id))fail();
  const p=paths(base,id);
  const [a,b]=await Promise.all([api.getDocFromServer(api.doc(db,p.proposal)),api.getDocFromServer(api.doc(db,p.decision))]);active();
  if(!a.exists())fail();const packet=a.data(),decision=b.exists()?b.data():null;
  if(packet.packetId!==id||packet.schoolId!==c.scope.schoolId||packet.fiscalYear!==c.scope.fiscalYear||
    (c.session.role==='accountant'?packet.makerUid!==c.session.uid:packet.approverUid!==c.session.uid))fail();
  if(decision&&(['schoolId','fiscalYear','packetId','makerUid','approverUid'].some(k=>decision[k]!==packet[k])||!['approve','reject'].includes(decision.decision)))fail();
  loaded={packet,decision};
  const s=packet.source;
  el('intakePreview').textContent=[s.kind==='income'?'आम्दानी':'खर्च',s.date,s.reference,s.description,'रु. '+(s.amountPaisa/100).toFixed(2),'खाता '+s.cashAccountId+' / '+s.otherAccountId,decision?.decision==='approve'?'प्रस्ताव स्वीकृत (Posting भएको छैन)':decision?.decision==='reject'?'प्रस्ताव अस्वीकृत':'स्वीकृतिको प्रतीक्षामा'].join(' · ');
  buttonState();
 }
 el('intakeKind').addEventListener('change',accounts);
 el('intakeId').addEventListener('input',()=>{clearLoaded();buttonState();});
 el('intakeEntry').addEventListener('submit',e=>{e.preventDefault();void guarded(async args=>{
  const {c,api,db,base,active}=args;if(c.session.role!=='accountant'||pendingId)fail();
  const approverUid=val('intakeApprover').trim(),source={kind:val('intakeKind'),amountPaisa:amountToPaisa(val('intakeAmount').trim()),date:val('intakeDate'),reference:val('intakeReference').trim(),description:val('intakeDescription').trim(),cashAccountId:val('intakeCash'),otherAccountId:val('intakeAccount')};
  if(!userPattern.test(approverUid)||approverUid===c.session.uid||!datePattern.test(source.date)||!source.reference||!source.description||source.amountPaisa>1000000000000||!['income','expense'].includes(source.kind)||!source.cashAccountId||!source.otherAccountId||source.cashAccountId===source.otherAccountId)fail();
  const id=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  pendingId=id;el('intakeId').value=id;el('intakeNew').hidden=false;clearLoaded();say('प्रस्ताव ID: '+id+' — रुजु गर्नुहोस्।');
  await api.setDoc(api.doc(db,paths(base,id).proposal),{...c.scope,packetId:id,makerUid:c.session.uid,approverUid,source,schema:'ordinary-intake-candidate-v1',createdAt:api.serverTimestamp()});active();
  await read(args,id);say('प्रस्ताव सुरक्षित भयो। ID अधिकृत स्वीकृतकर्तालाई निजी रूपमा दिनुहोस्।');
 });});
 el('intakeNew').addEventListener('click',()=>{if(isBusy())return;pendingId=null;clearLoaded();el('intakeEntry').reset();el('intakeLookup').reset();el('intakeNew').hidden=true;say('');accounts();buttonState();});
 el('intakeLookup').addEventListener('submit',e=>{e.preventDefault();clearLoaded();void guarded(async args=>{await read(args,val('intakeId'));say('प्रस्ताव खुल्यो।');});});
 function decide(decision){void guarded(async args=>{
  const {c,api,db,base,active}=args,id=val('intakeId');
  if(c.session.role!=='approver'||!loaded||loaded.packet.packetId!==id||loaded.decision)fail();
  const {packet}=loaded;
  await api.setDoc(api.doc(db,paths(base,id).decision),{schoolId:packet.schoolId,fiscalYear:packet.fiscalYear,packetId:id,makerUid:packet.makerUid,approverUid:packet.approverUid,decision,createdAt:api.serverTimestamp()});active();
  await read(args,id);say('निर्णय सुरक्षित भयो। वास्तविक Posting भएको छैन।');
 });}
 el('intakeApprove').addEventListener('click',()=>decide('approve'));
 el('intakeReject').addEventListener('click',()=>decide('reject'));
 return {show,reset,buttonState};
}
