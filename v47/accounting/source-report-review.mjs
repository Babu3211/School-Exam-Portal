// Source allocation review, not an official Form 6/7/10/11/25–27 layout.
// Derives every amount from the current validated journal; never posts or changes it.
import {fiscalMonths} from './report-preview.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=m=>{throw Error(m)};
const txt=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=160&&!/[\u0000-\u001f]/.test(s);
const amt=n=>Number.isSafeInteger(n)&&n>=0;
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail('रकम सीमा नाघ्यो।');return n;};
const key=(a,b)=>JSON.stringify([a,b]);
const flags={previewOnly:true,officialReport:false,postingAuthorized:false,sourceVerified:false,exactLayoutVerified:false};
export function sourceReportReview({projection,allocations,from,to}){
 const p=projection;
 if(!p||p.previewOnly!==true||p.officialReport!==false||p.postingAuthorized!==false||typeof p.schoolId!=='string'||!/^\d{9}$/.test(p.schoolId)||!Array.isArray(p.ledger)||!Array.isArray(allocations)||allocations.length>10000)fail('मान्य नमुना मूल खाता आवश्यक छ।');
 const months=fiscalMonths(p.fiscalYear),mi=m=>months.findIndex(x=>x.id===m),lo=mi(from),hi=mi(to);
 if(lo<0||hi<lo||typeof p.asOf!=='string'||mi(p.asOf.slice(0,7))<0)fail('प्रतिवेदन अवधि मिलेन।');
 const entries=new Map(),accounts=new Set();
 let annualIncome=0,annualExpense=0;
 for(const a of p.ledger){
  if(!txt(a.accountId)||accounts.has(a.accountId))fail('खाता संकेत दोहोरियो।');accounts.add(a.accountId);
  if(!['income','expense'].includes(a.type))continue;
  if(!txt(a.name)||!Array.isArray(a.entries)||a.openingDebitPaisa!==0||a.openingCreditPaisa!==0)fail('आय व्यय खाता मिलेन।');
  let total=0;
  for(const e of a.entries){
   const k=key(a.accountId,e.draftId),i=mi(e.date?.slice(0,7)),value=a.type==='income'?e.creditPaisa:e.debitPaisa,opposite=a.type==='income'?e.debitPaisa:e.creditPaisa;
   if(!txt(e.draftId)||entries.has(k)||i<0||e.date>p.asOf||!amt(value)||value===0||opposite!==0)fail('मूल खाता कारोबार मिलेन।');
   total=add(total,value);
   entries.set(k,{accountId:a.accountId,name:a.name,kind:a.type,draftId:e.draftId,date:e.date,month:i,amountPaisa:value,allocatedPaisa:0,allocations:[]});
  }
  if(total!==(a.type==='income'?a.closingCreditPaisa:a.closingDebitPaisa))fail('खाता अन्तिम रकम मिलेन।');
  if(a.type==='income')annualIncome=add(annualIncome,total);else annualExpense=add(annualExpense,total);
 }
 if(p.summary?.incomePaisa!==annualIncome||p.summary?.expensePaisa!==annualExpense)fail('आय व्यय सारांश मिलेन।');
 const used=new Set();
 for(const a of allocations){
  if(!a||Object.keys(a).sort().join(',')!=='accountId,amountPaisa,draftId,economicCode,evidenceReference,fundingSource'||!txt(a.accountId)||!txt(a.draftId)||typeof a.economicCode!=='string'||!/^\d{5}$/.test(a.economicCode)||!txt(a.fundingSource)||!txt(a.evidenceReference)||!amt(a.amountPaisa)||a.amountPaisa===0)fail('स्रोत, शीर्षक, प्रमाण वा रकम मिलेन।');
  const e=entries.get(key(a.accountId,a.draftId)),k=JSON.stringify([a.accountId,a.draftId,a.economicCode,a.fundingSource]);
  if(!e||used.has(k)||a.amountPaisa>e.amountPaisa-e.allocatedPaisa)fail('स्रोत दोहोरियो, मूल कारोबार हट्यो वा रकम बढी भयो।');used.add(k);e.allocatedPaisa=add(e.allocatedPaisa,a.amountPaisa);e.allocations.push({...a});
 }
 const selected=[...entries.values()].filter(e=>e.month>=lo&&e.month<=hi),groups=new Map(),totals={income:0,expense:0,unallocatedIncome:0,unallocatedExpense:0};
 for(const e of selected){
  totals[e.kind]=add(totals[e.kind],e.amountPaisa);
  const missing=e.amountPaisa-e.allocatedPaisa;totals[e.kind==='income'?'unallocatedIncome':'unallocatedExpense']=add(totals[e.kind==='income'?'unallocatedIncome':'unallocatedExpense'],missing);
  for(const a of e.allocations){
   const k=JSON.stringify([e.kind,e.accountId,a.economicCode,a.fundingSource]);
   const g=groups.get(k)??{kind:e.kind,accountId:e.accountId,name:e.name,economicCode:a.economicCode,fundingSource:a.fundingSource,amounts:Array(hi-lo+1).fill(0)};
   g.amounts[e.month-lo]=add(g.amounts[e.month-lo],a.amountPaisa);groups.set(k,g);
  }
 }
 const rows=[...groups.values()].sort((a,b)=>a.kind.localeCompare(b.kind)||a.economicCode.localeCompare(b.economicCode)||a.fundingSource.localeCompare(b.fundingSource));
 for(const kind of ['income','expense']){
  const mapped=rows.filter(r=>r.kind===kind).reduce((n,r)=>r.amounts.reduce(add,n),0),missing=totals[kind==='income'?'unallocatedIncome':'unallocatedExpense'];
  if(add(mapped,missing)!==totals[kind])fail('स्रोतगत रकम मूल खातासँग मिलेन।');
 }
 return {...flags,schoolId:p.schoolId,fiscalYear:p.fiscalYear,asOf:p.asOf,from,to,months:months.slice(lo,hi+1),entries:[...entries.values()],selected,rows,totals,complete:totals.unallocatedIncome===0&&totals.unallocatedExpense===0,periodClosedVerified:false};
}
export function sourceReportWorkbook(input){
 const r=sourceReportReview(input);if(!r.complete)fail('सबै आय र व्ययको स्रोत रुजु गर्नुहोस्।');
 const headers=['प्रकार','खाता','शीर्षक संकेत','स्रोत',...r.months.map(m=>m.name+' ('+m.id+')'),'जम्मा रु.'],w=Math.max(7,headers.length),pad=a=>[...a,...Array(w-a.length).fill('')];
 const rows=r.rows.map(g=>[g.kind==='income'?'आय':'व्यय',g.name,g.economicCode,g.fundingSource,...g.amounts.map(n=>n/100),g.amounts.reduce(add,0)/100]);
 const detail=r.selected.flatMap(e=>e.allocations.map(a=>pad([e.draftId,e.date,e.name,a.economicCode,a.fundingSource,a.amountPaisa/100,a.evidenceReference])));
 return {...flags,blob:excelWorkbook(pad(['स्रोतगत आय व्यय — नमुना रुजु, आधिकारिक फाराम होइन']),[pad(['विद्यालय',r.schoolId,'आ.व.',r.fiscalYear,'मिति सम्म',r.asOf]),pad(headers),...rows.map(pad),pad(['कुल आय रु.',r.totals.income/100,'कुल व्यय रु.',r.totals.expense/100,'फरक रु.',(r.totals.income-r.totals.expense)/100]),pad(['भौचरगत स्रोत प्रमाण (अप्रमाणित)']),pad(['भौचर नं.','मिति','खाता','शीर्षक संकेत','स्रोत','रकम रु.','प्रमाण']),...detail,pad(['मूल खाता रकमसँग रुजु मात्र; स्रोत, सरकारी छपाइ र अवधि बन्द पुष्टि बाँकी।'])],{sheetName:'SourceReview'}),filename:'preview-source-report.xlsx'};
}
