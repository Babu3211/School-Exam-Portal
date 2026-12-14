import {previewAdvances} from './advance-preview.mjs';
import {previewDeposits} from './deposit-preview.mjs';
// Incremental current-year subledger candidate. Read one linked obligation,
// never reconstruct a fictitious past settlement. Original issuance evidence
// and cumulative amounts are retained; all writes require the atomic adapter.
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const money=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!money(n))throw Error('रकम सीमा नाघ्यो।');return n;};
export function subledgerTarget(source){
 if(!source||!['advance','deposit'].includes(source.type))return null;
 const d=source.data,first=source.type==='advance'?d.kind==='issue':d.kind==='receive';
 if(!['issue','settle'].includes(d.kind)&&source.type==='advance'||!['receive','refund'].includes(d.kind)&&source.type==='deposit')throw Error('कारोबार प्रकार मिलेन।');
 const link=first?d.id:source.type==='advance'?d.advanceId:d.depositId;
 if(!id(link)||!first&&link===d.id)throw Error('सम्बन्धित कारोबार मिलेन।');
 return {type:source.type,id:link,first,key:source.type+'-'+link};
}
export function planBoundedSubledger({schoolId,fiscalYear,asOf,accounts,parties,source,linked=null}){
 const target=subledgerTarget(source);if(!target)throw Error('पेश्की वा धरौटी आवश्यक छ।');
 const scope={schoolId,fiscalYear},d=source.data,advance=target.type==='advance';
 const engine=advance?previewAdvances:previewDeposits;
 const permitted=advance?['advance','cash','bank','expense']:['deposit','cash','bank'];
 const relevant=accounts.filter(a=>permitted.includes(a.type));
 const events=target.first?[d]:[linked?.original,d];
 if(target.first&&linked)throw Error('सम्बन्धित अभिलेख पहिले नै छ।');
 if(!target.first){
  if(!linked||linked.schoolId!==schoolId||linked.fiscalYear!==fiscalYear||linked.type!==target.type||linked.id!==target.id||linked.original?.id!==target.id||linked.original.kind!==(advance?'issue':'receive')||!money(linked.original.amountPaisa)||!money(linked.outstandingPaisa)||!money(linked.expensePaisa)||!money(linked.refundedPaisa)||add(add(linked.outstandingPaisa,linked.expensePaisa),linked.refundedPaisa)!==linked.original.amountPaisa||(!advance&&linked.expensePaisa!==0)||typeof linked.lastDate!=='string'||d.date<linked.lastDate)throw Error('सम्बन्धित स्वीकृत अभिलेख मिलेन।');
 }
 // Reuse existing scope, party, account, date, bill and amount validation.
 const projection=engine({...scope,asOf,accounts:relevant,parties,events});
 const voucher=projection.vouchers.at(-1);
 if(voucher.draftId!==d.id)throw Error('भौचर क्रम मिलेन।');
 let next;
 if(target.first)next={...scope,type:target.type,id:target.id,original:{...d},outstandingPaisa:d.amountPaisa,expensePaisa:0,refundedPaisa:0,lastDate:d.date};
 else{
  const expense=advance?d.expensePaisa:0,refund=advance?d.refundPaisa:d.amountPaisa,total=add(expense,refund);
  if(total>linked.outstandingPaisa)throw Error('बाँकी रकमभन्दा बढी फर्छ्योट वा फिर्ता।');
  next={...linked,outstandingPaisa:linked.outstandingPaisa-total,expensePaisa:add(linked.expensePaisa,expense),refundedPaisa:add(linked.refundedPaisa,refund),lastDate:d.date};
 }
 return {target,voucher,next,previewOnly:true,postingAuthorized:false};
}
