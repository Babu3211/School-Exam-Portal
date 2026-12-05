import {excelWorkbook} from '../excel-workbook.mjs';
// Report descriptors consumed by the existing XLSX export adapter.
// Source is a bounded preview, not an official journal or payment instruction.
import {projectDirectPayrollCommonLedger} from './finance-browser-payroll-voucher-candidate.mjs';
const rupees=p=>p/100;
// Movement month is the reviewed bank/remittance date, not the staff salary period.
 // Show only months represented by selected evidence; no zero-filled missing months.
function monthlyPayrollRows(batch){
 const safe=n=>{if(!Number.isSafeInteger(n)||n<0)throw Error('Monthly payroll reconciliation mismatch');return n;};
 const add=(a,b)=>safe(a+b),months=new Map();
 for(const v of batch.vouchers){
  const month=v.date.slice(0,7),r=months.get(month)??{expense:0,salaryBank:0,fundBank:0,newPayable:0,settled:0};
  if(v.kind!=='salary'&&v.kind!=='settlement')throw Error('Unknown payroll voucher kind');
  for(const l of v.lines){
   if(v.kind==='salary'&&l.role.startsWith('expense:'))r.expense=add(r.expense,l.debitPaisa);
   else if(v.kind==='salary'&&l.role==='bank:netSalary')r.salaryBank=add(r.salaryBank,l.creditPaisa);
   else if(v.kind==='salary'&&l.role.startsWith('payable:'))r.newPayable=add(r.newPayable,l.creditPaisa);
   else if(v.kind==='settlement'&&l.role.startsWith('bank:remit:'))r.fundBank=add(r.fundBank,l.creditPaisa);
   else if(v.kind==='settlement'&&l.role.startsWith('payable:'))r.settled=add(r.settled,l.debitPaisa);
   else throw Error('Unknown payroll movement');
  }
  months.set(month,r);
 }
 let closing=0,totalExpense=0,totalBank=0;
 const rows=[...months].sort(([a],[b])=>a.localeCompare(b)).map(([month,r])=>{
  const opening=closing,bank=add(r.salaryBank,r.fundBank);
  if(r.expense!==add(r.salaryBank,r.newPayable)||r.fundBank!==r.settled)throw Error('Monthly payroll balance mismatch');
  closing=safe(add(opening,r.newPayable)-r.settled);
  totalExpense=add(totalExpense,r.expense);totalBank=add(totalBank,bank);
  return [month,...[opening,r.expense,r.salaryBank,r.newPayable,r.settled,r.fundBank,bank,closing].map(rupees)];
 });
 if(totalExpense!==batch.totalExpensePaisa||totalBank!==batch.totalBankCreditPaisa||closing!==batch.remainingPayablesPaisa)throw Error('Monthly payroll totals mismatch');
 return rows;
}
export function directCommonLedgerReports(input){
 const d=projectDirectPayrollCommonLedger(input),b=d.batch;
 const metadata=['परीक्षण मस्यौदा — आधिकारिक होइन; Posting निषेध।','विद्यालय '+d.schoolId+' | आर्थिक वर्ष '+d.fiscalYear+' | मिति '+d.asOf+' | आधार संस्करण '+d.ordinaryRevision,'सामान्य लेखाको समग्र सारांश र छनोट गरिएको तलब मात्र। पूर्ण गोश्वारा भौचर वा वास्तविक बैंक विवरण प्रमाणित भएको छैन।'];
 const report=(sheetName,title,headers,rows)=>({title,headers,rows,metadata:[...metadata],sheetName,filename:'common-'+sheetName.toLowerCase()+'-'+d.fiscalYear.replace('/','-')+'.xlsx'});
 const summary=report('Summary','संयुक्त आय व्यय सारांश',['विवरण','रकम रु.'],[['आम्दानी',rupees(d.summary.incomePaisa)],['कुल खर्च',rupees(d.summary.expensePaisa)],['तलब खर्च',rupees(b.totalExpensePaisa)],['नगद तथा बैंक बाँकी',rupees(d.summary.cashBankPaisa)],['तलब कोष दायित्व',rupees(d.summary.payrollOutstandingPaisa)],['पेश्की बाँकी',rupees(d.summary.advancePaisa)],['धरौटी बाँकी',rupees(d.summary.depositPaisa)]]);
 const trial=report('Trial','संयुक्त सन्तुलन परीक्षण',['खाता','शीर्षक','डेबिट रु.','क्रेडिट रु.'],[...d.ledger.map(r=>[r.accountId,r.name,rupees(r.closingDebitPaisa),rupees(r.closingCreditPaisa)]),['','जम्मा',rupees(d.trialBalance.debitPaisa),rupees(d.trialBalance.creditPaisa)]]);
 const budget=report('Budget','संयुक्त बजेट खाता',['खाता','स्वीकृत बजेट रु.','सामान्य खर्च रु.','तलब खर्च रु.','बाँकी रु.'],d.budget.map(r=>[r.accountId,...['approvedPaisa','ordinaryExpensePaisa','payrollExpensePaisa','remainingPaisa'].map(k=>rupees(r[k]))]));
 const funding=report('Funding','आर्थिक संकेत तथा स्रोतगत तलब खर्च',['खाता','आर्थिक संकेत','स्रोत','सुरुको उपलब्ध बजेट रु.','तलब खर्च रु.','बाँकी रु.'],b.budgets.map(r=>[r.accountId,r.economicCode,r.fundingSourceId,...['availablePaisa','usedPaisa','remainingPaisa'].map(k=>rupees(r[k]))]));
 const bank=report('Bank','तलब बैंक निकास',['मिति','भौचर','खाता','निकास रु.','बाँकी रु.'],d.bankMovements.map(r=>[r.date,r.voucherKey,r.accountId,rupees(r.withdrawalPaisa),rupees(r.balancePaisa)]));
 const vouchers=report('Vouchers','तलब तथा कोषका प्रस्तावित गोश्वारा भौचर',['भौचर','मिति','तलब अभिलेख','प्रकार','शीर्षक','खाता','आर्थिक संकेत','स्रोत','डेबिट रु.','क्रेडिट रु.'],b.vouchers.flatMap(v=>v.lines.map(l=>[v.voucherKey,v.date,v.monthId,v.kind,l.role,l.accountId,l.economicCode??'',l.fundingSourceId??'',rupees(l.debitPaisa),rupees(l.creditPaisa)])));
 const outstanding=report('Payables','छनोट गरिएको तलबको बाँकी कोष दायित्व',['तलब अभिलेख','कोष','खाता','बाँकी रु.'],b.outstanding.map(r=>[r.monthId,r.fundId,r.accountId,rupees(r.amountPaisa)]));
 const ledger=report('Ledger','संयुक्त खातागत सारांश',['खाता','शीर्षक','सुरु डेबिट रु.','सुरु क्रेडिट रु.','सामान्य डेबिट रु.','सामान्य क्रेडिट रु.','तलब डेबिट रु.','तलब क्रेडिट रु.','अन्तिम डेबिट रु.','अन्तिम क्रेडिट रु.'],d.ledger.map(r=>[r.accountId,r.name,...['openingDebitPaisa','openingCreditPaisa','ordinaryDebitPaisa','ordinaryCreditPaisa','payrollDebitPaisa','payrollCreditPaisa','closingDebitPaisa','closingCreditPaisa'].map(k=>rupees(r[k]))]));
 const monthly=report('MonthlyPayroll','महिनागत तलब तथा कोष मिलान',['कारोबार महिना','सुरु दायित्व रु.','तलब खर्च रु.','खुद तलब निकास रु.','थप कोष दायित्व रु.','फर्छ्यौट रु.','कोष निकास रु.','कुल बैंक निकास रु.','बाँकी दायित्व रु.'],monthlyPayrollRows(b));
 monthly.metadata.push('छनोट गरिएका भौचरको बैंक/कोष प्रमाण मितिअनुसार मात्र। तलबको अवधि वा पूर्ण विद्यालयको मासिक आय व्यय होइन। नछानिएका महिनाको शून्य कारोबार प्रमाणित छैन।');
 return {schoolId:d.schoolId,fiscalYear:d.fiscalYear,asOf:d.asOf,ordinaryRevision:d.ordinaryRevision,reports:{summary,trial,budget,funding,bank,vouchers,outstanding,ledger,monthly},previewOnly:true,officialReport:false,sourceCompletenessVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}

// Generate a real OOXML workbook from freshly validated source, never a cached
// or caller-edited report. The preview watermark is in the first worksheet row.
export function directCommonLedgerWorkbook(input,kind){
 const bundle=directCommonLedgerReports(input);
 if(typeof kind!=='string'||!Object.hasOwn(bundle.reports,kind))throw Error('प्रतिवेदन प्रकार मिलेन।');
 const r=bundle.reports[kind],width=r.headers.length;
 const meta=r.metadata.map(t=>[t,...Array(width-1).fill('')]);
 const blob=excelWorkbook(meta[0],[...meta.slice(1),r.headers,...r.rows],{sheetName:r.sheetName});
 return {blob,filename:'preview-'+r.filename,schoolId:bundle.schoolId,fiscalYear:bundle.fiscalYear,previewOnly:true,officialReport:false,postingAuthorized:false,paymentAuthorized:false};
}
