// Read-only draft projections; not official forms or authorized posting.
// BS day validation is syntactic; fiscal month boundaries are Shrawan–Ashadh.
export function buildAccountingPreview({schoolId,fiscalYear,accounts,opening=[],vouchers=[],budgets=[]}){
 const fail=msg=>{throw Error(msg)};
 const integer=n=>Number.isSafeInteger(n)&&n>=0;
 const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail("रकमको सीमा नाघ्यो।");return n};
 const id=s=>typeof s==="string"&&s.trim()===s&&s.length>0&&s.length<=128;
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)fail("विद्यालय वा आर्थिक वर्ष मिलेन।");
 if(![accounts,opening,vouchers,budgets].every(Array.isArray))fail("लेखा विवरण मिलेन।");
 const catalog=new Map(),rows=new Map(),cashBooks=new Map(),openingSeen=new Set();
 for(const a of accounts){
  if(!a||!id(a.id)||catalog.has(a.id)||a.schoolId!==schoolId||a.active!==true||!["cash","bank","income","expense","asset","liability","equity"].includes(a.type)||typeof a.name!=="string"||!a.name.trim())fail("यस विद्यालयको मान्य खाता आवश्यक छ।");
  catalog.set(a.id,a);rows.set(a.id,{accountId:a.id,name:a.name,type:a.type,openingDebitPaisa:0,openingCreditPaisa:0,debitPaisa:0,creditPaisa:0,entries:[]});
  if(["cash","bank"].includes(a.type))cashBooks.set(a.id,{accountId:a.id,name:a.name,openingPaisa:0,receivedPaisa:0,paidPaisa:0,balancePaisa:0,entries:[]});
 }
 let od=0,oc=0;
 for(const o of opening){
  if(!o||o.schoolId!==schoolId||o.fiscalYear!==fiscalYear||!catalog.has(o.accountId)||openingSeen.has(o.accountId)||!integer(o.debitPaisa)||!integer(o.creditPaisa)||(o.debitPaisa&&o.creditPaisa))fail("सुरु मौज्दात मिलेन।");
  const row=rows.get(o.accountId);
  if(["income","expense"].includes(row.type)&&(o.debitPaisa||o.creditPaisa))fail("नयाँ आर्थिक वर्षमा आम्दानी/खर्चको सुरु मौज्दात शून्य हुनुपर्छ।");
  if(cashBooks.has(o.accountId)&&o.creditPaisa)fail("नगद वा बैंकको सुरु ऋणात्मक मौज्दात यस नमुनामा स्वीकार हुँदैन।");
  openingSeen.add(o.accountId);row.openingDebitPaisa=o.debitPaisa;row.openingCreditPaisa=o.creditPaisa;od=add(od,o.debitPaisa);oc=add(oc,o.creditPaisa);
  const book=cashBooks.get(o.accountId);if(book){book.openingPaisa=o.debitPaisa;book.balancePaisa=o.debitPaisa}
 }
 if(od!==oc)fail("सुरु मौज्दातको डेबिट र क्रेडिट बराबर हुनुपर्छ।");
 const seen=new Set(),ordered=[];
 const startYear=Number(fiscalYear.slice(0,4));
 for(const v of vouchers){
  if(!v||!id(v.draftId)||seen.has(v.draftId)||v.schoolId!==schoolId||v.fiscalYear!==fiscalYear||v.status!=="draft"||v.previewOnly!==true||v.postingAuthorized!==false||v.currency!=="NPR"||!["income","expense"].includes(v.kind)||typeof v.description!=="string"||!v.description.trim()||typeof v.date!=="string"||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(v.date)||!Array.isArray(v.lines)||v.lines.length!==2)fail("मान्य र नदोहोरिएको मस्यौदा भौचर आवश्यक छ।");
  const [y,m]=v.date.split("-").map(Number);
  if(!((y===startYear&&m>=4)||(y===startYear+1&&m<=3)))fail("कारोबार आर्थिक वर्षभित्र हुनुपर्छ।");
  const [d,c]=v.lines;
  if(!d||!c||d.accountId===c.accountId||!catalog.has(d.accountId)||!catalog.has(c.accountId)||!integer(d.debitPaisa)||d.debitPaisa===0||d.creditPaisa!==0||c.debitPaisa!==0||c.creditPaisa!==d.debitPaisa||v.totalDebitPaisa!==d.debitPaisa||v.totalCreditPaisa!==c.creditPaisa)fail("भौचरको डेबिट र क्रेडिट मिलेन।");
  const income=v.kind==="income";
  if(!cashBooks.has(income?d.accountId:c.accountId)||catalog.get(income?c.accountId:d.accountId).type!==(income?"income":"expense"))fail("भौचरको खाता शीर्षक मिलेन।");
  seen.add(v.draftId);ordered.push(v);
 }
 ordered.sort((a,b)=>a.date.localeCompare(b.date)); // same-day input order retained; no official posting sequence implied
 let incomePaisa=0,expensePaisa=0;
 for(const v of ordered){
  const amount=v.totalDebitPaisa,inc=v.kind==="income";
  if(inc)incomePaisa=add(incomePaisa,amount);else expensePaisa=add(expensePaisa,amount);
  for(const l of v.lines){
   const row=rows.get(l.accountId);row.debitPaisa=add(row.debitPaisa,l.debitPaisa);row.creditPaisa=add(row.creditPaisa,l.creditPaisa);
   const balancePaisa=add(add(row.openingDebitPaisa,row.debitPaisa),-add(row.openingCreditPaisa,row.creditPaisa));
   const entry={draftId:v.draftId,date:v.date,description:v.description,debitPaisa:l.debitPaisa,creditPaisa:l.creditPaisa,balancePaisa};
   row.entries.push(entry);
   const book=cashBooks.get(l.accountId);
   if(book){book.receivedPaisa=add(book.receivedPaisa,l.debitPaisa);book.paidPaisa=add(book.paidPaisa,l.creditPaisa);book.balancePaisa=balancePaisa;book.entries.push({...entry,receivedPaisa:l.debitPaisa,paidPaisa:l.creditPaisa});}
  }
 }
 let trialDebitPaisa=0,trialCreditPaisa=0,cashBankPaisa=0;
 const ledger=[...rows.values()].map(r=>{const balancePaisa=add(add(r.openingDebitPaisa,r.debitPaisa),-add(r.openingCreditPaisa,r.creditPaisa));const closingDebitPaisa=Math.max(0,balancePaisa),closingCreditPaisa=Math.max(0,-balancePaisa);trialDebitPaisa=add(trialDebitPaisa,closingDebitPaisa);trialCreditPaisa=add(trialCreditPaisa,closingCreditPaisa);return {...r,closingDebitPaisa,closingCreditPaisa}});
 for(const b of cashBooks.values())cashBankPaisa=add(cashBankPaisa,b.balancePaisa);
 if(trialDebitPaisa!==trialCreditPaisa)fail("सन्तुलन परीक्षण मिलेन।");
 const budgetMap=new Map();
 for(const b of budgets){
  if(!b||b.schoolId!==schoolId||b.fiscalYear!==fiscalYear||catalog.get(b.accountId)?.type!=="expense"||budgetMap.has(b.accountId)||!integer(b.approvedPaisa))fail("बजेट शीर्षक वा रकम मिलेन।");
  budgetMap.set(b.accountId,b.approvedPaisa);
 }
 const budget=ledger.filter(r=>r.type==="expense").map(r=>{const approvedPaisa=budgetMap.get(r.accountId)??null;return {accountId:r.accountId,name:r.name,approvedPaisa,expensePaisa:r.debitPaisa,remainingPaisa:approvedPaisa===null?null:add(approvedPaisa,-r.debitPaisa),status:approvedPaisa===null?"not-configured":r.debitPaisa>approvedPaisa?"over-budget":"within-budget"}});
 const warnings=[];
 for(const b of cashBooks.values())if(b.balancePaisa<0||b.entries.some(e=>e.balancePaisa<0))warnings.push({code:"negative-cash-bank",accountId:b.accountId});
 for(const b of budget)if(b.status==="over-budget"||(b.status==="not-configured"&&b.expensePaisa>0))warnings.push({code:b.status,accountId:b.accountId});
 return {schoolId,fiscalYear,previewOnly:true,postingAuthorized:false,officialReport:false,summary:{incomePaisa,expensePaisa,cashBankPaisa,voucherCount:ordered.length},cashBooks:[...cashBooks.values()],ledger,trialBalance:{debitPaisa:trialDebitPaisa,creditPaisa:trialCreditPaisa,balanced:true},budget,warnings};
}
