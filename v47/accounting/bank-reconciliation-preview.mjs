// Current-year arithmetic reconciliation preview only; manual statement amounts, no bank API or verification, no journal posting. BS dates syntax/month checked only.
export function reconcileBankPreview({schoolId,fiscalYear,asOf,bankAccount,bookBalancePaisa,statementBalancePaisa,items}){
 const bad=m=>{throw Error(m)},id=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x;
 const safe=x=>Number.isSafeInteger(x),add=(a,b)=>{const n=a+b;if(!safe(n))bad("रकमको सीमा नाघ्यो।");return n};
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)bad("विद्यालय वा आर्थिक वर्ष मिलेन।");
 const yr=Number(fiscalYear.slice(0,4));
 const dateOK=x=>typeof x==="string"&&/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x);
 if(!dateOK(asOf))bad("मिलान मिति मिलेन।");
 const [y,m]=asOf.split("-").map(Number);if(!((y===yr&&m>=4)||(y===yr+1&&m<=3)))bad("मिलान मिति आर्थिक वर्षभित्र हुनुपर्छ।");
 if(!bankAccount||!id(bankAccount.id)||bankAccount.schoolId!==schoolId||bankAccount.type!=="bank"||bankAccount.active!==true||!safe(bookBalancePaisa)||!safe(statementBalancePaisa)||!Array.isArray(items))bad("बैंक वा मौज्दात विवरण मिलेन।");
 const groups={depositInTransit:0,unpresentedCheque:0,bankCreditNotInBook:0,bankDebitNotInBook:0};
 const seen=new Set(),refs=new Set(),rows=[];
 for(const e of items){
  if(!e||!id(e.id)||seen.has(e.id)||!id(e.reference)||refs.has(e.reference)||e.schoolId!==schoolId||e.fiscalYear!==fiscalYear||e.bankAccountId!==bankAccount.id||!dateOK(e.date)||e.date>asOf||!Object.hasOwn(groups,e.kind)||!safe(e.amountPaisa)||e.amountPaisa<=0||typeof e.description!=="string"||!e.description.trim()||e.description.length>500)bad("मिलान विवरण वा प्रमाण नम्बर मिलेन।");
  const [ey,em]=e.date.split("-").map(Number);if(!((ey===yr&&em>=4)||(ey===yr+1&&em<=3)))bad("कारोबार आर्थिक वर्षभित्र हुनुपर्छ।");
  seen.add(e.id);refs.add(e.reference);groups[e.kind]=add(groups[e.kind],e.amountPaisa);rows.push({...e});
 }
 const adjustedStatementPaisa=add(add(statementBalancePaisa,groups.depositInTransit),-groups.unpresentedCheque);
 const adjustedBookPaisa=add(add(bookBalancePaisa,groups.bankCreditNotInBook),-groups.bankDebitNotInBook);
 const differencePaisa=add(adjustedBookPaisa,-adjustedStatementPaisa);
 return {schoolId,fiscalYear,asOf,bankAccountId:bankAccount.id,bookBalancePaisa,statementBalancePaisa,groups,rows,adjustedStatementPaisa,adjustedBookPaisa,differencePaisa,arithmeticallyMatched:differencePaisa===0,bookAdjustmentRequired:groups.bankCreditNotInBook>0||groups.bankDebitNotInBook>0,previewOnly:true,postingAuthorized:false,officialReport:false};
}
