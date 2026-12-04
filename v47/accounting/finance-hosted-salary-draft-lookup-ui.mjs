// Private exact-ID preview in the existing Salary staff page; no new menu or login.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
export function mountSalaryDraftLookup({root,lookup}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const panel=el('details'),summary=el('summary','Saved Salary Draft — सुरक्षित मस्यौदा रुजु'),form=el('form'),label=el('label','मस्यौदा ID'),input=el('input'),button=el('button','रुजु गर्नुहोस्'),status=el('p'),result=el('div');
 input.required=true;input.pattern='[a-f0-9]{32}';input.maxLength=32;input.autocomplete='off';input.spellcheck=false;button.type='submit';status.setAttribute('role','status');
 label.append(input);form.append(label,button);panel.append(summary,el('p','Save गर्दा प्राप्त ID राख्नुहोस्। सम्बन्धित लेखापाल वा तोकिएका स्वीकृतकर्ताले मात्र हेर्न मिल्छ। यो पढ्ने सुविधा मात्र हो।'),form,status,result);root.append(panel);
 let epoch=0;
 const clear=()=>{epoch++;result.replaceChildren();status.textContent='';button.disabled=false;};
 input.addEventListener('input',clear);
 panel.addEventListener('toggle',()=>{if(!panel.open){clear();input.value='';}});
 d.addEventListener('visibilitychange',()=>{if(d.hidden){clear();input.value='';}});
 w.addEventListener('pagehide',()=>{clear();input.value='';});
 w.addEventListener('blur',()=>{clear();input.value='';});
 const money=p=>new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(p/100);
 const table=(headers,rows)=>{const wrap=el('div'),t=el('table'),head=el('thead'),body=el('tbody'),tr=el('tr');wrap.className='salary-table-wrap';t.className='salary-table';for(const h of headers)tr.append(el('th',h));head.append(tr);for(const row of rows){const r=el('tr');for(const cell of row)r.append(el('td',String(cell??'')));body.append(r);}t.append(head,body);wrap.append(t);return wrap;};
 form.addEventListener('submit',e=>{
  e.preventDefault();if(button.disabled||!panel.open)return;
  const proposalId=input.value.trim();clear();const x=epoch;button.disabled=true;status.textContent='सुरक्षित अभिलेख रुजु हुँदैछ।';
  void(async()=>{try{
   const r=await lookup.read(proposalId);if(x!==epoch||!panel.open)return;
   if(r?.proposalId!==proposalId||r.draftStored!==true||r.serverFinancialValidation!==false||r.profileActivated!==false||r.postingAuthorized!==false||r.paymentAuthorized!==false||!Array.isArray(r.monthly))throw Error('Invalid receipt');
   const p=r.profile;
   result.append(el('h3',r.staffName),el('p','मस्यौदा ID: '+r.proposalId),el('p','अवधि: '+p.fromMonth+' – '+p.toMonth),el('p','नियुक्ति: '+p.appointment+' | तलब आधार: '+p.payBasis),el('p','नियुक्ति प्रमाण: '+p.appointmentReference),el('p','तलब निर्णय: '+p.payDecisionReference),el('p',p.payBasis==='fixed'?'मूल तलब रु. '+money(p.fixedPaisa):'स्केल '+p.scaleId+' | ग्रेड '+p.earnedGrades+' | प्रमाण '+p.scaleEligibilityReference));
   if(p.incentiveEligible)result.append(el('p','प्रोत्साहन प्रमाण: '+p.incentiveReference));
   if(p.rules.length)result.append(table(['भत्ता / कट्टी','रकम / दर','आधार','महिना','प्रमाण'],p.rules.map(a=>[PAYROLL_COMPONENTS.find(c=>c.id===a.componentId)?.name??a.componentId,a.method==='rate'?a.basisPoints/100+'%':money(a.amountPaisa),(a.basis??'निश्चित')+(a.prorate?' / अनुपातमा':''),a.month??'सबै',a.reference])));
   result.append(table(['महिना','मूल रु.','कुल रु.','कट्टी रु.','खुद रु.','संस्था योगदान रु.','कुल लागत रु.'],r.monthly.map(m=>[m.month,...['basicPaisa','grossPaisa','deductionPaisa','netPaisa','employerContributionPaisa','totalEmployerCostPaisa'].map(k=>money(m[k]))])));
   status.textContent='सुरक्षित मस्यौदा भेटियो। रकम पुनर्गणना गरिएको हो; स्वतन्त्र वित्तीय प्रमाणीकरण र स्वीकृति बाँकी।';
  }catch{if(x===epoch){result.replaceChildren();status.textContent='अभिलेख, कर्मचारीको हालको विवरण वा अनुमति पुष्टि भएन। यसलाई Save असफल भएको प्रमाण नमान्नुहोस्।';}}finally{if(x===epoch)button.disabled=false;}})();
 });
 return {clear};
}
