// Shared salary form. The private emulator owns approval and validation; the public sample adapter has no persistence or approval.
import {amountToPaisa} from './voucher-draft.mjs';
const el=id=>document.getElementById(id),val=id=>el(id).value,fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'].map((name,i)=>({id:(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'),name}));
const statusNames={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता',approved:'स्वीकृत'};
export function mountPayrollSettings({request,getContext,isBusy,lock,sampleOnly=false}){
 const root=el('payrollSettings');root.innerHTML=`<summary>Payroll Settings — तलब सेटिङ २०८३/८४</summary>
 <p>सरकारी दर लागू हुने प्रमाण वा स्वीकृत निश्चित तलब राख्नुहोस्। यो परीक्षण मात्र हो।</p>
 <label>सेटिङ सूची<select id="psView"></select></label>
 <div class="actions"><button id="psLoad" type="button">सेटिङ खोल्नुहोस्</button><button id="psNext" type="button" disabled>अर्को पृष्ठ</button></div>
 <form id="psForm" hidden><h3>नयाँ तलब सेटिङ</h3><div class="fields">
 <label>शिक्षक / कर्मचारी<select id="psStaff" required></select></label><label>नियुक्ति प्रकार<select id="psAppointment" required></select></label>
 <label>लागू हुने महिना<select id="psFrom"></select></label><label>अन्तिम महिना<select id="psTo"></select></label>
 <label>नियुक्ति प्रमाण<input id="psAppointmentRef" required maxlength="300"></label><label>तलब निर्णय / निकासा प्रमाण<input id="psDecisionRef" required maxlength="300"></label>
 <label>तलबको आधार<select id="psBasis"><option value="annex7">सरकारी अनुसूची–७</option><option value="fixed">स्वीकृत निश्चित रकम</option></select></label>
 <label id="psScaleField">तह तथा श्रेणी<select id="psScale"></select></label><label id="psGradeField">प्राप्त ग्रेड<input id="psGrade" type="number" min="0" value="0"></label><label id="psEligibilityField">सरकारी तलबमान लागू हुने प्रमाण<input id="psEligibility" maxlength="300"></label>
 <label id="psFixedField" hidden>मासिक निश्चित तलब रु.<input id="psFixed" inputmode="decimal"></label>
 <label id="psIncentiveField">प्रोत्साहन भत्ता<select id="psIncentive"><option value="no">लागू छैन</option><option value="yes">प्रमाणअनुसार लागू</option></select></label><label id="psIncentiveRefField" hidden>प्रोत्साहन लागू हुने प्रमाण<input id="psIncentiveRef" maxlength="300"></label>
 </div><p id="psBase"></p><h3>भत्ता तथा कट्टी (प्रमाणअनुसार)</h3><div id="psRules"></div><div class="actions"><button type="button" id="psAddRule">शीर्षक थप्नुहोस्</button></div>
 <div class="actions"><button id="psSave" type="submit">तलब सेटिङ सुरक्षित गर्नुहोस्</button><button id="psCancel" type="button" hidden>रद्द गर्नुहोस्</button></div></form>
 <p id="psMessage" role="status"></p><div id="psRows"></div>`;
 let page=null,edit=null,catalog=null;
 function options(target,rows,value){const o=typeof target==='string'?el(target):target;o.replaceChildren(...rows.map(r=>{const n=node('option',r.name);n.value=r.id;return n;}));if(value!==undefined)o.value=value;}
 function updateFields(){
  const govt=val('psBasis')==='annex7',scale=catalog?.scales.find(s=>s.id===val('psScale'));
  for(const id of ['psScaleField','psGradeField','psEligibilityField','psIncentiveField'])el(id).hidden=!govt;
  el('psFixedField').hidden=govt;el('psIncentiveRefField').hidden=!(govt&&val('psIncentive')==='yes');
  el('psFixed').required=!govt;el('psEligibility').required=govt;el('psIncentiveRef').required=govt&&val('psIncentive')==='yes';
  el('psGrade').max=String(scale?.maxGrades??0);
  const grade=Number(val('psGrade'));
  el('psBase').textContent=govt&&scale&&Number.isInteger(grade)&&grade>=0&&grade<=scale.maxGrades?'सुरु तलब रु. '+fmt(scale.basePaisa)+' · ग्रेडसहित रु. '+fmt(scale.basePaisa+grade*scale.gradePaisa):'';
 }
 function ruleRow(rule={}){
  if(el('psRules').children.length>=40)return;
  const card=node('article');card.className='fields';
  const fields={};
  const field=(name,tag,label,rows)=>{const l=node('label',label),x=node(tag);x.dataset.field=name;if(rows)options(x,rows);l.append(x);card.append(l);fields[name]=x;return x;};
  field('component','select','शीर्षक',catalog.components.filter(c=>!['grade','incentive'].includes(c.id)));
  field('method','select','गणना',[{id:'fixed',name:'निश्चित रु.'},{id:'rate',name:'प्रतिशत'}]);
  const amount=field('amount','input','रकम / प्रतिशत');amount.inputMode='decimal';amount.required=true;
  field('basis','select','प्रतिशतको आधार',[{id:'base',name:'मूल तलब'},{id:'basePlusGrade',name:'मूल तलब + ग्रेड'}]);
  field('prorate','select','आंशिक महिना',[{id:'no',name:'पूरै रकम'},{id:'yes',name:'अनुपातमा'}]);
  field('month','select','लागू महिना',[{id:'',name:'हरेक महिना'},...months]);
  const evidence=field('reference','input','निर्णय प्रमाण');evidence.required=true;evidence.maxLength=300;
  for(const [key,value] of Object.entries({component:rule.componentId,method:rule.method,amount:rule.method==='rate'?rule.basisPoints/100:rule.amountPaisa===undefined?'':rule.amountPaisa/100,basis:rule.basis,prorate:rule.prorate?'yes':'no',month:rule.month??'',reference:rule.reference}))if(value!==undefined)fields[key].value=String(value);
  const refresh=()=>{fields.basis.parentElement.hidden=fields.method.value!=='rate';};fields.method.addEventListener('change',refresh);refresh();
  const remove=node('button','हटाउनुहोस्');remove.type='button';remove.addEventListener('click',()=>card.remove());card.append(remove);el('psRules').append(card);
 }
 function clearForm(){edit=null;el('psForm').reset();el('psStaff').disabled=false;el('psRules').replaceChildren();el('psCancel').hidden=true;el('psSave').textContent=sampleOnly?'नमुना सेटिङ बनाउनुहोस्':'तलब सेटिङ सुरक्षित गर्नुहोस्';if(catalog){el('psFrom').value='2083-04';el('psTo').value='2084-03';updateFields();}}
 function reset(){page=null;catalog=null;clearForm();el('psRows').replaceChildren();el('psMessage').textContent='';el('psForm').hidden=true;el('psNext').disabled=true;root.open=false;root.hidden=true;}
 function show(){const c=getContext();root.hidden=!c||c.scope.fiscalYear!=='2083/84';if(root.hidden)return;const choices=sampleOnly?[{id:'own',name:'नमुना तलब सेटिङ'}]:c.session.role==='accountant'?[{id:'own',name:'आफ्ना सेटिङ'},{id:'approved',name:'स्वीकृत सेटिङ'}]:c.session.role==='approver'?[{id:'submitted',name:'स्वीकृतिका लागि पेश'},{id:'approved',name:'स्वीकृत सेटिङ'}]:[{id:'approved',name:'स्वीकृत सेटिङ'}];if(!el('psView').options.length||!choices.some(x=>x.id===val('psView')))options('psView',choices);}
 function buttonState(){el('psNext').disabled=isBusy()||!page?.nextCursor;}
 async function load(cursor=null){
  const c=getContext();if(!c||isBusy())return;lock(true);
  try{const data=await request('payroll/profile/read',{...c.scope,view:val('psView'),pageSize:25,cursor});
   if(data.format!=='smss-payroll-profile-page-v1'||data.schoolId!==c.scope.schoolId||data.fiscalYear!==c.scope.fiscalYear||data.role!==c.session.role||data.view!==val('psView'))throw Error('scope');
   page=data;catalog=data.role==='accountant'?data:null;clearForm();
   if(catalog){options('psStaff',catalog.staff);options('psAppointment',Object.entries(catalog.appointments).map(([id,name])=>({id,name})));options('psScale',catalog.scales);options('psFrom',months,'2083-04');options('psTo',months,'2084-03');updateFields();}
   el('psForm').hidden=!(catalog&&data.yearStatus==='open'&&data.view==='own');
   render();el('psMessage').textContent='तलब सेटिङ खुल्यो।';
  }catch{page=null;catalog=null;el('psForm').hidden=true;el('psRows').replaceChildren();el('psMessage').textContent='तलब सेटिङ उपलब्ध भएन वा अनुमति फेरियो।';}
  finally{lock(false);buttonState();}
 }
 function render(){
  const c=getContext();el('psRows').replaceChildren();
  for(const r of page.rows){
   const p=r.profile,card=node('article'),staff=catalog?.staff.find(s=>s.id===p.staffId)?.name??r.staffName??p.staffId;
   card.append(node('h3',staff+' · '+statusNames[r.status]),node('p',p.appointment+' · '+p.fromMonth+' – '+p.toMonth),node('p',p.payBasis==='fixed'?'निश्चित तलब रु. '+fmt(p.fixedPaisa):p.scaleId+' · ग्रेड '+p.earnedGrades));
   if(sampleOnly&&r.sampleTotals){const x=r.sampleTotals;card.append(node('p','नमुना: कुल तलब रु. '+fmt(x.grossPaisa)+' · कट्टी रु. '+fmt(x.deductionPaisa)+' · खुद तलब रु. '+fmt(x.netPaisa)+' · संस्था योगदान रु. '+fmt(x.employerContributionPaisa)+' · कुल लागत रु. '+fmt(x.totalEmployerCostPaisa)));}
   if(r.reason)card.append(node('p',r.reason));
   const actions=node('div');actions.className='actions';const button=(label,fn)=>{const b=node('button',label);b.type='button';b.disabled=isBusy();b.addEventListener('click',fn);actions.append(b);};
   if(page.yearStatus==='open'&&c.session.role==='accountant'&&r.own&&['draft','returned'].includes(r.status)){button('सेटिङ सच्याउनुहोस्',()=>editProfile(r));if(!sampleOnly)button('सेटिङ स्वीकृतिका लागि पठाउनुहोस्',()=>void commit('submit',r));}
   if(!sampleOnly&&page.yearStatus==='open'&&c.session.role==='approver'&&!r.own&&r.status==='submitted'){button('सेटिङ स्वीकृत गर्नुहोस्',()=>void commit('approve',r));button('सेटिङ फिर्ता पठाउनुहोस्',()=>{const reason=prompt('फिर्ताको कारण');if(reason?.trim())void commit('return',r,undefined,reason.trim());});}
   card.append(actions);el('psRows').append(card);
  }
 }
 function editProfile(r){
  if(isBusy()||!catalog)return;clearForm();edit=r;const p=r.profile;
  const fields={psStaff:p.staffId,psAppointment:p.appointment,psFrom:p.fromMonth,psTo:p.toMonth,psAppointmentRef:p.appointmentReference,psDecisionRef:p.payDecisionReference,psBasis:p.payBasis,psScale:p.scaleId,psGrade:p.earnedGrades,psEligibility:p.scaleEligibilityReference,psFixed:p.fixedPaisa===undefined?'':p.fixedPaisa/100,psIncentive:p.incentiveEligible?'yes':'no',psIncentiveRef:p.incentiveReference};
  for(const [id,v] of Object.entries(fields))if(v!==undefined)el(id).value=String(v);el('psStaff').disabled=true;p.rules.forEach(ruleRow);el('psCancel').hidden=false;el('psSave').textContent=sampleOnly?'नमुना संशोधन गर्नुहोस्':'संशोधन सुरक्षित गर्नुहोस्';updateFields();
 }
 async function commit(action,r,profile,reason){
  const c=getContext();if(!c||!page||isBusy())return;lock(true);
  try{const result=await request('payroll/profile/transaction',{...c.scope,recordId:r.id,action,expectedRevision:r.revision,...(profile?{profile}:{}),...(reason?{reason}:{})});
   if(result.format!=='smss-payroll-profile-receipt-v1'||result.record?.id!==r.id)throw Error('receipt');
   lock(false);await load();if(page)el('psMessage').textContent=sampleOnly?'नमुना तलब सेटिङ बन्यो। वास्तविक अभिलेखमा सुरक्षित भएको छैन।':'तलब सेटिङ सुरक्षित भयो।';
  }catch{page=null;catalog=null;el('psForm').hidden=true;el('psRows').replaceChildren();el('psMessage').textContent='सेटिङ पुष्टि भएन। पुनः खोल्नुहोस्।';}
  finally{lock(false);buttonState();}
 }
 for(const id of ['psBasis','psScale','psGrade','psIncentive'])el(id).addEventListener('input',updateFields);
 el('psLoad').addEventListener('click',()=>void load());el('psView').addEventListener('change',()=>void load());el('psNext').addEventListener('click',()=>{if(page?.nextCursor)void load(page.nextCursor);});
 el('psAddRule').addEventListener('click',()=>{if(catalog&&!isBusy())ruleRow();});el('psCancel').addEventListener('click',clearForm);
 el('psForm').addEventListener('submit',e=>{
  e.preventDefault();const c=getContext();if(!c||!catalog||isBusy())return;
  try{
   const id=edit?.id??crypto.randomUUID(),govt=val('psBasis')==='annex7',incentive=govt&&val('psIncentive')==='yes';
   const rules=[...el('psRules').children].map(card=>{const get=k=>card.querySelector('[data-field="'+k+'"]').value,method=get('method'),v=get('amount').trim(),amount=/^(?:0|0\.0{1,2})$/.test(v)?0:amountToPaisa(v);return {componentId:get('component'),method,...(method==='fixed'?{amountPaisa:amount}:{basisPoints:amount,basis:get('basis')}),prorate:get('prorate')==='yes',reference:get('reference').trim(),...(get('month')?{month:get('month')}:{})};});
   const profile={...c.scope,id,version:1,staffId:val('psStaff'),appointment:val('psAppointment'),fromMonth:val('psFrom'),toMonth:val('psTo'),appointmentReference:val('psAppointmentRef').trim(),payDecisionReference:val('psDecisionRef').trim(),payBasis:val('psBasis'),earnedGrades:govt?Number(val('psGrade')):0,incentiveEligible:incentive,...(govt?{scaleId:val('psScale'),scaleEligibilityReference:val('psEligibility').trim()}:{fixedPaisa:amountToPaisa(val('psFixed').trim())}),...(incentive?{incentiveReference:val('psIncentiveRef').trim()}:{}),rules};
   void commit(edit?'edit':'create',{id,revision:edit?.revision??0},profile);
  }catch(e){el('psMessage').textContent=e.message;}
 });
 return {reset,show,buttonState};
}
