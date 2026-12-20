// In-memory settings only. Income account labels are not separate restricted-fund ledgers; no official economic codes or budget approval.
export function validFiscalYear(value){
 return typeof value==="string"&&/^\d{4}\/\d{2}$/.test(value)&&Number(value.slice(0,4))>=2000&&Number(value.slice(0,4))<=2099&&Number(value.slice(5))===(Number(value.slice(0,4))+1)%100;
}
export function previewSettingsChange({schoolId,fiscalYear,accounts,budgets,action,accountType,accountName,accountId,approvedPaisa,hasFinancialRecords=false}){
 const fail=m=>{throw Error(m)};
 const validName=x=>typeof x==="string"&&x.trim()===x&&x.length>=2&&x.length<=100;
 const id=x=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
 const amt=x=>Number.isSafeInteger(x)&&x>=0;
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||!validFiscalYear(fiscalYear)||!Array.isArray(accounts)||!Array.isArray(budgets)||typeof hasFinancialRecords!=="boolean")fail("विद्यालय वा आर्थिक वर्षको सेटिङ मिलेन।");
 const seen=new Set(),names=new Set(),types=["cash","bank","income","expense","advance","deposit","asset","liability","equity"];
 const normalize=x=>x.normalize("NFC").toLowerCase().replace(/\s+/g," ");
 for(const a of accounts){if(!a||a.schoolId!==schoolId||a.active!==true||!id(a.id)||seen.has(a.id)||!validName(a.name)||!types.includes(a.type)||names.has(normalize(a.name)))fail("खाता शीर्षक मिलेन।");seen.add(a.id);names.add(normalize(a.name))}
 const budgetIds=new Set();
 for(const b of budgets){if(!b||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||budgetIds.has(b.accountId)||accounts.find(a=>a.id===b.accountId)?.type!=="expense"||!amt(b.approvedPaisa))fail("बजेट सेटिङ मिलेन।");budgetIds.add(b.accountId)}
 let nextAccounts=[...accounts],nextBudgets=[...budgets];
 if(action==="add-account"){
  if(!["cash","bank","income","expense"].includes(accountType)||!validName(accountName)||names.has(normalize(accountName)))fail("नदोहोरिने खाता नाम र प्रकार राख्नुहोस्।");
  let i=1;while(seen.has("custom-"+i))i++;
  nextAccounts.push({id:"custom-"+i,schoolId,type:accountType,name:accountName,active:true});
 }else if(action==="set-budget"){
  if(hasFinancialRecords)fail("कारोबार सुरु भएपछि नमुना बजेट फेरबदल गर्न मिल्दैन।");
  if(accounts.find(a=>a.id===accountId)?.type!=="expense"||!amt(approvedPaisa))fail("खर्च शीर्षक र बजेट रकम मिलेन।");
  nextBudgets=nextBudgets.filter(b=>b.accountId!==accountId);
  nextBudgets.push({schoolId,fiscalYear,accountId,approvedPaisa});
 }else fail("सेटिङ कार्य मिलेन।");
 let total=0;for(const b of nextBudgets){total+=b.approvedPaisa;if(!amt(total))fail("कुल बजेटको सीमा नाघ्यो।");}
 return {schoolId,fiscalYear,accounts:nextAccounts,budgets:nextBudgets,totalBudgetPaisa:total,previewOnly:true,postingAuthorized:false};
}
