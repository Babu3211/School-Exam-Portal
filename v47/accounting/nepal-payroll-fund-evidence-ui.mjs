// Fund evidence form for synthetic emulator only.
import {amountToPaisa} from './voucher-draft.mjs';
const el=id=>document.getElementById(id),val=id=>el(id).value,fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const node=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'],status={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता',approved:'स्वीकृत'};
export function mountFundEvidence({request,getContext,isBusy,lock}){
 const root=el('fundEvidence');
 root.innerHTML=`<summary>Fund Deposit Evidence — कोष दाखिला प्रमाण</summary><p>परीक्षण मात्र। पूर्ण मासिक कट्टी र योगदानको प्रमाण राख्ने; वास्तविक रकम दाखिला होइन।</p><label>महिना<select id="feMonth"></select></label><button type="button" id="feLoad">कोष विवरण खोल्नुहोस्</button><p id="feStatus" role="status"></p><div id="feList"></div><label>शीर्षक<select id="feFund"></select></label><div id="feSummary"></div><form id="feForm" hidden><div class="fields"><label>दाखिला मिति<input id="feDate" required placeholder="2083-04-30"></label><label>रकम प्राप्त गर्ने संस्था / खाता<input id="feRecipient" required maxlength="200"></label><label>रसिद नम्बर<input id="feReceipt" required maxlength="200"></label><label>बैंक / लेखा प्रमाण सन्दर्भ<input id="feStatement" required maxlength="200"></label><label>प्रमाणअनुसार रकम रु.<input id="feAmount" required inputmode="decimal"></label></div><p id="feDifference"></p><button type="submit" id="feSave">कोष प्रमाण सुरक्षित गर्नुहोस्</button></form><div id="feRecord"></div>`;
 let page=null;
 for(const [i,name] of months.entries()){const o=node('option',name);o.value=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');el('feMonth').append(o);}
 const msg=t=>el('feStatus').textContent=t,selected=()=>page?.rows.find(r=>r.fundId===val('feFund'));
 function clear(){page=null;el('feForm').reset();el('feForm').hidden=true;for(const id of ['feList','feFund','feSummary','feRecord','feDifference'])el(id).replaceChildren();msg('');}
 function reset(){clear();el('feMonth').value='2083-04';root.hidden=true;root.open=false;}
 function show(){const c=getContext();root.hidden=!c||c.scope.fiscalYear!=='2083/84';}
 function buttonState(){el('feSave').disabled=isBusy()||!selected()||el('feForm').hidden;}
 function difference(){const r=selected();if(!r)return;try{el('feDifference').textContent='रकम फरक रु. '+fmt(amountToPaisa(val('feAmount').trim())-r.totalPaisa);}catch{el('feDifference').textContent='प्रमाणअनुसार रकम लेख्नुहोस्।';}}
 function renderSelected(){
  const r=selected(),c=getContext(),body=el('feRecord');el('feForm').reset();el('feForm').hidden=true;el('feSummary').replaceChildren();body.replaceChildren();el('feDifference').textContent='';
  if(!r||!c){buttonState();return;}
  el('feSummary').replaceChildren(node('p',r.fundName),node('p','कर्मचारी कट्टी रु. '+fmt(r.employeePaisa)),node('p','संस्था योगदान रु. '+fmt(r.employerPaisa)),node('p','जम्मा दाखिला गर्नुपर्ने रु. '+fmt(r.totalPaisa)));
  const old=r.record;el('feForm').hidden=!(c.session.role==='accountant'&&page.complete&&page.yearStatus==='open'&&r.totalPaisa>0&&(!old||old.own&&['draft','returned'].includes(old.status)));
  el('feAmount').value=String(r.totalPaisa/100);
  if(old){body.append(node('h3','कोष प्रमाण · '+status[old.status]),node('p','प्राप्तकर्ता: '+old.evidence.recipient),node('p','दाखिला मिति: '+old.evidence.depositDate),node('p','रसिद: '+old.evidence.receiptReference),node('p','प्रमाण रकम रु. '+fmt(old.totalPaisa)));if(old.reason)body.append(node('p',old.reason));
   for(const [id,v] of Object.entries({feDate:old.evidence.depositDate,feRecipient:old.evidence.recipient,feReceipt:old.evidence.receiptReference,feStatement:old.evidence.statementReference,feAmount:old.evidence.confirmedPaisa/100}))el(id).value=String(v);
   const actions=node('div');actions.className='actions';const b=(label,fn)=>{const x=node('button',label);x.type='button';x.disabled=isBusy();x.addEventListener('click',fn);actions.append(x);};
   if(page.yearStatus==='open'&&c.session.role==='accountant'&&old.own&&['draft','returned'].includes(old.status))b('कोष प्रमाण स्वीकृतिका लागि पठाउनुहोस्',()=>void commit('submit'));
   if(page.yearStatus==='open'&&c.session.role==='approver'&&!old.own&&old.status==='submitted'){b('कोष प्रमाण स्वीकृत गर्नुहोस्',()=>void commit('approve'));b('कोष प्रमाण फिर्ता गर्नुहोस्',()=>{const reason=prompt('फिर्ताको कारण');if(reason?.trim())void commit('return',undefined,reason.trim());});}body.append(actions);
  }difference();buttonState();
 }
 function render(preferred){el('feList').replaceChildren(node('p',page.complete?'सम्पूर्ण महिनाको कट्टी':'पूर्ण तलब स्वीकृति बाँकी'),...page.rows.map(r=>node('p',r.fundName+' · रु. '+fmt(r.totalPaisa)+' · '+(r.record?status[r.record.status]:'प्रमाण उपलब्ध छैन'))));el('feFund').replaceChildren(...page.rows.map(r=>{const o=node('option',r.fundName);o.value=r.fundId;return o;}));if(page.rows.some(r=>r.fundId===preferred))el('feFund').value=preferred;renderSelected();}
 async function load(preferred=val('feFund')){const c=getContext(),month=val('feMonth');if(!c||isBusy())return;lock(true);try{const p=await request('payroll/fund-evidence/read',{...c.scope,month});if(p.format!=='smss-payroll-fund-evidence-read-v1'||p.schoolId!==c.scope.schoolId||p.fiscalYear!==c.scope.fiscalYear||p.role!==c.session.role||p.month!==month||p.remittanceAuthorized!==false||month!==val('feMonth'))throw Error('scope');page=p;render(preferred);msg('कोष प्रमाण अभिलेख खुल्यो।');}catch{clear();msg('कोष प्रमाण उपलब्ध भएन।');}finally{lock(false);buttonState();}}
 async function commit(action,evidence,reason){const c=getContext(),r=selected();if(!c||!r||isBusy()||page.month!==val('feMonth'))return;lock(true);try{const p=await request('payroll/fund-evidence/transaction',{...c.scope,month:page.month,fundId:r.fundId,action,expectedRevision:r.record?.revision??0,...(evidence?{evidence}:{}),...(reason?{reason}:{})});if(p.format!=='smss-payroll-fund-evidence-v1'||p.remittanceAuthorized!==false||p.record.fundId!==r.fundId||p.record.month!==page.month)throw Error('receipt');lock(false);await load(r.fundId);if(page)msg('कोष प्रमाण सुरक्षित भयो।');}catch{clear();msg('कोष प्रमाण पुष्टि भएन। पुनः खोल्नुहोस्।');}finally{lock(false);buttonState();}}
 el('feLoad').addEventListener('click',()=>void load());el('feMonth').addEventListener('change',()=>{clear();buttonState();});el('feFund').addEventListener('change',renderSelected);el('feAmount').addEventListener('input',difference);
 el('feForm').addEventListener('submit',e=>{e.preventDefault();const r=selected();if(!r||isBusy())return;try{const confirmedPaisa=amountToPaisa(val('feAmount').trim());if(confirmedPaisa!==r.totalPaisa)throw Error('दाखिला प्रमाण र कोषको जम्मा रकम मिलेन।');void commit(r.record?'edit':'create',{depositDate:val('feDate').trim(),recipient:val('feRecipient').trim(),receiptReference:val('feReceipt').trim(),statementReference:val('feStatement').trim(),confirmedPaisa});}catch(e){msg(e.message);}});
 return {reset,show,buttonState};
}
