// Form 21 text-based review, School Accounting Manual 2076, printed p.76 / PDF p.81.
// Current-year supported receipt/refund movements only. No carryforward, forfeiture,
// authorization, real bank verification or certified annual close.
import {previewDeposits} from './deposit-preview.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=()=>{throw Error('धरौटी मौज्दात, अवधि वा बैंक प्रमाण मिलेन।');};
const exact=(v,k)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===k;
const amt=x=>Number.isSafeInteger(x)&&x>=0;
const plus=(a,b)=>{const v=a+b;if(!amt(v))fail();return v;};
const text=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
export function depositFinancialReview(input){
 if(!exact(input,'accounts,asOf,events,fiscalYear,parties,period,schoolId,statement,unsupportedOpeningAndForfeitureExcluded')||input.unsupportedOpeningAndForfeitureExcluded!==true||!Array.isArray(input.events)||input.events.length>1000)fail();
 const {schoolId,fiscalYear,asOf,accounts,parties,events,period,statement}=input;
 const p=previewDeposits({schoolId,fiscalYear,asOf,accounts,parties,events});
 const month=asOf.slice(0,7),start=period==='year'?fiscalYear.slice(0,4)+'-04':period===month?month:null;
 if(!start||!exact(statement,'asOf,bankDepositPaisa,differenceReason,fiscalYear,reference,schoolId')||statement.schoolId!==schoolId||statement.fiscalYear!==fiscalYear||statement.asOf!==asOf||!amt(statement.bankDepositPaisa)||!text(statement.reference))fail();
 const map=new Map(accounts.map(a=>[a.id,a.type])),movement=new Map(events.map(e=>[e.id,e]));
 let opening=0,received=0,refunded=0,cash=0,bank=0;
 for(const v of p.vouchers){
  const e=movement.get(v.draftId),inPeriod=e.date.slice(0,7)>=start,receive=e.kind==='receive',amount=e.amountPaisa;
  if(!inPeriod){opening+=receive?amount:-amount;if(!amt(opening))fail();}
  else if(receive)received=plus(received,amount);else refunded=plus(refunded,amount);
  const t=map.get(e.cashAccountId),delta=receive?amount:-amount;
  if(t==='cash'){cash+=delta;if(!amt(cash))fail();}
  else if(t==='bank'){bank+=delta;if(!amt(bank))fail();}else fail();
 }
 const income=plus(opening,received),remaining=income-refunded;
 if(!amt(remaining)||remaining!==p.totals.balancePaisa||plus(cash,bank)!==remaining)fail();
 const difference=remaining-statement.bankDepositPaisa;
 if(!Number.isSafeInteger(difference)||typeof statement.differenceReason!=='string'||statement.differenceReason.length>200||(/[\u0000-\u001f]/.test(statement.differenceReason))||(difference!==0&&!text(statement.differenceReason)))fail();
 return {schoolId,fiscalYear,asOf,period,start,openingPaisa:opening,receivedPaisa:received,totalIncomePaisa:income,refundedPaisa:refunded,forfeitedPaisa:0,totalExpensePaisa:refunded,remainingPaisa:remaining,cashPaisa:cash,bankPaisa:bank,statementBankPaisa:statement.bankDepositPaisa,differencePaisa:difference,bankOnlyDifferencePaisa:bank-statement.bankDepositPaisa,differenceReason:statement.differenceReason,statementReference:statement.reference,previewOnly:true,openingAndForfeitureUnsupported:true,sourceCompletenessVerified:false,statementVerified:false,exactLayoutVerified:false,officialReport:false,postingAuthorized:false};
}
export function depositFinancialWorkbook(input){
 const r=depositFinancialReview(input),rupees=x=>x/100;
 const rows=[
 ['विद्यालय / आर्थिक वर्ष',r.schoolId+' / '+r.fiscalYear],['अवधि / रुजु मिति',r.start+' — '+r.asOf],
 ['१. आम्दानी','रु.'],['क. गत अवधिको धरौटी',rupees(r.openingPaisa)],['ख. यस अवधिको प्राप्ति',rupees(r.receivedPaisa)],['जम्मा',rupees(r.totalIncomePaisa)],
 ['२. खर्च','रु.'],['क. फिर्ता',rupees(r.refundedPaisa)],['ख. सदरस्याहा — यस नमुनामा समावेश छैन',0],['जम्मा',rupees(r.totalExpensePaisa)],
 ['३. श्रेस्ता अनुसार बाँकी','रु.'],['क. नगद',rupees(r.cashPaisa)],['ख. बैंक',rupees(r.bankPaisa)],['जम्मा',rupees(r.remainingPaisa)],
 ['४. बैंक अनुसार धरौटी मौज्दात',rupees(r.statementBankPaisa)],['५. फरक (३–४)',rupees(r.differencePaisa)],['६. फरकको कारण',r.differenceReason],
 ['बैंक मात्रको फरक — अतिरिक्त रुजु',rupees(r.bankOnlyDifferencePaisa)],['बैंक प्रमाण सन्दर्भ',r.statementReference],
 ['सीमा','अघिल्लो आर्थिक वर्षको मौज्दात र सदरस्याहा समर्थित छैनन्। स्रोतको पूर्णता र बैंक प्रमाण स्वतन्त्र जाँच भएका छैनन्।'],
 ['तयार गर्ने / सही / मिति',''],['प्रमाणित गर्ने / सही / मिति','']
 ];
 return {blob:excelWorkbook(['फा. २१ — परीक्षण मस्यौदा; आधिकारिक प्रमाणित फाराम होइन',''],rows,{sheetName:'Form21Review'}),filename:'preview-form21-deposit-financial.xlsx',previewOnly:true,officialReport:false,postingAuthorized:false};
}
