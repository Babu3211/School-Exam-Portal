import {GRANT_REFERENCE_2083} from './nepal-payroll-2083.mjs';
// Shared salary form. The private emulator owns approval and validation; the public sample adapter has no persistence or approval.
import {amountToPaisa} from './voucher-draft.mjs';
import {resolveStaffAppointment,suggestedPayBasis} from '../staff-appointment-types.mjs';
import {findSalaryScaleForMonth} from './salary-scale-revisions.mjs';
const el=id=>document.getElementById(id),val=id=>el(id).value,fmt=p=>(p/100).toLocaleString('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2});
const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const months=['श्रावण','भाद्र','आश्विन','कार्तिक','मंसिर','पौष','माघ','फाल्गुन','चैत्र','वैशाख','जेठ','असार'].map((name,i)=>({id:(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0'),name}));
// Reference-style shortcuts use the same validated component rows and save operation.
export const REFERENCE_PROFILE_SHORTCUTS=Object.freeze([
 ['dearness','महँगी भत्ता'],['headship','प्र.अ. भत्ता'],['local','स्थानीय भत्ता'],['otherEarning','अन्य भत्ता'],
 ['pfEmployee','क.सं.कोष कर्मचारी'],['pfEmployer','क.सं.कोष संस्था'],['teacherInsuranceEmployee','शिक्षक बीमा कर्मचारी'],['teacherInsuranceEmployer','शिक्षक बीमा संस्था'],['cit','नागरिक लगानी कोष (सामान्य)'],['savingsGrowthEmployee','बचत वृद्धि अवकाश कोष'],['citPensionEmployee','नागरिक पेन्सन'],['ssfEmployee','सामाजिक सुरक्षा कोष'],['tax','पारिश्रमिक कर / TDS (प्रमाणित रकम)'],['loan','पेश्की कट्टी'],['otherDeduction','अन्य कट्टी']
].map(Object.freeze));
const statusNames={draft:'मस्यौदा',submitted:'पेश गरिएको',returned:'फिर्ता',approved:'स्वीकृत'};
export function mountPayrollSettings({request,getContext,isBusy,lock,sampleOnly=false,draftInboxOnly=false,staffScaleHints={},saveBrowserProposal=null,saveFullSalaryDraft=null,reconcileFullSalaryDraft=null}){
 const root=el('payrollSettings');root.innerHTML=`<summary>Payroll Settings — तलब सेटिङ २०८३/८४</summary>
 <p>सरकारी दर लागू हुने प्रमाण वा स्वीकृत निश्चित तलब राख्नुहोस्। ${draftInboxOnly?'सुरक्षित मस्यौदा मात्र — स्वीकृति र भुक्तानी होइन।':'यो परीक्षण मात्र हो।'}</p>
 <label>सेटिङ सूची<select id="psView"></select></label>
 <div class="actions"><button id="psLoad" type="button">सेटिङ खोल्नुहोस्</button><button id="psNext" type="button" disabled>अर्को पृष्ठ</button></div>
 <section id="psStaffMaster" hidden><h3>Teacher &amp; Staff Main Data</h3><p>दर्ता भएका कर्मचारीको सेटिङ स्थिति हेर्नुहोस् र सम्बन्धित पङ्क्तिबाट तलब मिलाउनुहोस्।</p><label>नाम / नियुक्ति प्रकार खोज्नुहोस्<input id="psStaffSearch" placeholder="Search Teacher / Staff"></label><label>सेटिङ स्थिति<select id="psMasterStatus"><option value="">सबै</option><option value="pending">सेटिङ बाँकी</option><option value="configured">नमुना सेटिङ भएका</option></select></label><p id="psMasterCount" aria-live="polite"></p><div class="salary-table-wrap" tabindex="0"><table class="salary-table"><thead><tr><th>शिक्षक / कर्मचारी</th><th>नियुक्ति प्रकार</th><th>तलबमान</th><th>ग्रेड</th><th>कुल तलब रु.</th><th>कट्टी रु.</th><th>खुद रु.</th><th>स्थिति / कार्य</th></tr></thead><tbody id="psStaffMasterRows"></tbody></table></div></section>
 <form id="psForm" hidden><h3>व्यक्तिगत तलब सेटिङ</h3><div class="fields">
 <label>कर्मचारी वर्गअनुसार खोज्नुहोस्<select id="psStaffFilter"><option value="">सबै शिक्षक / कर्मचारी</option></select></label><label>शिक्षक / कर्मचारी<select id="psStaff" required></select></label><label>नियुक्ति प्रकार<select id="psAppointment" required></select></label>
 <label>लागू हुने महिना<select id="psFrom"></select></label><label>अन्तिम महिना<select id="psTo"></select></label>
 <label>नियुक्ति प्रमाण<input id="psAppointmentRef" required maxlength="300"></label><label>तलब निर्णय / निकासा प्रमाण<input id="psDecisionRef" required maxlength="300"></label>
 <label>तलबको आधार<select id="psBasis"><option value="annex7">सरकारी अनुसूची–७</option><option value="fixed">स्वीकृत निश्चित रकम</option></select></label><div><p id="psPayHint"></p></div>
 <label id="psScaleField">तह तथा श्रेणी<select id="psScale"></select></label><label id="psGradeField">प्राप्त ग्रेड<input id="psGrade" type="number" min="0" value="0"></label><label id="psEligibilityField">सरकारी तलबमान लागू हुने प्रमाण<input id="psEligibility" maxlength="300"></label>
 <label id="psFixedField" hidden>मासिक निश्चित तलब रु.<input id="psFixed" inputmode="decimal"></label>
 <label id="psIncentiveField">प्रोत्साहन भत्ता<select id="psIncentive"><option value="no">लागू छैन</option><option value="yes">प्रमाणअनुसार लागू</option></select></label><label id="psIncentiveRefField" hidden>प्रोत्साहन लागू हुने प्रमाण<input id="psIncentiveRef" maxlength="300"></label>
 </div><p id="psBase"></p><details id="psCategoryTemplates" hidden><summary>कर्मचारी वर्गको तलबमान — तालिका</summary><p>कर्मचारी वर्गअनुसार मूल तलब र पालिका, प्रदेश, विद्यालयको थप रकम एउटै तालिकामा मिलाउनुहोस्। प्रमाण नदिई रकम लागू हुँदैन। नमुना मात्र।</p><div class="salary-table-wrap" tabindex="0" aria-label="कर्मचारी वर्गगत तलबमान"><table class="salary-table"><thead><tr><th>वर्ग</th><th>मूल तलब रु.</th><th>पालिका थप रु.</th><th>प्रदेश थप रु.</th><th>विद्यालय थप रु.</th><th>निर्णय प्रमाण</th></tr></thead><tbody id="psTemplateRows"></tbody></table></div><div class="actions"><button type="button" id="psTemplateSave">वर्गगत तलबमान सुरक्षित (नमुना)</button><button type="button" id="psTemplateApply">छानिएको कर्मचारीमा लागू गर्नुहोस्</button></div><p id="psTemplateStatus" role="status"></p></details><h3>भत्ता तथा कट्टी (प्रमाणअनुसार)</h3>${sampleOnly?'<p>लागू हुने भत्ता वा कट्टी छान्नुहोस् र रकम वा प्रतिशत राख्नुहोस्।</p>':''}<details id="psComponentCatalog" hidden><summary>सबै भत्ता, कट्टी र कोष शीर्षक</summary><p>लागू हुने शीर्षक मात्र छान्नुहोस्। ग्रेड र प्रोत्साहन माथिको सेटिङबाट गणना हुन्छ। कुनै दर आफैँ लागू हुँदैन।</p><div class="salary-table-wrap" tabindex="0"><table class="salary-table"><thead><tr><th>शीर्षक</th><th>प्रकार</th><th>कार्य</th></tr></thead><tbody id="psComponentRows"></tbody></table></div></details><div id="psRules"></div><div class="fields" id="psAddRuleControls"><label>भत्ता / कट्टीको शीर्षक<select id="psNewComponent"></select></label><div class="actions"><button type="button" id="psAddRule">थप्नुहोस्</button></div></div>
 <div class="actions"><button id="psSave" type="submit">तलब सेटिङ सुरक्षित गर्नुहोस्</button><button id="psCancel" type="button" hidden>रद्द गर्नुहोस्</button></div></form>
 <p id="psMessage" role="status"></p><button id="psReconcile" type="button" hidden>Verify Save — सुरक्षित भए नभएको रुजु</button><div id="psRows"></div>`;
 let page=null,edit=null,catalog=null,selectedStaff=null,pendingDraft=null;const templates=new Map();el('psCategoryTemplates').hidden=!sampleOnly;el('psComponentCatalog').hidden=!(sampleOnly||draftInboxOnly);if(draftInboxOnly)el('psMasterStatus').parentElement.hidden=true;
 function options(target,rows,value){const o=typeof target==='string'?el(target):target;o.replaceChildren(...rows.map(r=>{const n=node('option',r.name);n.value=r.id;return n;}));if(value!==undefined)o.value=value;}
 function staffAppointment(p){return resolveStaffAppointment(p?.appointment??p?.appointmentType);}
 function filterStaff(){if(!catalog||edit)return;const category=val('psStaffFilter'),old=val('psStaff'),list=catalog.staff.filter(p=>!category||staffAppointment(p)===category);options('psStaff',list);if(list.some(p=>p.id===old))el('psStaff').value=old;syncAppointment();}
 function syncAppointment(){
  if(!catalog||edit)return;
  const person=catalog.staff.find(p=>p.id===val('psStaff')),type=staffAppointment(person);
  if((sampleOnly||draftInboxOnly)&&selectedStaff!==(person?.id??null)){
   selectedStaff=person?.id??null;
   for(const id of ['psAppointmentRef','psDecisionRef','psEligibility','psFixed','psIncentiveRef'])el(id).value='';
   el('psGrade').value='0';el('psIncentive').value='no';el('psScale').selectedIndex=-1;el('psRules').replaceChildren();
  }
  if(type){el('psAppointment').value=type;const suggested=suggestedPayBasis(type);if(sampleOnly||draftInboxOnly)el('psBasis').value=suggested??'annex7';else if(suggested)el('psBasis').value=suggested;}
  if(sampleOnly||draftInboxOnly){el('psAppointment').disabled=true;const hint=staffScaleHints[person?.id];if(hint&&catalog.scales.some(s=>s.id===hint)&&val('psBasis')==='annex7')el('psScale').value=hint;if(type&&templates.has(type))applyTemplate(false);else el('psTemplateStatus').textContent=type?'यस वर्गको निश्चित नमुना तलबमान सेट नभए तह छान्नुहोस् वा तालिकामा रकम राख्नुहोस्।':'कर्मचारी छान्नुहोस्।';}
  updateFields();
 }
 function updateFields(){
  const govt=val('psBasis')==='annex7',baseScale=catalog?.scales.find(s=>s.id===val('psScale')),scale=sampleOnly&&baseScale&&val('psFrom')?findSalaryScaleForMonth(catalog.scaleRevisions??[],baseScale.id,val('psFrom')):baseScale;
  for(const id of ['psScaleField','psGradeField','psEligibilityField','psIncentiveField'])el(id).hidden=!govt;
  el('psFixedField').hidden=govt;el('psIncentiveRefField').hidden=!(govt&&val('psIncentive')==='yes');
  el('psFixed').required=!govt;el('psScale').required=govt;el('psEligibility').required=govt;el('psIncentiveRef').required=govt&&val('psIncentive')==='yes';
  el('psGrade').max=String(scale?.maxGrades??0);
  const grade=Number(val('psGrade'));const hint=suggestedPayBasis(val('psAppointment'));el('psPayHint').textContent=hint?'यस वर्गमा निर्णयअनुसार निश्चित तलब र पालिका/प्रदेश/विद्यालय थप रकम राख्न सकिन्छ।':'लागू हुने प्रमाणअनुसार सरकारी तलबमान वा निश्चित रकम छान्नुहोस्।';
  el('psBase').textContent=govt&&scale&&Number.isInteger(grade)&&grade>=0&&grade<=scale.maxGrades?'तलब स्केल रु. '+fmt(scale.basePaisa)+' · ग्रेड दर रु. '+fmt(scale.gradePaisa)+' · ग्रेड रकम रु. '+fmt(grade*scale.gradePaisa)+' · ग्रेडसहित रु. '+fmt(scale.basePaisa+grade*scale.gradePaisa)+(sampleOnly&&scale.revision?' · संशोधन '+scale.revision:''):'';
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
 function clearForm(){edit=null;selectedStaff=null;el('psForm').reset();el('psStaff').disabled=false;el('psStaffFilter').disabled=false;el('psRules').replaceChildren();el('psCancel').hidden=true;el('psSave').textContent=sampleOnly?'नमुना सेटिङ बनाउनुहोस्':'तलब सेटिङ सुरक्षित गर्नुहोस्';if(catalog){el('psFrom').value='2083-04';el('psTo').value='2084-03';updateFields();}}
 function reset(){pendingDraft=null;el('psReconcile').hidden=true;page=null;catalog=null;templates.clear();el('psStaffMaster').hidden=true;el('psStaffMasterRows').replaceChildren();el('psComponentRows').replaceChildren();clearForm();el('psRows').replaceChildren();el('psMessage').textContent='';el('psForm').hidden=true;el('psNext').disabled=true;root.open=false;root.hidden=true;}
 function show(){const c=getContext();root.hidden=!c||c.scope.fiscalYear!=='2083/84';if(root.hidden)return;const choices=draftInboxOnly?[{id:'own',name:'तलब मस्यौदा'}]:sampleOnly?[{id:'own',name:'नमुना तलब सेटिङ'}]:c.session.role==='accountant'?[{id:'own',name:'आफ्ना सेटिङ'},{id:'approved',name:'स्वीकृत सेटिङ'}]:c.session.role==='approver'?[{id:'submitted',name:'स्वीकृतिका लागि पेश'},{id:'approved',name:'स्वीकृत सेटिङ'}]:[{id:'approved',name:'स्वीकृत सेटिङ'}];if(!el('psView').options.length||!choices.some(x=>x.id===val('psView')))options('psView',choices);}
 function buttonState(){el('psNext').disabled=isBusy()||!!pendingDraft||!page?.nextCursor;el('psReconcile').hidden=!pendingDraft||typeof reconcileFullSalaryDraft!=='function';el('psReconcile').disabled=isBusy();el('psLoad').disabled=isBusy()||!!pendingDraft;el('psView').disabled=isBusy()||!!pendingDraft;el('psSave').disabled=isBusy()||!!pendingDraft;}
 async function load(cursor=null){
  const c=getContext();if(!c||isBusy()||pendingDraft)return;lock(true);
  try{const data=await request('payroll/profile/read',{...c.scope,view:val('psView'),pageSize:25,cursor});
   if(data.format!=='smss-payroll-profile-page-v1'||data.schoolId!==c.scope.schoolId||data.fiscalYear!==c.scope.fiscalYear||data.role!==c.session.role||data.view!==val('psView'))throw Error('scope');
   page=data;catalog=data.role==='accountant'?data:null;clearForm();
   if(catalog){const kinds=Object.entries(catalog.appointments).map(([id,name])=>({id,name}));options('psStaff',catalog.staff);options('psAppointment',kinds);options('psStaffFilter',[{id:'',name:'सबै शिक्षक / कर्मचारी'},...kinds],'');if(sampleOnly)renderTemplates();options('psScale',catalog.scales);const chooser=el('psNewComponent');chooser.replaceChildren();for(const [type,label] of [['earning','भत्ता तथा आय'],['deduction','कट्टी'],['employerContribution','संस्थागत योगदान']]){const group=node('optgroup');group.label=label;for(const c of catalog.components.filter(c=>c.type===type&&!['grade','incentive'].includes(c.id))){const o=node('option',c.name);o.value=c.id;group.append(o);}chooser.append(group);}options('psFrom',months,'2083-04');options('psTo',months,'2084-03');syncAppointment();}
   el('psForm').hidden=!(catalog&&data.yearStatus==='open'&&data.view==='own');
   render();if((sampleOnly||draftInboxOnly)&&catalog){renderStaffMaster();renderComponentCatalog();}el('psMessage').textContent='तलब सेटिङ खुल्यो।';
  }catch{page=null;catalog=null;el('psForm').hidden=true;el('psStaffMaster').hidden=true;el('psStaffMasterRows').replaceChildren();el('psRows').replaceChildren();el('psMessage').textContent='तलब सेटिङ उपलब्ध भएन वा अनुमति फेरियो।';}
  finally{lock(false);buttonState();}
 }
 function openStaff(person,r){
  if(!catalog||isBusy()||pendingDraft)return;
  if((edit||val('psAppointmentRef')||val('psDecisionRef')||el('psRules').children.length)&&!confirm('अहिलेको सुरक्षित नभएको फारम छोडेर यो कर्मचारी खोल्ने हो?'))return;
  if(r){editProfile(r);}else{clearForm();options('psStaff',catalog.staff,person.id);el('psStaffFilter').value='';syncAppointment();}
  el('psForm').scrollIntoView({block:'start'});
 }
 function renderStaffMaster(){
  const root=el('psStaffMasterRows');root.replaceChildren();el('psStaffMaster').hidden=false;
  const q=val('psStaffSearch').trim().toLowerCase(),status=val('psMasterStatus'),rows=new Map(page.rows.map(r=>[r.profile.staffId,r]));let shown=0;
  for(const person of catalog.staff){const r=rows.get(person.id),appointment=catalog.appointments[staffAppointment(person)]??'रुजु बाँकी';
   if(q&&!((person.name+' '+appointment).toLowerCase().includes(q))||status==='pending'&&r||status==='configured'&&!r)continue;
   shown++;const tr=node('tr'),p=r?.profile,t=r?.sampleTotals,scale=p?.payBasis==='annex7'?catalog.scales.find(x=>x.id===p.scaleId)?.name:'निश्चित रकम';
   for(const value of [person.name,appointment,p?scale??'तलबमान':'—',p?String(p.earnedGrades):'—',t?fmt(t.grossPaisa):'—',t?fmt(t.deductionPaisa):'—',t?fmt(t.netPaisa):'—'])tr.append(node('td',value));
   const td=node('td'),button=node('button',r?'सच्याउनुहोस्':'सेटिङ गर्नुहोस्');button.type='button';button.addEventListener('click',()=>openStaff(person,r));td.append(node('small',draftInboxOnly?'मस्यौदा सूची रुजु बाँकी':r?'नमुना मस्यौदा':'सेटिङ बाँकी'),button);tr.append(td);root.append(tr);
  }
  el('psMasterCount').textContent='देखिएका '+shown+' / '+catalog.staff.length+(draftInboxOnly?' · सुरक्षित मस्यौदा सूची यहाँ उपलब्ध छैन।':' · नमुना सेटिङ '+rows.size+' · बाँकी '+(catalog.staff.length-rows.size));
 }
 function renderComponentCatalog(){
  const root=el('psComponentRows');root.replaceChildren();
  const names={earning:'आय / भत्ता',deduction:'कट्टी',employerContribution:'संस्थागत योगदान'};
  for(const c of catalog.components){const tr=node('tr');tr.dataset.componentId=c.id;tr.append(node('td',c.name),node('td',names[c.type]??c.type));const td=node('td');
   if(['grade','incentive'].includes(c.id))td.textContent='माथिको तलबमानबाट';
   else{const button=node('button','थप्नुहोस्');button.type='button';button.addEventListener('click',()=>{if(!catalog||isBusy())return;const existing=[...el('psRules').children].find(row=>row.querySelector('[data-field="component"]').value===c.id);if(existing){existing.querySelector('[data-field="amount"]').focus();return;}ruleRow({componentId:c.id,method:'fixed',prorate:false});el('psRules').lastElementChild?.querySelector('[data-field="amount"]')?.focus();});td.append(button);}
   tr.append(td);root.append(tr);
  }
 }
 for(const id of ['psStaffSearch','psMasterStatus'])el(id).addEventListener('input',()=>{if((sampleOnly||draftInboxOnly)&&catalog&&page&&!isBusy()&&!pendingDraft)renderStaffMaster();});
 function render(){
  const c=getContext();el('psRows').replaceChildren();
  for(const r of page.rows){
   const p=r.profile,card=node('article'),staff=catalog?.staff.find(s=>s.id===p.staffId)?.name??r.staffName??p.staffId;
   card.append(node('h3',staff+' · '+statusNames[r.status]),node('p',p.appointment+' · '+p.fromMonth+' – '+p.toMonth),node('p',p.payBasis==='fixed'?'निश्चित तलब रु. '+fmt(p.fixedPaisa):p.scaleId+' · ग्रेड '+p.earnedGrades));
   if(sampleOnly&&r.sampleTotals){const x=r.sampleTotals;card.append(node('p','नमुना: कुल तलब रु. '+fmt(x.grossPaisa)+' · कट्टी रु. '+fmt(x.deductionPaisa)+' · खुद तलब रु. '+fmt(x.netPaisa)+' · संस्था योगदान रु. '+fmt(x.employerContributionPaisa)+' · कुल लागत रु. '+fmt(x.totalEmployerCostPaisa)));}
   if(sampleOnly&&Array.isArray(r.monthlyScalePreview)){const schedule=node('details');schedule.append(node('summary','महिनाअनुसार तलबमान र खुद तलब'));for(const m of r.monthlyScalePreview)schedule.append(node('p',m.month+' · मूल रु. '+fmt(m.basicPaisa)+' · खुद रु. '+fmt(m.netPaisa)+(m.revision?' · संशोधन '+m.revision:'')));card.append(schedule);}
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
  options('psStaff',catalog.staff);el('psStaffFilter').value='';el('psStaffFilter').disabled=true;for(const [id,v] of Object.entries(fields))if(v!==undefined)el(id).value=String(v);el('psStaff').disabled=true;if(sampleOnly)el('psAppointment').disabled=true;p.rules.forEach(ruleRow);el('psCancel').hidden=false;el('psSave').textContent=sampleOnly?'नमुना संशोधन गर्नुहोस्':'संशोधन सुरक्षित गर्नुहोस्';updateFields();
 }
 async function commit(action,r,profile,reason){
  const c=getContext();if(!c||!page||isBusy())return;lock(true);
  try{const result=await request('payroll/profile/transaction',{...c.scope,recordId:r.id,action,expectedRevision:r.revision,...(profile?{profile}:{}),...(reason?{reason}:{})});
   if(result.format!=='smss-payroll-profile-receipt-v1'||result.record?.id!==r.id)throw Error('receipt');
   lock(false);await load();if(page)el('psMessage').textContent=sampleOnly?'नमुना तलब सेटिङ बन्यो। वास्तविक अभिलेखमा सुरक्षित भएको छैन।':'तलब सेटिङ सुरक्षित भयो।';
  }catch{page=null;catalog=null;el('psForm').hidden=true;el('psStaffMaster').hidden=true;el('psStaffMasterRows').replaceChildren();el('psRows').replaceChildren();el('psMessage').textContent='सेटिङ पुष्टि भएन। पुनः खोल्नुहोस्।';}
  finally{lock(false);buttonState();}
 }
 for(const id of ['psBasis','psScale','psGrade','psIncentive','psAppointment','psFrom'])el(id).addEventListener('input',updateFields);
 el('psStaffFilter').addEventListener('change',filterStaff);el('psStaff').addEventListener('change',syncAppointment);
 

 function ensureTopup(componentId,rule){const existing=[...el('psRules').children].find(c=>c.querySelector('[data-field="component"]').value===componentId&&!c.querySelector('[data-field="month"]').value);if(existing){if(!rule){existing.querySelector('[data-field="amount"]').focus();return;}existing.remove();}ruleRow(rule??{componentId,method:'fixed',prorate:false});}

 const templateMoney=v=>{v=v.trim();return !v||/^(?:0|0\.0{1,2})$/.test(v)?0:amountToPaisa(v);};
 const templateFields=new Map(),topupFields=[['municipalTopup','municipal'],['provinceTopup','province'],['schoolTopup','school']];
 const componentFields=()=>[...topupFields,...catalog.components.filter(c=>!['grade','incentive',...topupFields.map(x=>x[0])].includes(c.id)).map(c=>[c.id,c.id])];
 function renderTemplates(){templateFields.clear();const root=el('psTemplateRows');root.replaceChildren();for(const [type,name] of Object.entries(catalog.appointments)){const tr=node('tr'),t=templates.get(type);tr.dataset.appointment=type;tr.append(node('td',name));const fields={};const append=(key,initial,label)=>{const td=node('td'),input=node('input');input.value=String(initial);input.dataset.templateField=key;input.setAttribute('aria-label',name+' '+label);if(key!=='reference')input.inputMode='text';else input.maxLength=300;if(key==='base'){td.append(input);tr.append(td);}else{const labelNode=node('label',label);labelNode.append(input);details.append(labelNode);}fields[key]=input;};
 append('base',t?.base?t.base/100:'','मूल तलब');const baseCell=tr.lastElementChild;fields.base.inputMode='decimal';fields.base.placeholder='स्वीकृत दर';tr.append(node('td','—'));const action=node('td'),details=node('details'),summary=node('summary','सच्याउनुहोस्');details.className='category-row-edit';details.append(summary);action.append(details);tr.append(action);
 const support=GRANT_REFERENCE_2083.support.find(r=>r.appointment===type);
 const referenceRates=support?[{name:'संघीय अनुदान निर्णय',paisa:support.reportedDecisionPaisa}]:type==='teachingGrant'?GRANT_REFERENCE_2083.teachingGrant.map(r=>({name:r.level==='secondary-9-10'?'माध्यमिक ९–१०':'आधारभूत ६–८',paisa:r.reportedMonthlyPaisa})):[];
 if(referenceRates.length){const hint=node('small',referenceRates.map(r=>r.name+' रु. '+fmt(r.paisa)).join(' / '));hint.className='salary-reference-rate';baseCell.append(hint);for(const rate of referenceRates){const button=node('button','रु. '+fmt(rate.paisa)+' राख्नुहोस्');button.type='button';button.dataset.referenceRate=String(rate.paisa);button.addEventListener('click',()=>{fields.base.value=String(rate.paisa/100);fields.reference.focus();});details.append(button);}details.append(node('p','२०८३-०५-०३ को प्रकाशित निर्णयको सन्दर्भ मात्र। लागू हुने विद्यालयको निकासा/निर्णय प्रमाण राख्नुहोस्।'));}else{baseCell.append(node('small','सम्बन्धित स्वीकृत दर / तह'));}
 for(const [componentId,key] of componentFields()){const r=t?.rules.find(r=>r.componentId===componentId);append(key,r?r.method==='rate'?String(r.basisPoints/100)+'%':r.amountPaisa/100:'',catalog.components.find(c=>c.id===componentId)?.name??key);}
 append('reference',t?.reference??'','निर्णय प्रमाण');root.append(tr);templateFields.set(type,fields);}}
 el('psTemplateSave').addEventListener('click',()=>{if(!sampleOnly||!catalog||isBusy())return;try{const next=new Map();let count=0;for(const [appointment,fields] of templateFields){const v=Object.fromEntries(Object.entries(fields).map(([k,input])=>[k,input.value.trim()]));if(Object.values(v).every(x=>!x))continue;const base=templateMoney(v.base),reference=v.reference;if(!reference||(!base&&suggestedPayBasis(appointment)==='fixed'))throw Error(catalog.appointments[appointment]+' — निर्णय प्रमाण र आवश्यक मूल तलब राख्नुहोस्।');const rules=[];for(const [componentId,key] of componentFields()){const raw=v[key];if(!raw)continue;const rate=raw.endsWith('%'),amount=templateMoney(rate?raw.slice(0,-1):raw);if(!amount)continue;if(rate&&(amount>10000||componentId==='tax'))throw Error(catalog.appointments[appointment]+' — प्रतिशत मिलेन (कर निश्चित रकममा राख्नुहोस्)।');rules.push({componentId,method:rate?'rate':'fixed',...(rate?{basisPoints:amount,basis:'basePlusGrade'}:{amountPaisa:amount}),prorate:false,reference});}if(!base&&!rules.length)throw Error('मूल तलब वा भत्ता/कट्टी राख्नुहोस्।');next.set(appointment,{base,reference,rules});count++;}if(!count)throw Error('कम्तीमा एक वर्गको तलबमान राख्नुहोस्।');templates.clear();for(const [key,value] of next)templates.set(key,value);el('psTemplateStatus').textContent=count+' वर्गको नमुना तलबमान राखियो।';if(!edit&&templates.has(val('psAppointment')))applyTemplate(false);}catch(e){el('psTemplateStatus').textContent=e.message;}});
 function applyTemplate(confirmChange=true){if(!sampleOnly||!catalog||edit)return;const type=val('psAppointment'),t=templates.get(type);if(!t||staffAppointment(catalog.staff.find(s=>s.id===val('psStaff')))!==type){el('psTemplateStatus').textContent='मिल्ने कर्मचारी वर्ग र नमुना तलबमान छान्नुहोस्।';return;}if(confirmChange&&el('psRules').children.length&&!confirm('वर्गगत तलबका शीर्षक मिलाउने हो?'))return;if(t.base){el('psBasis').value='fixed';el('psFixed').value=String(t.base/100);}else{el('psBasis').value='annex7';const hint=staffScaleHints[val('psStaff')];if(hint)el('psScale').value=hint;}el('psDecisionRef').value=t.reference;for(const rule of t.rules)ensureTopup(rule.componentId,rule);updateFields();el('psTemplateStatus').textContent='छानिएको नमुना कर्मचारीको मस्यौदामा वर्गगत तलब स्वतः मिलाइयो।';}
 el('psTemplateApply').addEventListener('click',()=>{if(!isBusy())applyTemplate(true);});
 el('psLoad').addEventListener('click',()=>void load());el('psView').addEventListener('change',()=>void load());el('psNext').addEventListener('click',()=>{if(page?.nextCursor)void load(page.nextCursor);});
 el('psAddRule').addEventListener('click',()=>{if(!catalog||isBusy())return;const id=val('psNewComponent');if(!catalog.components.some(c=>c.id===id&&!['grade','incentive'].includes(c.id)))return;ensureTopup(id);});el('psCancel').addEventListener('click',()=>{clearForm();if(sampleOnly)syncAppointment();});
 // Retain only in-memory original input for exact readback; never retry a write.
 async function confirmFullDraft(readOnly){
  const p=pendingDraft,c=getContext();
  if(!p||!c||isBusy()||c.scope.schoolId!==p.schoolId||c.scope.fiscalYear!==p.fiscalYear||c.session.uid!==p.uid||c.session.role!=='accountant')return;
  const operation=readOnly?reconcileFullSalaryDraft:saveFullSalaryDraft;if(typeof operation!=='function')return;
  lock(true);buttonState();
  el('psMessage').textContent='मस्यौदा ID: '+p.proposalId+' — पुष्टि हुँदैछ।';
  try{
   const r=await operation(structuredClone(p.profile),p.proposalId);
   if(pendingDraft!==p)return;
   const now=getContext();if(!now||now.scope.schoolId!==p.schoolId||now.scope.fiscalYear!==p.fiscalYear||now.session.uid!==p.uid||now.session.role!=='accountant')return;
   if(r?.draftStored!==true||r.proposalId!==p.proposalId||r.proposalStored!==false||r.serverFinancialValidation!==false||r.profileActivated!==false||r.postingAuthorized!==false||r.paymentAuthorized!==false)throw Error('receipt');
   pendingDraft=null;clearForm();if(draftInboxOnly)syncAppointment();el('psForm').hidden=!(catalog&&page?.yearStatus==='open'&&page?.view==='own');
   el('psMessage').textContent='पूर्ण तलब मस्यौदा सुरक्षित भयो — '+p.proposalId+'। वित्तीय प्रमाणीकरण र स्वीकृति बाँकी।';
  }catch{if(pendingDraft===p)el('psMessage').textContent='मस्यौदा पुष्टि भएन — '+p.proposalId+'। Verify Save बाट रुजु गर्नुहोस्। नयाँ Save नगर्नुहोस्।';}
  finally{lock(false);buttonState();}
 }
 el('psReconcile').addEventListener('click',()=>void confirmFullDraft(true));
 el('psForm').addEventListener('submit',e=>{
  e.preventDefault();const c=getContext();if(!c||!catalog||isBusy()||pendingDraft)return;
  try{
   const id=edit?.id??crypto.randomUUID(),govt=val('psBasis')==='annex7',incentive=govt&&val('psIncentive')==='yes';
   const rules=[...el('psRules').children].map(card=>{const get=k=>card.querySelector('[data-field="'+k+'"]').value,method=get('method'),v=get('amount').trim(),amount=/^(?:0|0\.0{1,2})$/.test(v)?0:amountToPaisa(v);return {componentId:get('component'),method,...(method==='fixed'?{amountPaisa:amount}:{basisPoints:amount,basis:get('basis')}),prorate:get('prorate')==='yes',reference:get('reference').trim(),...(get('month')?{month:get('month')}:{})};});
   const profile={...c.scope,id,version:1,staffId:val('psStaff'),appointment:val('psAppointment'),fromMonth:val('psFrom'),toMonth:val('psTo'),appointmentReference:val('psAppointmentRef').trim(),payDecisionReference:val('psDecisionRef').trim(),payBasis:val('psBasis'),earnedGrades:govt?Number(val('psGrade')):0,incentiveEligible:incentive,...(govt?{scaleId:val('psScale'),scaleEligibilityReference:val('psEligibility').trim()}:{fixedPaisa:amountToPaisa(val('psFixed').trim())}),...(incentive?{incentiveReference:val('psIncentiveRef').trim()}:{}),rules};
   if(!sampleOnly&&typeof saveFullSalaryDraft==='function'){
    if(edit)throw Error('सुरक्षित मस्यौदा परिवर्तन गर्न मिल्दैन। नयाँ मस्यौदा तयार गर्नुहोस्।');
    if(!confirm('पूर्ण तलब विवरण मस्यौदाको रूपमा सुरक्षित गर्ने हो? यो स्वीकृति, सक्रिय तलब वा भुक्तानी होइन।'))return;
    const proposalId=crypto.randomUUID().replaceAll('-','');
    pendingDraft={profile:structuredClone(profile),proposalId,schoolId:c.scope.schoolId,fiscalYear:c.scope.fiscalYear,uid:c.session.uid};
    el('psForm').hidden=true;
    void confirmFullDraft(false);
    return;
   }
   if(!sampleOnly&&typeof saveBrowserProposal==='function'){
    if(edit)throw Error('पेश भइसकेको प्रस्ताव परिवर्तन गर्न मिल्दैन।');
    if(!confirm('तलब प्रस्ताव समीक्षाका लागि सुरक्षित गर्ने हो? यो भुक्तानी वा Posting होइन।'))return;
    const proposalId=crypto.randomUUID().replaceAll('-','');
    lock(true);
    // Display the ID before the write, so an unknown outcome can be reconciled.
    el('psMessage').textContent='प्रस्ताव ID: '+proposalId+' — पुष्टि हुँदैछ।';
    void (async()=>{try{const result=await saveBrowserProposal(profile,proposalId);if(result?.proposalStored!==true||result.proposalId!==proposalId)throw Error('receipt');clearForm();el('psMessage').textContent='प्रस्ताव सुरक्षित भयो — '+proposalId+'। स्वीकृति/भुक्तानी बाँकी।';}catch{el('psMessage').textContent='प्रस्ताव पुष्टि भएन — '+proposalId+'। फेरि Save गर्नुअघि अभिलेख रुजु गर्नुहोस्।';el('psForm').hidden=true;}finally{lock(false);buttonState();}})();
    return;
   }
   if(draftInboxOnly)throw Error('मस्यौदा Save जडान उपलब्ध छैन।');
   void commit(edit?'edit':'create',{id,revision:edit?.revision??0},profile);
  }catch(e){el('psMessage').textContent=e.message;}
 });
 return {reset,show,buttonState,load};
}
