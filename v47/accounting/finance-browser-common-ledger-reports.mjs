import {excelWorkbook} from '../excel-workbook.mjs';
// Report descriptors consumed by the existing XLSX export adapter.
// Source is a bounded preview, not an official journal or payment instruction.
import {projectDirectPayrollCommonLedger} from './finance-browser-payroll-voucher-candidate.mjs';
const rupees=p=>p/100;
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
 return {schoolId:d.schoolId,fiscalYear:d.fiscalYear,asOf:d.asOf,ordinaryRevision:d.ordinaryRevision,reports:{summary,trial,budget,funding,bank,vouchers,outstanding,ledger},previewOnly:true,officialReport:false,sourceCompletenessVerified:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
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
