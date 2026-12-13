// Bank directory setup for the local synthetic emulator. No live bank link.
const el=id=>document.getElementById(id),val=id=>el(id).value;
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const labels={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता',approved:'स्वीकृत'};
export function mountBankSettings({request,getContext,isBusy,lock}){
 const root=el('bankSettings');root.innerHTML=`<summary>Bank Account Settings — बैंक खाता सेटिङ</summary>
 <p>परीक्षण मात्र। बैंकको प्रमाणसँग मिलाएर स्वीकृत गर्नुहोस्। वास्तविक खाता विवरण नराख्नुहोस्।</p>
 <label>सेटिङ सूची<select id="bsView"></select></label><div class="actions"><button id="bsLoad" type="button">बैंक सेटिङ खोल्नुहोस्</button><button id="bsNext" type="button" disabled>अर्को पृष्ठ</button></div>
 <p id="bsMessage" role="status"></p><div id="bsDirectory"></div>
 <form id="bsForm" hidden><h3>बैंक खाता प्रस्ताव</h3><div class="fields">
 <label>खाता प्रकार<select id="bsKind"><option value="school">विद्यालयको खाता</option><option value="staff">शिक्षक / कर्मचारीको खाता</option></select></label>
 <label id="bsStaffField" hidden>शिक्षक / कर्मचारी<select id="bsStaff"></select></label>
 <label>खातावालाको नाम<input id="bsName" required maxlength="200"></label>
 <label>बैंकको नाम<input id="bsBank" required maxlength="200"></label>
 <label>शाखा<input id="bsBranch" required maxlength="200"></label>
 <label>खाता नम्बर<input id="bsNumber" required pattern="[A-Za-z0-9-]{4,40}" maxlength="40" autocomplete="off"></label>
 <label>खाता पुष्टि प्रमाण<input id="bsEvidence" required maxlength="200"></label>
 </div><div class="actions"><button id="bsSave" type="submit">खाता प्रस्ताव सुरक्षित गर्नुहोस्</button><button id="bsCancel" type="button" hidden>रद्द गर्नुहोस्</button></div></form><div id="bsRows"></div>`;
 let page=null,edit=null;
 const msg=t=>el('bsMessage').textContent=t;
 function options(id,rows){const s=el(id),old=s.value;s.replaceChildren(...rows.map(r=>{const o=node('option',r.name);o.value=r.id;return o;}));if(rows.some(r=>r.id===old))s.value=old;}
 function fields(){el('bsStaffField').hidden=val('bsKind')!=='staff';el('bsStaff').required=val('bsKind')==='staff';}
 function clearForm(){edit=null;el('bsForm').reset();el('bsKind').disabled=false;el('bsStaff').disabled=false;el('bsCancel').hidden=true;el('bsSave').textContent='खाता प्रस्ताव सुरक्षित गर्नुहोस्';fields();}
 function reset(){page=null;clearForm();el('bsRows').replaceChildren();el('bsDirectory').replaceChildren();el('bsStaff').replaceChildren();el('bsView').replaceChildren();el('bsForm').hidden=true;root.open=false;root.hidden=true;msg('');buttonState();}
 function show(){const c=getContext();root.hidden=!c||c.scope.fiscalYear!=='2083/84'||!['accountant','approver'].includes(c.session.role);if(root.hidden)return;options('bsView',(c.session.role==='accountant'?[['own','आफ्ना प्रस्ताव'],['approved','स्वीकृत प्रस्ताव']]:[['submitted','स्वीकृतिका लागि पेश'],['approved','स्वीकृत प्रस्ताव']]).map(([id,name])=>({id,name})));}
 function buttonState(){el('bsNext').disabled=isBusy()||!page?.nextCursor;}
 function nameOf(t){return t.kind==='school'?'विद्यालयको खाता':page.staff.find(s=>s.id===t.staffId)?.name??t.staffId;}
 function render(){const c=getContext(),d=el('bsDirectory');d.replaceChildren(node('h3','हाल स्वीकृत बैंक खाताहरू'));
  const a=page.directory.schoolAccount;d.append(node('p',a?'विद्यालय · '+a.bankName+' · '+a.branch+' · ••••'+a.accountSuffix:'विद्यालयको स्वीकृत खाता बाँकी'));
  for(const s of page.staff){const b=page.directory.staffAccounts.find(x=>x.staffId===s.id);d.append(node('p',s.name+' · '+(b?b.bankName+' · ••••'+b.accountSuffix:'स्वीकृत खाता बाँकी')));}
  el('bsRows').replaceChildren();for(const r of page.rows){const card=node('article');card.append(node('h3',nameOf(r.target)+' · '+labels[r.status]),node('p',r.account.accountName+' · '+r.account.bankName+' · '+r.account.branch+' · ••••'+r.account.accountNumber.slice(-4)),node('p','प्रमाण: '+r.account.verificationReference));
   if(r.reason)card.append(node('p',r.reason));
   const reveal=node('button','खाता नम्बर हेर्नुहोस्');reveal.type='button';reveal.disabled=isBusy();const number=node('p','');number.hidden=true;reveal.addEventListener('click',()=>{number.hidden=!number.hidden;number.textContent=number.hidden?'':r.account.accountNumber;});card.append(reveal,number);
   const actions=node('div');actions.className='actions';const b=(label,fn)=>{const x=node('button',label);x.type='button';x.disabled=isBusy();x.addEventListener('click',fn);actions.append(x);};
   if(page.yearStatus==='open'&&c.session.role==='accountant'&&r.own&&['draft','returned'].includes(r.status)){b('खाता सच्याउनुहोस्',()=>editRow(r));b('खाता स्वीकृतिका लागि पठाउनुहोस्',()=>void commit('submit',r));}
   if(page.yearStatus==='open'&&c.session.role==='approver'&&!r.own&&r.status==='submitted'){b('खाता स्वीकृत गर्नुहोस्',()=>void commit('approve',r));b('खाता फिर्ता पठाउनुहोस्',()=>{const reason=prompt('फिर्ताको कारण');if(reason?.trim())void commit('return',r,undefined,undefined,reason.trim());});}card.append(actions);el('bsRows').append(card);
  }
 }
 async function load(cursor=null){const c=getContext();if(!c||isBusy())return;lock(true);try{const p=await request('payroll/bank/read',{...c.scope,view:val('bsView'),pageSize:25,cursor});if(p.format!=='smss-bank-setting-page-v1'||p.schoolId!==c.scope.schoolId||p.fiscalYear!==c.scope.fiscalYear||p.role!==c.session.role||p.view!==val('bsView')||p.paymentAuthorized!==false)throw Error('scope');
  page=p;clearForm();options('bsStaff',p.staff);el('bsForm').hidden=!(p.yearStatus==='open'&&p.role==='accountant'&&p.view==='own');render();msg('बैंक सेटिङ खुल्यो।');
 }catch{page=null;clearForm();el('bsForm').hidden=true;el('bsRows').replaceChildren();el('bsDirectory').replaceChildren();msg('बैंक सेटिङ उपलब्ध भएन।');}finally{lock(false);buttonState();}}
 function editRow(r){if(isBusy()||!page)return;clearForm();edit=r;el('bsKind').value=r.target.kind;el('bsStaff').value=r.target.staffId??'';el('bsKind').disabled=true;el('bsStaff').disabled=true;for(const [key,v] of Object.entries({bsName:r.account.accountName,bsBank:r.account.bankName,bsBranch:r.account.branch,bsNumber:r.account.accountNumber,bsEvidence:r.account.verificationReference}))el(key).value=v;el('bsSave').textContent='संशोधन सुरक्षित गर्नुहोस्';el('bsCancel').hidden=false;fields();}
 async function commit(action,r,target,account,reason){const c=getContext();if(!c||!page||isBusy())return;lock(true);try{const p=await request('payroll/bank/transaction',{...c.scope,recordId:r.id,action,expectedRevision:r.revision,...(target?{target,account}:{}),...(reason?{reason}:{})});if(p.format!=='smss-bank-setting-receipt-v1'||p.recordId!==r.id||p.paymentAuthorized!==false)throw Error('receipt');clearForm();lock(false);await load();if(page)msg('बैंक सेटिङ सुरक्षित भयो।');}catch{page=null;clearForm();el('bsForm').hidden=true;el('bsRows').replaceChildren();el('bsDirectory').replaceChildren();msg('खाता पुष्टि भएन। पुनः खोल्नुहोस्।');}finally{lock(false);buttonState();}}
 el('bsKind').addEventListener('change',fields);el('bsLoad').addEventListener('click',()=>void load());el('bsView').addEventListener('change',()=>void load());el('bsNext').addEventListener('click',()=>{if(page?.nextCursor)void load(page.nextCursor);});el('bsCancel').addEventListener('click',clearForm);
 el('bsForm').addEventListener('submit',e=>{e.preventDefault();if(isBusy()||!page)return;const kind=val('bsKind'),target={kind,...(kind==='staff'?{staffId:val('bsStaff')}:{})},account={accountName:val('bsName').trim(),bankName:val('bsBank').trim(),branch:val('bsBranch').trim(),accountNumber:val('bsNumber').trim(),verificationReference:val('bsEvidence').trim()};void commit(edit?'edit':'create',{id:edit?.id??crypto.randomUUID(),revision:edit?.revision??0},target,account);});
 return {reset,show,buttonState};
}
