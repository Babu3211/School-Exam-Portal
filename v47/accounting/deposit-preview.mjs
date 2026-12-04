// Current-year deposit liability preview; no revenue recognition, carryforward, forfeiture or authorized posting. BS dates syntax/month only.
export function previewDeposits({schoolId,fiscalYear,asOf,accounts,parties,events}){
 const fail=m=>{throw Error(m)},id=x=>typeof x==="string"&&x.length>0&&x.length<=128&&x.trim()===x,txt=x=>typeof x==="string"&&x.trim().length>0&&x.length<=500,amt=x=>Number.isSafeInteger(x)&&x>=0;
 const plus=(a,b)=>{const n=a+b;if(!amt(n))fail("रकमको सीमा नाघ्यो।");return n};
 if(typeof schoolId!=="string"||!/^\d{9}$/.test(schoolId)||typeof fiscalYear!=="string"||!/^\d{4}\/\d{2}$/.test(fiscalYear)||Number(fiscalYear.slice(5))!==(Number(fiscalYear.slice(0,4))+1)%100)fail("विद्यालय वा आर्थिक वर्ष मिलेन।");
 const yr=Number(fiscalYear.slice(0,4));
 const date=x=>{if(typeof x!=="string"||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(x))return false;const [y,m]=x.split("-").map(Number);return (y===yr&&m>=4)||(y===yr+1&&m<=3)};
 if(!date(asOf)||![accounts,parties,events].every(Array.isArray))fail("मिति वा विवरण मिलेन।");
 const index=(items,types)=>{const m=new Map();for(const a of items){if(!a||!id(a.id)||m.has(a.id)||a.schoolId!==schoolId||a.active!==true||!txt(a.name)||!types.includes(a.type))fail("विद्यालयको सक्रिय विवरण छान्नुहोस्।");m.set(a.id,a)}return m};
 const ac=index(accounts,["deposit","cash","bank"]),pa=index(parties,["person","staff","organization"]);
 const account=(id,types)=>{if(!types.includes(ac.get(id)?.type))fail("मिल्ने खाता छान्नुहोस्।")};
 const seen=new Set(),records=new Map(),vouchers=[];
 let receivedPaisa=0,returnedPaisa=0;
 for(const e of events){if(!e||!id(e.id)||seen.has(e.id)||e.schoolId!==schoolId||e.fiscalYear!==fiscalYear||!date(e.date)||e.date>asOf||!pa.has(e.partyId)||!txt(e.description)||!txt(e.reference)||!amt(e.amountPaisa)||e.amountPaisa===0||!["receive","refund"].includes(e.kind))fail("धरौटी कारोबारको विवरण मिलेन।");seen.add(e.id)}
 for(const e of [...events].sort((a,b)=>a.date.localeCompare(b.date))){
  account(e.depositAccountId,["deposit"]);account(e.cashAccountId,["cash","bank"]);
  const p=e.amountPaisa,receive=e.kind==="receive";
  if(receive){records.set(e.id,{depositId:e.id,partyId:e.partyId,partyName:pa.get(e.partyId).name,depositAccountId:e.depositAccountId,receivedDate:e.date,receivedPaisa:p,returnedPaisa:0,balancePaisa:p,entries:[{id:e.id,date:e.date,reference:e.reference,receivedPaisa:p,returnedPaisa:0,balancePaisa:p}]});receivedPaisa=plus(receivedPaisa,p)}
  else {const r=records.get(e.depositId);if(!r||r.partyId!==e.partyId||r.depositAccountId!==e.depositAccountId||e.date<r.receivedDate||p>r.balancePaisa)fail("सम्बन्धित धरौटी वा फिर्ता रकम मिलेन।");r.returnedPaisa=plus(r.returnedPaisa,p);r.balancePaisa-=p;r.entries.push({id:e.id,date:e.date,reference:e.reference,receivedPaisa:0,returnedPaisa:p,balancePaisa:r.balancePaisa});returnedPaisa=plus(returnedPaisa,p)}
  vouchers.push({schoolId,fiscalYear,draftId:e.id,date:e.date,description:e.description,reference:e.reference,kind:receive?"deposit-receive":"deposit-refund",currency:"NPR",status:"draft",previewOnly:true,postingAuthorized:false,lines:[{accountId:receive?e.cashAccountId:e.depositAccountId,debitPaisa:p,creditPaisa:0},{accountId:receive?e.depositAccountId:e.cashAccountId,debitPaisa:0,creditPaisa:p}],totalDebitPaisa:p,totalCreditPaisa:p});
 }
 const deposits=[...records.values()].map(r=>({...r,status:r.balancePaisa?"pending":"refunded"}));
 const byParty=[...pa.values()].map(p=>({partyId:p.id,name:p.name,deposits:deposits.filter(r=>r.partyId===p.id)})).filter(p=>p.deposits.length).map(p=>({...p,balancePaisa:p.deposits.reduce((n,r)=>plus(n,r.balancePaisa),0)}));
 return {schoolId,fiscalYear,asOf,previewOnly:true,postingAuthorized:false,officialReport:false,deposits,byParty,vouchers,totals:{receivedPaisa,returnedPaisa,balancePaisa:receivedPaisa-returnedPaisa}};
}
