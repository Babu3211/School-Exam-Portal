// Common current-year journal projection. Drafts only, no official budget recognition or posting. BS dates syntax/month checked. Use the source-validating unified wrapper for party subledgers.
export function projectJournal({schoolId,fiscalYear,asOf,accounts,opening=[],vouchers=[],budgets=[]}){
 const fail=m=>{throw Error(m)},id=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x,amt=x=>Number.isSafeInteger(x)&&x>=0;
 const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail("रकमको सीमा नाघ्यो।");return n};
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)fail("विद्यालय वा आर्थिक वर्ष मिलेन।");
 const yr=Number(fiscalYear.slice(0,4));
 const dateOK=x=>{if(typeof x!=="string"||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x))return false;const [y,m]=x.split("-").map(Number);return (y===yr&&m>=4)||(y===yr+1&&m<=3)};
 if(!dateOK(asOf)||![accounts,opening,vouchers,budgets].every(Array.isArray))fail("मिति वा लेखा विवरण मिलेन।");
 const rows=new Map(),cashBooks=new Map();
 const cash=t=>["cash","bank"].includes(t);
 for(const a of accounts){
  if(!a||!id(a.id)||rows.has(a.id)||a.schoolId!==schoolId||a.active!==true||typeof a.name!=="string"||!a.name.trim()||!["cash","bank","income","expense","advance","deposit","asset","liability","equity"].includes(a.type))fail("विद्यालयको सक्रिय खाता आवश्यक छ।");
  rows.set(a.id,{accountId:a.id,name:a.name,type:a.type,openingDebitPaisa:0,openingCreditPaisa:0,debitPaisa:0,creditPaisa:0,entries:[]});
  if(cash(a.type))cashBooks.set(a.id,{accountId:a.id,name:a.name,openingPaisa:0,receivedPaisa:0,paidPaisa:0,balancePaisa:0,entries:[]});
 }
 let od=0,oc=0;const opened=new Set();
 for(const o of opening){
  const r=rows.get(o?.accountId);
  if(!r||opened.has(o.accountId)||o.schoolId!==schoolId||o.fiscalYear!==fiscalYear||!amt(o.debitPaisa)||!amt(o.creditPaisa)||(o.debitPaisa&&o.creditPaisa))fail("सुरु मौज्दात मिलेन।");
  if(["income","expense","advance","deposit"].includes(r.type)&&(o.debitPaisa||o.creditPaisa))fail("यो नमुनामा आम्दानी, खर्च, पेश्की वा धरौटीको सुरु मौज्दात स्वीकार हुँदैन।");
  if(cash(r.type)&&o.creditPaisa)fail("ऋणात्मक सुरु बैंक मौज्दात स्वीकार हुँदैन।");
  opened.add(o.accountId);r.openingDebitPaisa=o.debitPaisa;r.openingCreditPaisa=o.creditPaisa;od=add(od,o.debitPaisa);oc=add(oc,o.creditPaisa);
  const b=cashBooks.get(o.accountId);if(b){b.openingPaisa=o.debitPaisa;b.balancePaisa=o.debitPaisa;}
 }
 if(od!==oc)fail("सुरु मौज्दातको डेबिट र क्रेडिट बराबर हुनुपर्छ।");
 const types={income:[["cash","bank"],["income"]],expense:[["expense"],["cash","bank"]],"advance-issue":[["advance"],["cash","bank"]],"advance-settlement":[["expense","cash","bank"],["advance"]],"deposit-receive":[["cash","bank"],["deposit"]],"deposit-refund":[["deposit"],["cash","bank"]]};
 const seen=new Set(),ordered=[];
 for(const v of vouchers){
  if(!v||!id(v.draftId)||seen.has(v.draftId)||v.schoolId!==schoolId||v.fiscalYear!==fiscalYear||v.status!=="draft"||v.previewOnly!==true||v.postingAuthorized!==false||v.currency!=="NPR"||!Object.hasOwn(types,v.kind)||!dateOK(v.date)||v.date>asOf||typeof v.description!=="string"||!v.description.trim()||v.description.length>500||!Array.isArray(v.lines)||v.lines.length<2||v.lines.length>(v.kind==="advance-settlement"?3:2))fail("मान्य र नदोहोरिएको मस्यौदा भौचर चाहिन्छ।");
  let d=0,c=0,dc=0,cc=0;const lineIds=new Set(),debitKinds=new Set();
  for(const l of v.lines){
   const r=rows.get(l?.accountId);
   if(!r||lineIds.has(l.accountId)||!amt(l.debitPaisa)||!amt(l.creditPaisa)||Boolean(l.debitPaisa)===Boolean(l.creditPaisa))fail("भौचरको खाता वा रकम मिलेन।");
   lineIds.add(l.accountId);
   if(!types[v.kind][l.debitPaisa?0:1].includes(r.type))fail("भौचरको शीर्षक मिलेन।");
   if(l.debitPaisa){dc++;debitKinds.add(cash(r.type)?"cash":r.type)}else cc++;
   d=add(d,l.debitPaisa);c=add(c,l.creditPaisa);
  }
  if(d!==c||d!==v.totalDebitPaisa||c!==v.totalCreditPaisa||cc!==1||dc!==v.lines.length-1||debitKinds.size!==dc)fail("भौचरको डेबिट र क्रेडिट मिलेन।");
  seen.add(v.draftId);ordered.push(v);
 }
 ordered.sort((a,b)=>a.date.localeCompare(b.date));
 for(const v of ordered)for(const l of v.lines){
  const r=rows.get(l.accountId);r.debitPaisa=add(r.debitPaisa,l.debitPaisa);r.creditPaisa=add(r.creditPaisa,l.creditPaisa);
  const balancePaisa=add(add(r.openingDebitPaisa,r.debitPaisa),-add(r.openingCreditPaisa,r.creditPaisa));
  const entry={draftId:v.draftId,kind:v.kind,date:v.date,description:v.description,debitPaisa:l.debitPaisa,creditPaisa:l.creditPaisa,balancePaisa};
  r.entries.push(entry);
  if((r.type==="advance"&&balancePaisa<0)||(r.type==="deposit"&&balancePaisa>0))fail("पेश्की वा धरौटीको मौज्दात मिलेन।");
  const b=cashBooks.get(l.accountId);if(b){b.receivedPaisa=add(b.receivedPaisa,l.debitPaisa);b.paidPaisa=add(b.paidPaisa,l.creditPaisa);b.balancePaisa=balancePaisa;b.entries.push({...entry,receivedPaisa:l.debitPaisa,paidPaisa:l.creditPaisa})}
 }
 let incomePaisa=0,expensePaisa=0,advancePaisa=0,depositPaisa=0,cashBankPaisa=0,trialDebitPaisa=0,trialCreditPaisa=0;
 const ledger=[...rows.values()].map(r=>{
  const balancePaisa=add(add(r.openingDebitPaisa,r.debitPaisa),-add(r.openingCreditPaisa,r.creditPaisa)),closingDebitPaisa=Math.max(0,balancePaisa),closingCreditPaisa=Math.max(0,-balancePaisa);
  trialDebitPaisa=add(trialDebitPaisa,closingDebitPaisa);trialCreditPaisa=add(trialCreditPaisa,closingCreditPaisa);
  if(r.type==="income")incomePaisa=add(incomePaisa,closingCreditPaisa);
  if(r.type==="expense")expensePaisa=add(expensePaisa,closingDebitPaisa);
  if(r.type==="advance")advancePaisa=add(advancePaisa,closingDebitPaisa);
  if(r.type==="deposit")depositPaisa=add(depositPaisa,closingCreditPaisa);
  if(cash(r.type))cashBankPaisa=add(cashBankPaisa,balancePaisa);
  return {...r,closingDebitPaisa,closingCreditPaisa};
 });
 if(trialDebitPaisa!==trialCreditPaisa)fail("सन्तुलन परीक्षण मिलेन।");
 const budgetMap=new Map(),warnings=[];
 for(const b of budgets){if(!b||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||rows.get(b.accountId)?.type!=="expense"||budgetMap.has(b.accountId)||!amt(b.approvedPaisa))fail("बजेट विवरण मिलेन।");budgetMap.set(b.accountId,b.approvedPaisa)}
 const budget=ledger.filter(r=>r.type==="expense").map(r=>{const approvedPaisa=budgetMap.get(r.accountId)??null,expensePaisa=r.closingDebitPaisa,remainingPaisa=approvedPaisa===null?null:add(approvedPaisa,-expensePaisa),status=approvedPaisa===null?"not-configured":remainingPaisa<0?"over-budget":"within-budget";if(status==="over-budget"||(status==="not-configured"&&expensePaisa>0))warnings.push({code:status,accountId:r.accountId});return {accountId:r.accountId,name:r.name,approvedPaisa,expensePaisa,remainingPaisa,status}});
 for(const b of cashBooks.values())if(b.balancePaisa<0||b.entries.some(e=>e.balancePaisa<0))warnings.push({code:"negative-cash-bank",accountId:b.accountId});
 return {schoolId,fiscalYear,asOf,previewOnly:true,postingAuthorized:false,officialReport:false,summary:{incomePaisa,expensePaisa,advancePaisa,depositPaisa,cashBankPaisa,voucherCount:ordered.length},ledger,cashBooks:[...cashBooks.values()],trialBalance:{debitPaisa:trialDebitPaisa,creditPaisa:trialCreditPaisa,balanced:true},budget,warnings};
}
