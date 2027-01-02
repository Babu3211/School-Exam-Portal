// Pure original V47 calculation helpers; output NOT posted, approved or paid.
import {calculateBook} from '../v47/salary-calc.mjs';
import {paidConflicts} from '../v47/salary-extras.mjs';
import {normaliseVoucher,journalLines} from '../v47/accounts-core.mjs';
import {bsWeekday} from '../v47/bs-today.mjs';
import {checkedFinanceData,checkedFinanceInput} from './offline-finance-contract.mjs';
export function previewFinanceDraft(snapshot,input){
 const {selection}=snapshot,data=checkedFinanceData(snapshot.data,selection);input=checkedFinanceInput(input,selection,data);
 if(selection.kind==='salary'){
  const picked=new Set(input.staffIds);
  const book={settings:{...data.settings,fromMonth:input.fromMonth,toMonth:input.toMonth,festivalOption:input.festivalOption},staff:data.staff.map(t=>({...t,included:picked.has(t.id)}))};
  const c=calculateBook(book),conflicts=paidConflicts(book);
  const rows=c.included.map(r=>({id:r.id,name:r.name,nameEn:r.nameEn,rank:r.rank,monthlyGross:r.monthlyGross,periodTotalDed:r.periodTotalDed,festivalAllowance:r.festivalAllowance,taxableGross:r.taxableGross,taxAmount:r.taxAmount,advanceDed:r.advanceDed,netPayable:r.netPayable,epfPeriod:r.epfPeriod,citPeriod:r.citPeriod,insPeriod:r.insPeriod,ssfPeriod:r.ssfPeriod}));
  // Non-finite output must not be displayed as a valid financial draft.
  if([...rows,...[c.totals]].some(r=>Object.values(r).some(v=>typeof v==='number'&&!Number.isFinite(v))))throw Error('Invalid payroll calculation');
  const invalid=rows.filter(r=>!data.staff.find(t=>t.id===r.id)?.scale||r.netPayable<=0).map(r=>r.id);
  return {kind:'salary',rows,totals:c.totals,months:c.months,warnings:data.warnings.filter(w=>!w.id||picked.has(w.id)),conflicts,invalid,requiresOnlineReview:true,postingAuthorized:false,paymentAuthorized:false};
 }
 if(bsWeekday(input.date)===null)throw Error('Invalid BS voucher date');
 const v=normaliseVoucher(input,{fyKey:selection.fy,heads:data.heads,banks:data.banks}),lines=journalLines(v);
 const debit=lines.reduce((n,l)=>n+l.dr,0),credit=lines.reduce((n,l)=>n+l.cr,0);
 if(!Number.isSafeInteger(debit)||debit!==credit)throw Error('Unbalanced draft');
 return {kind:'accounts',voucher:v,lines,debit,credit,requiresOnlineReview:true,postingAuthorized:false,paymentAuthorized:false};
}

// Explicit opt-in auto-recheck only, never an execution/auto-pay coordinator.
// Browser reopening/foreground/online events help when iOS pauses timers.
// Keep one local attempt in flight; callers stop it on logout or school switch.
export function createFinanceReviewCoordinator({device,selections,getSession,transport,onStatus=()=>{},confirmed=false,win=globalThis.window,doc=globalThis.document,online=()=>globalThis.navigator?.onLine!==false}={}){
 if(confirmed!==true||!device?.reviewFinanceDraft||!win?.addEventListener||!doc?.addEventListener||!Array.isArray(selections)||!selections.length||selections.length>2||typeof getSession!=='function')throw Error('Explicit automatic finance review consent required');
 const selected=selections.map(s=>({...s}));let started=false,inFlight=null;
 const next=async()=>{
  if(!started||!online())return;
  if(inFlight)return inFlight;
  inFlight=(async()=>{
   for(const selection of selected){
    if(!started||!online())break;
    let result;try{const draft=await device.reviewFinanceDraft({selection,getSession,transport,confirmed:true});result={selection,status:draft?.status??'no-draft',id:draft?.id??null,postingAuthorized:false};}
    catch(e){result={selection,status:'review-required',code:e?.code??'unavailable',postingAuthorized:false};}
    if(started)try{onStatus(result);}catch{}
   }
  })();
  try{await inFlight;}finally{inFlight=null;}
 };
 const trigger=()=>{void next();},visible=()=>{if(doc.visibilityState==='visible')trigger();};
 return Object.freeze({start(){if(started)return;started=true;win.addEventListener('online',trigger);win.addEventListener('focus',trigger);doc.addEventListener('visibilitychange',visible);trigger();},stop(){started=false;win.removeEventListener('online',trigger);win.removeEventListener('focus',trigger);doc.removeEventListener('visibilitychange',visible);},check:next});
}
