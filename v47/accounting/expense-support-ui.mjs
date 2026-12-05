// One existing reports panel; all values are fictional, in-memory, non-posting.
import {travelOrderReview,travelBillReview,pettyCashReview,travelOrderWorkbook,travelBillWorkbook,pettyCashWorkbook} from './expense-support-review.mjs';
import {depositFinancialReview,depositFinancialWorkbook} from './deposit-financial-review.mjs';
import {amountToPaisa} from './voucher-draft.mjs';
export function mountExpenseSupport(root,{scope,getDepositInput}){
 const d=root.ownerDocument,w=d.defaultView,el=(tag,t)=>{const n=d.createElement(tag);if(t!==undefined)n.textContent=t;return n;};
 let order=null,legs=[],petty=[],limit=null,url=null;
 const links=[],forms=[],outputs=[];
 const revoke=()=>{for(const a of links){a.removeAttribute('href');a.removeAttribute('download');}if(url){w.URL.revokeObjectURL(url);url=null;}};
 function panel(title,spec,action,report,exporter){
  const section=el('details'),summary=el('summary',title),f=el('form'),grid=el('div'),status=el('p'),a=el('a','Excel (.xlsx)'),button=el('button','विवरण जाँच / थप्नुहोस्');
  grid.className='fields';status.setAttribute('role','status');a.className='report-export-link';a.hidden=true;button.type='submit';
  const controls={};for(const [name,label,options,required=true] of spec){const l=el('label',label),i=el(options?'select':'input');i.name=name;i.required=required;if(options){for(const [v,t] of options){const o=el('option',t);o.value=v;i.append(o);}}else{i.type='text';i.maxLength=200;}controls[name]=i;l.append(i);grid.append(l);}
  const values=()=>Object.fromEntries(Object.entries(controls).map(([k,v])=>[k,v.value.trim()]));
  f.append(grid,button,a,status);section.append(summary,f);root.append(section);links.push(a);forms.push(f);outputs.push(status);
  f.addEventListener('input',()=>{revoke();a.hidden=true;status.textContent='';});
  f.addEventListener('submit',e=>{e.preventDefault();revoke();a.hidden=true;try{action(values());status.textContent=report();a.hidden=false;}catch(err){status.textContent=err.message;}});
  a.addEventListener('click',e=>{revoke();try{if(a.hidden)throw Error('पहिले विवरण जाँच्नुहोस्।');const out=exporter(values());url=w.URL.createObjectURL(out.blob);a.href=url;a.download=out.filename;}catch(err){e.preventDefault();status.textContent=err.message;}});
  return {hide(){a.hidden=true;status.textContent='';},controls};
 }
 const money=s=>/^(0|0\.0{1,2})$/.test(s)?0:amountToPaisa(s);
 const n=s=>{if(!/^(0|[1-9]\d{0,2})$/.test(s))throw Error('दिन पूरा अङ्कमा लेख्नुहोस्।');return Number(s);};
 const dateLabel='मिति (YYYY-MM-DD)';
 const orderInput=()=>({...scope,order});
 let billInput=null,pettyInput=null;
 const o=panel('Travel Order — भ्रमण आदेश (२२)',[['number','आदेश नं.'],['date',dateLabel],['staffCode','कर्मचारी संकेत'],['staffName','काल्पनिक कर्मचारी'],['position','पद'],['destination','गन्तव्य'],['purpose','उद्देश्य'],['start','देखि मिति'],['end','सम्म मिति'],['mode','साधन',[['school','विद्यालयको'],['public','सार्वजनिक'],['hire','भाडाको']]],['advance','माग पेश्की रु.'],['notes','कैफियत',null,false]],v=>{
  const {advance,...rest}=v,candidate={...rest,advancePaisa:money(advance)};travelOrderReview({...scope,order:candidate});order=candidate;legs=[];billInput=null;b.hide();},()=> 'भ्रमण आदेश नमुना तयार। स्वीकृति भएको छैन।',()=>travelOrderWorkbook(orderInput()));
 const b=panel('Travel Bill — भ्रमण खर्च (२३)',[['submittedDate','पेश मिति'],['approvalReference','आदेश स्वीकृति सन्दर्भ'],['reportReference','भ्रमण प्रतिवेदन नं.'],['expenseEvidence','बिल प्रमाण'],['perDiemRateReference','दर प्रमाण'],['advance','प्राप्त पेश्की रु.'],['limit','स्वीकृत सीमा रु.'],['budget','उपलब्ध बजेट रु.'],['fromPlace','देखि स्थान'],['fromDate','देखि मिति'],['toPlace','सम्म स्थान'],['toDate','सम्म मिति'],['mode','साधन'],['travel','भ्रमण खर्च रु.'],['days','दिन'],['rate','दैनिक दर रु.'],['miscDescription','फुटकर विवरण',null,false],['misc','फुटकर खर्च रु.'],['notes','कैफियत',null,false]],v=>{
  if(!order)throw Error('पहिले भ्रमण आदेश तयार गर्नुहोस्।');
  const {submittedDate,approvalReference,reportReference,expenseEvidence,perDiemRateReference,advance,limit,budget,fromPlace,fromDate,toPlace,toDate,mode,travel,days,rate,miscDescription,misc,notes}=v;
  const next=[...legs,{fromPlace,fromDate,toPlace,toDate,mode,travelPaisa:money(travel),days:n(days),ratePaisa:money(rate),miscDescription,miscPaisa:money(misc),notes}];
  const candidate={...scope,order,bill:{submittedDate,approvalReference,reportReference,expenseEvidence,perDiemRateReference,advanceReceivedPaisa:money(advance),approvedLimitPaisa:money(limit),budgetAvailablePaisa:money(budget),legs:next}};
  travelBillReview(candidate);legs=next;billInput=candidate;},()=>{const r=travelBillReview(billInput);return legs.length+' खण्ड · कुल रु. '+r.grossPaisa/100+' | पाउनुपर्ने '+r.payablePaisa/100+' | फिर्ता '+r.refundPaisa/100+(r.withinSuppliedLimits?' | दिइएको सीमा भित्र (अप्रमाणित)':' | दिइएको सीमा नाघ्यो');},()=>travelBillWorkbook(billInput));
 const p=panel('Petty Cash — सानो नगदी कोष (२४)',[['limit','तोकिएको कोष रु.'],['kind','कार्य',[['opening','स्थापना'],['expense','खर्च'],['replenish','सोधभर्ना']]],['date',dateLabel],['subject','शीर्षक'],['description','विवरण'],['reference','बिल / प्रमाण नं.'],['purpose','प्रयोजन'],['amount','रकम रु.']],v=>{
  const l=money(v.limit);if(limit!==null&&l!==limit)throw Error('तोकिएको कोष बदल्न नमिल्ने।');const {amount,limit:unused,...rest}=v;
  const next=[...petty,{...rest,amountPaisa:money(amount)}],candidate={...scope,limitPaisa:l,events:next};
  pettyCashReview(candidate);petty=next;limit=l;pettyInput=candidate;},()=>{const r=pettyCashReview(pettyInput);return 'बाँकी रु. '+r.balancePaisa/100+' | सोधभर्ना माग रु. '+r.requestPaisa/100;},()=>pettyCashWorkbook(pettyInput));
 const depInput=v=>{const s=getDepositInput(v.asOf);return {...scope,...s,asOf:v.asOf,period:v.period==='year'?'year':v.asOf.slice(0,7),statement:{...scope,asOf:v.asOf,bankDepositPaisa:money(v.amount),reference:v.reference,differenceReason:v.reason},unsupportedOpeningAndForfeitureExcluded:true};};
 const dep=panel('Deposit Financial Statement — धरौटी वित्तीय विवरण (२१)',[['asOf','रुजु मिति'],['period','अवधि',[['month','मासिक'],['year','वर्षगत हालसम्म']]],['amount','धरौटी खाताको बैंक मौज्दात रु.'],['reference','बैंक प्रमाण सन्दर्भ'],['reason','फरकको कारण',null,false]],v=>{depositFinancialReview(depInput(v));},()=>{const v=Object.fromEntries(Object.entries(dep.controls).map(([k,x])=>[k,x.value.trim()])),r=depositFinancialReview(depInput(v));return 'श्रेस्ता बाँकी रु. '+r.remainingPaisa/100+' | बैंक फरक रु. '+r.bankOnlyDifferencePaisa/100+' | कुल फरक रु. '+r.differencePaisa/100;},v=>depositFinancialWorkbook(depInput(v)));
 const reset=()=>{revoke();order=null;legs=[];petty=[];limit=null;billInput=null;pettyInput=null;for(const f of forms)f.reset();for(const a of links)a.hidden=true;for(const s of outputs)s.textContent='';};
 w.addEventListener('pagehide',revoke);
 return {reset,clearExport:revoke,invalidateDeposit(){revoke();dep.hide();}};
}
