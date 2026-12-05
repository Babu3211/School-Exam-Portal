// Private exact-ID preview in the existing Salary staff page; no new menu or login.
import {PAYROLL_COMPONENTS} from './nepal-payroll-2083.mjs';
export function mountSalaryDraftLookup({root,lookup}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 const panel=el('details'),summary=el('summary','Saved Salary Draft — सुरक्षित मस्यौदा रुजु'),form=el('form'),label=el('label','मस्यौदा ID'),input=el('input'),button=el('button','रुजु गर्नुहोस्'),status=el('p'),result=el('div');
 input.required=true;input.pattern='[a-f0-9]{32}';input.maxLength=32;input.autocomplete='off';input.spellcheck=false;button.type='submit';status.setAttribute('role','status');
 label.append(input);form.append(label,button);panel.append(summary,el('p','Save गर्दा प्राप्त ID राख्नुहोस्। सम्बन्धित लेखापाल वा तोकिएका स्वीकृतकर्ताले मात्र हेर्न मिल्छ। यो मस्यौदा रुजु हो; तलब स्वीकृति वा भुक्तानी होइन।'),form,status,result);root.append(panel);
 let epoch=0;
 const clear=()=>{epoch++;result.replaceChildren();status.textContent='';button.disabled=false;};
 input.addEventListener('input',clear);
 panel.addEventListener('toggle',()=>{if(!panel.open){clear();input.value='';}});
 d.addEventListener('visibilitychange',()=>{if(d.hidden){clear();input.value='';}});
 w.addEventListener('pagehide',()=>{clear();input.value='';});
 w.addEventListener('blur',()=>{clear();input.value='';});
 const money=p=>{if(!Number.isSafeInteger(p)||p<0)throw Error('Invalid salary amount');return new Intl.NumberFormat('en-IN',{minimumFractionDigits:2,maximumFractionDigits:2}).format(p/100);};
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
   const describe=n=>n.decision==='reviewed'?'समीक्षा अभिलेख राखिएको':'सुधारका लागि फिर्ता';
   if(r.reviewNote){result.append(el('p',describe(r.reviewNote)+' — '+r.reviewNote.reason));}
   else if(typeof lookup.review==='function'){
    const actions=el('section'),noteLabel=el('label','समीक्षा / फिर्ताको कारण'),note=el('textarea'),checkedLabel=el('label',''),checked=el('input');
    note.maxLength=300;note.required=true;checked.type='checkbox';checkedLabel.append(checked,d.createTextNode('मस्यौदाको विवरण र प्रमाण हेरेँ; समीक्षा अभिलेख पछि परिवर्तन गर्न मिल्दैन। यो तलब सक्रिय गर्ने स्वीकृति होइन।'));noteLabel.append(note);
    const reviewed=el('button','समीक्षा अभिलेख राख्नुहोस्'),returned=el('button','सुधारका लागि फिर्ता');reviewed.type=returned.type='button';
    actions.append(noteLabel,checkedLabel,reviewed,returned);result.append(actions);
    let busy=false;
    const submit=async decision=>{
     if(busy||x!==epoch||!checked.checked||!note.value.trim()){if(x===epoch)status.textContent='कारण र रुजु गरेको पुष्टि आवश्यक छ।';return;}
     const reason=note.value.trim();
     // Native dialogs can blur the window and invalidate the review epoch. The explicit checkbox and action are the confirmation.
     busy=true;reviewed.disabled=returned.disabled=button.disabled=true;note.disabled=checked.disabled=true;
     try{const saved=await lookup.review({proposalId,decision,reason});if(x!==epoch)return;actions.replaceChildren(el('p',describe(saved.reviewNote)+' — '+saved.reviewNote.reason));status.textContent='समीक्षा अभिलेख सुरक्षित भयो। वित्तीय स्वीकृति बाँकी।';}
     catch{if(x===epoch){actions.replaceChildren();status.textContent='समीक्षा Save पुष्टि भएन। त्यही मस्यौदा ID फेरि रुजु गर्नुहोस्; नयाँ निर्णय नदोहोऱ्याउनुहोस्।';}}
     finally{if(x===epoch)button.disabled=false;}
    };
    reviewed.addEventListener('click',()=>void submit('reviewed'));returned.addEventListener('click',()=>void submit('returned'));
   }
  }catch{if(x===epoch){result.replaceChildren();status.textContent='अभिलेख, कर्मचारीको हालको विवरण वा अनुमति पुष्टि भएन। यसलाई Save असफल भएको प्रमाण नमान्नुहोस्।';}}finally{if(x===epoch)button.disabled=false;}})();
 });
 return {clear};
}
