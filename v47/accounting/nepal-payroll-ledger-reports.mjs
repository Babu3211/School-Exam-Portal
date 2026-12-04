// Reports from one freshly calculated synthetic payroll ledger projection.
// No read/write adapter, no official reports or production dashboard access.
import {projectPayrollLedger} from './nepal-payroll-ledger-bridge.mjs';
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n)||n<0)throw Error('रकम सीमा नाघ्यो।');return n;};
const total=(rows,k)=>rows.reduce((n,r)=>add(n,r[k]),0);
const rupees=x=>x/100;
const names=['साउन','भदौ','असोज','कार्तिक','मंसिर','पुस','माघ','फागुन','चैत','वैशाख','जेठ','असार'];
export function payrollLedgerReports(input){
 const d=projectPayrollLedger(input),fy=d.fiscalYear,y=Number(fy.slice(0,4)),cutoff=d.asOf.slice(0,7);
 const months=Array.from({length:12},(_,i)=>({month:String(y+Number(i>=9))+'-'+String((i+3)%12+1).padStart(2,'0'),name:names[i]}));
 let pending=0;
 const timeline=months.filter(m=>m.month<=cutoff).map(m=>{
  const r=d.monthly.find(x=>x.month===m.month)??{expensePaisa:0,bankOutflowPaisa:0,deductionCreditPaisa:0,deductionDebitPaisa:0};
  pending=add(pending,r.deductionCreditPaisa)-r.deductionDebitPaisa;if(pending<0)throw Error('कट्टी हिसाब मिलेन।');
  return {...m,...r,loaded:d.payrollMonths.includes(m.month),pendingPaisa:pending};
 });
 const baseExpensePaisa=d.summary.expensePaisa-d.payrollExpensePaisa;
 if(pending!==d.outstandingPaisa||total(timeline,'expensePaisa')!==d.payrollExpensePaisa||total(timeline,'bankOutflowPaisa')!==d.payrollBankOutflowPaisa)throw Error('मासिक हिसाब मिलेन।');
 const metadata=['परीक्षण मस्यौदा — आधिकारिक होइन; Posting निषेध।','विद्यालय '+d.schoolId+' | आर्थिक वर्ष '+fy+' | मिति '+d.asOf+' | आधार संशोधन '+d.baseRevision,'तलब स्रोत भएका महिना: '+d.payrollMonths.join(', '),'स्रोत नभएको महिनाको शून्य रकम वास्तविक शून्य भएको प्रमाण होइन।','मासिक विवरणमा तलब कारोबार मात्र; अन्य खर्चको मासिक विवरण समावेश छैन।'];
 const report=(key,title,headers,rows)=>({title,headers,rows,metadata:[...metadata],sheetName:key,filename:'payroll-'+key+'-'+fy.replace('/','-')+'.xlsx'});
 const monthly=report('Monthly','मासिक तलब खर्च र कट्टी',['महिना','तलब स्रोत','तलब लागत रु.','बैंक निकास रु.','कट्टी सिर्जना रु.','कट्टी दाखिला रु.','कट्टी बाँकी रु.'],[...timeline.map(r=>[r.name+' ('+r.month+')',r.loaded?'समावेश':'स्रोत समावेश छैन',...['expensePaisa','bankOutflowPaisa','deductionCreditPaisa','deductionDebitPaisa','pendingPaisa'].map(k=>rupees(r[k]))]),['जम्मा / अन्तिम बाँकी','',rupees(d.payrollExpensePaisa),rupees(d.payrollBankOutflowPaisa),rupees(total(timeline,'deductionCreditPaisa')),rupees(total(timeline,'deductionDebitPaisa')),rupees(d.outstandingPaisa)]]);
 const budget=report('Budget','बजेट खाता — तलबसहित',['खाता','शीर्षक','स्वीकृत बजेट रु.','पहिलेको खर्च रु.','तलब खर्च रु.','कुल खर्च रु.','बाँकी रु.'],d.budget.map(b=>[b.accountId,d.ledger.find(a=>a.accountId===b.accountId).name,...['approvedPaisa','baseExpensePaisa','payrollExpensePaisa','expensePaisa','remainingPaisa'].map(k=>rupees(b[k]))]));
 const bank=report('Bank','तलब बैंक निकास र अनुमानित मौज्दात',['मिति','तलब महिना','भौचर','खाता','बैंक निकास रु.','कारोबारपछि मौज्दात रु.'],d.bankRows.map(r=>[r.date,r.payrollMonth,r.voucherId,r.accountId,rupees(r.withdrawalPaisa),rupees(r.balancePaisa)]));
 const trial=report('Trial','अनुमानित सन्तुलन परीक्षण',['खाता','शीर्षक','डेबिट मौज्दात रु.','क्रेडिट मौज्दात रु.'],[...d.ledger.map(r=>[r.accountId,r.name,rupees(r.closingDebitPaisa),rupees(r.closingCreditPaisa)]),['','जम्मा',rupees(d.trialBalance.debitPaisa),rupees(d.trialBalance.creditPaisa)]]);
 const accountMonthly=report('Accounts','मासिक खातागत तलब कारोबार',['महिना','खाता','शीर्षक','डेबिट रु.','क्रेडिट रु.'],d.monthlyAccounts.map(r=>[r.month,r.accountId,r.name,rupees(r.debitPaisa),rupees(r.creditPaisa)]));
 return {schoolId:d.schoolId,fiscalYear:fy,asOf:d.asOf,baseRevision:d.baseRevision,timeline,reports:{monthly,budget,bank,trial,accountMonthly},dashboard:{payrollExpensePaisa:d.payrollExpensePaisa,baseExpensePaisa,totalExpensePaisa:d.summary.expensePaisa,payrollBankOutflowPaisa:d.payrollBankOutflowPaisa,projectedCashBankPaisa:d.summary.cashBankPaisa,outstandingPaisa:d.outstandingPaisa,loadedMonths:d.payrollMonths.length,elapsedMonths:timeline.length,missingMonths:timeline.filter(r=>!r.loaded).map(r=>r.month),trialBalanced:d.trialBalance.balanced},previewOnly:true,syntheticOnly:true,officialReport:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
