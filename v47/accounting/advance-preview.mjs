// Current-year draft-only advance register. No Firebase writes or official budget treatment. BS dates are format/month checked, not calendar verified.
export function previewAdvances({schoolId,fiscalYear,accounts,parties,events,asOf}){
 const bad=m=>{throw Error(m)}, validId=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x;
 const text=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500;
 const money=x=>Number.isSafeInteger(x)&&x>=0;
 const sum=(a,b)=>{const n=a+b;if(!money(n))bad("रकमको सीमा नाघ्यो।");return n};
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)bad("विद्यालय वा आर्थिक वर्ष मिलेन।");
 const yr=Number(fiscalYear.slice(0,4));
 const dateOK=x=>{if(typeof x!=="string"||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x))return false;const [y,m]=x.split("-").map(Number);return (y===yr&&m>=4)||(y===yr+1&&m<=3)};
 if(!dateOK(asOf)||![accounts,parties,events].every(Array.isArray))bad("मिति वा विवरण मिलेन।");
 const index=(items,validate)=>{const map=new Map();for(const x of items){if(!x||!validId(x.id)||map.has(x.id)||x.schoolId!==schoolId||x.active!==true||!text(x.name)||!validate(x))bad("यस विद्यालयको मान्य र सक्रिय विवरण चाहिन्छ।");map.set(x.id,x)}return map};
 const ac=index(accounts,x=>["advance","cash","bank","expense"].includes(x.type));
 const pa=index(parties,x=>["staff","person","organization"].includes(x.type));
 const get=(id,types)=>{const a=ac.get(id);if(!a||!types.includes(a.type))bad("मिल्ने खाता छान्नुहोस्।");return a};
 const ledger=new Map(),seen=new Set(),vouchers=[];
 let totalIssued=0,totalSettled=0,totalRefunded=0;
 const scope={schoolId,fiscalYear};
 for(const e of events){
  if(!e||!validId(e.id)||seen.has(e.id)||e.schoolId!==schoolId||e.fiscalYear!==fiscalYear||!dateOK(e.date)||e.date>asOf||!text(e.description)||!text(e.reference)||!pa.has(e.partyId)||!["issue","settle"].includes(e.kind))bad("पेश्की कारोबारको मिति वा विवरण मिलेन।");
  seen.add(e.id);
 }
 const ordered=[...events].sort((a,b)=>a.date.localeCompare(b.date));
 for(const e of ordered){
  const lines=[];const line=(accountId,debitPaisa,creditPaisa)=>lines.push({accountId,debitPaisa,creditPaisa});
  if(e.kind==="issue"){
   if(!money(e.amountPaisa)||!e.amountPaisa||!validId(e.expenseAccountId))bad("पेश्की रकम वा खर्च शीर्षक मिलेन।");
   get(e.advanceAccountId,["advance"]);get(e.cashAccountId,["cash","bank"]);get(e.expenseAccountId,["expense"]);
   const p=pa.get(e.partyId);
   ledger.set(e.id,{advanceId:e.id,partyId:p.id,partyName:p.name,partyType:p.type,issuedDate:e.date,issueReference:e.reference,description:e.description,advanceAccountId:e.advanceAccountId,expenseAccountId:e.expenseAccountId,issuedPaisa:e.amountPaisa,expenseSettledPaisa:0,refundedPaisa:0,outstandingPaisa:e.amountPaisa,entries:[{id:e.id,date:e.date,reference:e.reference,issuedPaisa:e.amountPaisa,expenseSettledPaisa:0,refundedPaisa:0,outstandingPaisa:e.amountPaisa}]});
   totalIssued=sum(totalIssued,e.amountPaisa);line(e.advanceAccountId,e.amountPaisa,0);line(e.cashAccountId,0,e.amountPaisa);
  }else{
   const a=ledger.get(e.advanceId);
   if(!a||a.partyId!==e.partyId||e.date<a.issuedDate||e.advanceAccountId!==a.advanceAccountId||e.expenseAccountId!==a.expenseAccountId||!money(e.expensePaisa)||!money(e.refundPaisa))bad("सम्बन्धित पेश्की वा फर्छ्योट विवरण मिलेन।");
   const settled=sum(e.expensePaisa,e.refundPaisa);
   if(!settled||settled>a.outstandingPaisa)bad("फर्छ्योट रकम बाँकी पेश्कीभन्दा बढी हुन मिल्दैन।");
   if(e.expensePaisa){if(!text(e.billReference))bad("बिल वा प्रमाणको नम्बर लेख्नुहोस्।");get(e.expenseAccountId,["expense"]);line(e.expenseAccountId,e.expensePaisa,0)}
   if(e.refundPaisa){get(e.cashAccountId,["cash","bank"]);line(e.cashAccountId,e.refundPaisa,0)}
   line(a.advanceAccountId,0,settled);
   a.expenseSettledPaisa=sum(a.expenseSettledPaisa,e.expensePaisa);a.refundedPaisa=sum(a.refundedPaisa,e.refundPaisa);a.outstandingPaisa-=settled;
   totalSettled=sum(totalSettled,e.expensePaisa);totalRefunded=sum(totalRefunded,e.refundPaisa);
   a.entries.push({id:e.id,date:e.date,reference:e.reference,issuedPaisa:0,expenseSettledPaisa:e.expensePaisa,refundedPaisa:e.refundPaisa,outstandingPaisa:a.outstandingPaisa});
  }
  const debit=lines.reduce((n,l)=>sum(n,l.debitPaisa),0),credit=lines.reduce((n,l)=>sum(n,l.creditPaisa),0);
  if(debit!==credit)bad("भौचर मिलेन।");
  vouchers.push({...scope,draftId:e.id,kind:e.kind==="issue"?"advance-issue":"advance-settlement",date:e.date,description:e.description,reference:e.reference,currency:"NPR",status:"draft",previewOnly:true,postingAuthorized:false,lines,totalDebitPaisa:debit,totalCreditPaisa:credit});
 }
 const advances=[...ledger.values()].map(a=>({...a,status:a.outstandingPaisa===0?"settled":"pending"}));
 const outstanding=advances.filter(a=>a.outstandingPaisa>0);
 const byParty=Array.from(pa.values()).map(p=>({partyId:p.id,name:p.name,advances:advances.filter(a=>a.partyId===p.id)})).filter(p=>p.advances.length).map(p=>({...p,outstandingPaisa:p.advances.reduce((n,a)=>sum(n,a.outstandingPaisa),0)}));
 return {...scope,asOf,previewOnly:true,postingAuthorized:false,officialReport:false,scopeNote:"current-year advances only; no prior-year carryforward or official budget recognition",advances,outstanding,byParty,vouchers,totals:{issuedPaisa:totalIssued,expenseSettledPaisa:totalSettled,refundedPaisa:totalRefunded,outstandingPaisa:totalIssued-totalSettled-totalRefunded}};
}
