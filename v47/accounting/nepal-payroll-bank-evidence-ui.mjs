// Local synthetic bank evidence entry. No bank connection or upload.
import {amountToPaisa} from './voucher-draft.mjs';
const el=id=>document.getElementById(id),val=id=>el(id).value,fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'];
const statuses={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता',approved:'स्वीकृत'};
export function mountBankEvidence({request,getContext,isBusy,lock}){
 const root=el('bankEvidence');root.innerHTML=`<summary>Bank Payment Evidence — बैंक भुक्तानी प्रमाण</summary><p>परीक्षण मात्र। बैंकले दिएको प्रमाणको अभिलेख हो; रकम पठाउने सुविधा होइन।</p><label>महिना<select id="beMonth"></select></label><div class="actions"><button id="beLoad" type="button">प्रमाण अभिलेख खोल्नुहोस्</button></div><p id="beStatus" role="status"></p><div id="beSummary"></div><form id="beForm" hidden><div class="fields"><label>जम्मा मिति (वि.सं.)<input id="beDate" required placeholder="2083-04-30"></label><label>बैंक कारोबार प्रमाण नम्बर<input id="beReference" required maxlength="200"></label><label>बैंक स्टेटमेन्ट सन्दर्भ<input id="beStatement" required maxlength="200"></label><label>प्रमाणअनुसार जम्मा रकम रु.<input id="beAmount" required inputmode="decimal"></label></div><p id="beDifference"></p><div class="actions"><button id="beSave" type="submit">प्रमाण सुरक्षित गर्नुहोस्</button></div></form><div id="beRecord"></div>`;
 let page=null;
 for(const [i,name] of months.entries()){const o=node('option',name);o.value=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');el('beMonth').append(o);}
 const msg=t=>el('beStatus').textContent=t;
 function clear(){page=null;el('beForm').reset();el('beForm').hidden=true;el('beSummary').replaceChildren();el('beRecord').replaceChildren();el('beDifference').textContent='';msg('');}
 function reset(){clear();el('beMonth').value='2083-04';root.hidden=true;root.open=false;}
 function show(){const c=getContext();root.hidden=!c||c.scope.fiscalYear!=='2083/84';}
 function difference(){if(!page)return;try{const n=amountToPaisa(val('beAmount').trim());el('beDifference').textContent='रकम फरक रु. '+fmt(n-page.approvedNetPaisa);}catch{el('beDifference').textContent='प्रमाणअनुसार रकम लेख्नुहोस्।';}}
 function buttonState(){el('beSave').disabled=isBusy()||!page||el('beForm').hidden;}
 function render(){
  const c=getContext(),r=page.record,body=el('beRecord');
  el('beSummary').replaceChildren(node('p','स्वीकृत खुद तलब रु. '+fmt(page.approvedNetPaisa)),node('p',page.complete?(page.bankReady||c.session.role==='auditor'?'सम्पूर्ण तलब स्वीकृत':'बैंक खाता सेटिङ बाँकी'):'तलब स्वीकृति बाँकी'));
  body.replaceChildren();el('beForm').reset();el('beForm').hidden=!(c.session.role==='accountant'&&page.complete&&page.bankReady&&page.yearStatus==='open'&&page.approvedNetPaisa>0&&(!r||r.own&&['draft','returned'].includes(r.status)));
  if(!r){el('beAmount').value=String(page.approvedNetPaisa/100);difference();return;}
  body.append(node('h3','बैंक प्रमाण · '+statuses[r.status]),node('p','जम्मा मिति: '+r.evidence.depositDate),node('p','बैंक प्रमाण: '+r.evidence.bankReference),node('p','स्टेटमेन्ट: '+r.evidence.statementReference),node('p','प्रमाणअनुसार रकम रु. '+fmt(r.totalPaisa)));
  if(r.reason)body.append(node('p',r.reason));
  for(const [id,v] of Object.entries({beDate:r.evidence.depositDate,beReference:r.evidence.bankReference,beStatement:r.evidence.statementReference,beAmount:r.evidence.confirmedPaisa/100}))el(id).value=String(v);
  difference();const actions=node('div');actions.className='actions';
  const b=(label,fn)=>{const n=node('button',label);n.type='button';n.disabled=isBusy();n.addEventListener('click',fn);actions.append(n);};
  if(page.yearStatus==='open'&&c.session.role==='accountant'&&r.own&&['draft','returned'].includes(r.status))b('प्रमाण स्वीकृतिका लागि पठाउनुहोस्',()=>void commit('submit'));
  if(page.yearStatus==='open'&&c.session.role==='approver'&&!r.own&&r.status==='submitted'){b('प्रमाण स्वीकृत गर्नुहोस्',()=>void commit('approve'));b('प्रमाण फिर्ता गर्नुहोस्',()=>{const reason=prompt('फिर्ताको कारण');if(reason?.trim())void commit('return',undefined,reason.trim());});}
  body.append(actions);
 }
 async function load(){const c=getContext(),month=val('beMonth');if(!c||isBusy())return;lock(true);try{const p=await request('payroll/evidence/read',{...c.scope,month});if(p.format!=='smss-payroll-bank-evidence-read-v1'||p.schoolId!==c.scope.schoolId||p.fiscalYear!==c.scope.fiscalYear||p.month!==month||p.role!==c.session.role||p.paymentAuthorized!==false||month!==val('beMonth'))throw Error('scope');page=p;render();msg('बैंक प्रमाण अभिलेख खुल्यो।');}catch{clear();msg('बैंक प्रमाण उपलब्ध भएन।');}finally{lock(false);buttonState();}}
 async function commit(action,evidence,reason){const c=getContext();if(!c||!page||isBusy()||page.month!==val('beMonth'))return;lock(true);try{const p=await request('payroll/evidence/transaction',{...c.scope,month:page.month,action,expectedRevision:page.record?.revision??0,...(evidence?{evidence}:{}),...(reason?{reason}:{})});if(p.format!=='smss-payroll-bank-evidence-v1'||p.paymentAuthorized!==false||p.record.month!==page.month)throw Error('receipt');lock(false);await load();if(page)msg('बैंक प्रमाण सुरक्षित भयो।');}catch{clear();msg('प्रमाण सुरक्षित भएन। पुनः खोली रकम र विवरण मिलाउनुहोस्।');}finally{lock(false);buttonState();}}
 el('beLoad').addEventListener('click',()=>void load());el('beMonth').addEventListener('change',()=>{clear();buttonState();});el('beAmount').addEventListener('input',difference);
 el('beForm').addEventListener('submit',e=>{e.preventDefault();if(!page||isBusy())return;try{const confirmedPaisa=amountToPaisa(val('beAmount').trim());if(confirmedPaisa!==page.approvedNetPaisa)throw Error('स्वीकृत खुद तलब र बैंक प्रमाण रकम मिलेन।');void commit(page.record?'edit':'create',{depositDate:val('beDate').trim(),bankReference:val('beReference').trim(),statementReference:val('beStatement').trim(),confirmedPaisa});}catch(e){msg(e.message);}});
 return {reset,show,buttonState};
}
