// Bounded offline receipt-control review (manual 2076, sections 6.1.1.1–2).
// A proposed register, not issued receipts, collection authority or a financial journal.
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=()=>{throw Error('रसिद क्रम, जिम्मेवारी वा मौज्दात मिलेन।');};
const exact=(v,keys)=>v&&typeof v==='object'&&!Array.isArray(v)&&Object.keys(v).sort().join(',')===keys;
const text=v=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=160&&!/[\u0000-\u001f]/.test(v);
const serial=v=>Number.isSafeInteger(v)&&v>=1&&v<=999999999;
const date=v=>typeof v==='string'&&/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(v);
const range=(from,to)=>serial(from)&&serial(to)&&from<=to;
export function reviewReceiptControl(input){
 if(!exact(input,'events,fiscalYear,schoolId')||!/^\d{9}$/.test(input.schoolId)||input.fiscalYear!=='2083/84'||!Array.isArray(input.events)||input.events.length>1000)fail();
 const books=new Map(),seen=new Set(),history=[];let previousDate='',previousEnd=0;
 for(const e of input.events){
  if(!exact(e,'bookId,date,from,kind,person,reference,to')||!text(e.bookId)||!date(e.date)||e.date<previousDate||!range(e.from,e.to)||!text(e.person)||!text(e.reference))fail();
  previousDate=e.date;
  let b=books.get(e.bookId);const count=e.to-e.from+1;
  if(e.kind==='receive'){
   // Within this proposed annual register, printed ranges must not overlap or go backwards.
   if(b||e.from<=previousEnd||count>10000)fail();
   b={bookId:e.bookId,from:e.from,to:e.to,next:e.from,holder:null,received:count,handedOut:0,used:0,spoiled:0,cancelled:0};
   books.set(e.bookId,b);previousEnd=e.to;
  }else if(e.kind==='handover'){
   if(!b||b.holder!==null||e.from!==b.next||e.to!==b.to||b.cancelled!==0)fail();
   b.holder=e.person;b.handedOut=count;
  }else if(e.kind==='used'||e.kind==='spoiled'){
   // Record individual consumed serials, including spoiled slips; never delete/reuse.
   if(!b||b.holder!==e.person||e.from!==b.next||e.from!==e.to||e.to>b.to||seen.has(e.from))fail();
   seen.add(e.from);b[e.kind]++;b.next++;
  }else if(e.kind==='yearEndCancel'){
   if(!b||e.date.slice(0,7)!=='2084-03'||b.cancelled!==0||e.from!==b.next||e.to!==b.to)fail();
   // Year-end cancellation is a supplied proposed event; actual end date/evidence needs review.
   b.cancelled=count;b.next=b.to+1;
  }else fail();
  history.push({kind:e.kind,bookId:e.bookId,date:e.date,from:e.from,to:e.to,count,person:e.person,reference:e.reference,remaining:b.to-b.next+1});
 }
 const register=[...books.values()].map(b=>{
  const remaining=b.to-b.next+1;
  if(b.received!==b.used+b.spoiled+b.cancelled+remaining||remaining<0)fail();
  return {...b,remaining,unallocated:b.holder===null?remaining:0};
 });
 const totals=Object.fromEntries(['received','used','spoiled','cancelled','remaining','unallocated'].map(k=>[k,register.reduce((n,b)=>n+b[k],0)]));
 return {schoolId:input.schoolId,fiscalYear:input.fiscalYear,register,history,totals,previewOnly:true,officialReceiptIssued:false,sourceCompletenessVerified:false,postingAuthorized:false,executionAllowed:false};
}
export function receiptControlReviewWorkbook(input){
 const r=reviewReceiptControl(input);
 const heads=['मिति','ठेली संकेत','कार्य','देखि','सम्म','थान','जिम्मेवार व्यक्ति','प्रमाण / कैफियत','ठेली बाँकी'];
 const labels={receive:'प्राप्त',handover:'बुझाएको',used:'प्रयोग',spoiled:'बिग्रिएको',yearEndCancel:'वर्षान्त रद्द'};
 const rows=r.history.map(e=>[e.date,e.bookId,labels[e.kind],e.from,e.to,e.count,e.person,e.reference,e.remaining]);
 const metadata=['परीक्षण मस्यौदा — आधिकारिक रसिद वा फाराम होइन।',r.schoolId+' | '+r.fiscalYear+' | प्राप्त '+r.totals.received+' / प्रयोग '+r.totals.used+' / बिग्रिएको '+r.totals.spoiled+' / रद्द '+r.totals.cancelled+' / बाँकी '+r.totals.remaining];
 const blob=excelWorkbook([metadata[0],...Array(8).fill('')],[[metadata[1],...Array(8).fill('')],heads,...rows],{sheetName:'ReceiptReview'});
 return {blob,filename:'preview-receipt-control-2083-84.xlsx',previewOnly:true,officialReceiptIssued:false,postingAuthorized:false};
}

// Form 4, printed page 51, PDF page 56: text-verified 19-column structure.
 // https://www.mahalaxmimunlalitpur.gov.np/sites/mahalaxmimunlalitpur.gov.np/files/School_Accounting_Manual_2076_.pdf#page=56
 // Separate pad distribution from receipt consumption; no inferred signatures or aggregate range.
export const FORM4_COLUMNS=Object.freeze(['क्र.सं.','मिति','विवरण','संकेत','प्राप्त — देखि','प्राप्त — सम्म','प्राप्त — थान','निकासा — देखि','निकासा — सम्म','निकासा — थान','बुझिलिने नाम','बुझिलिने सही','बुझाउने नाम','बुझाउने सही','बाँकी — देखि','बाँकी — सम्म','बाँकी — थान','प्रमाणित गर्ने नाम / सही','कैफियत']);
export function receiptForm4Review(input){
 const r=reviewReceiptControl(input),rows=[];
 let received=0,issued=0,unissuedCancelled=0;
 const handed=new Set();
 for(const e of r.history){
  if(e.kind==='used'||e.kind==='spoiled')continue;
  const row=Array(19).fill('');
  row[0]=rows.length+1;row[1]=e.date;row[3]=e.bookId;
  if(e.kind==='receive'){
   row[2]='ठेली प्राप्ति';row[4]=e.from;row[5]=e.to;row[6]=e.count;row[14]=e.from;row[15]=e.to;row[16]=e.count;received+=e.count;
   row[18]=e.reference+' | ठेलीगत मौज्दात; बुझ्ने/प्रमाणित गर्ने विवरण पुष्टि बाँकी';
  }else if(e.kind==='handover'){
   row[2]='ठेली वितरण';row[7]=e.from;row[8]=e.to;row[9]=e.count;row[10]=e.person;row[16]=0;issued+=e.count;handed.add(e.bookId);
   row[18]=e.reference+' | बुझाउने नाम र सही पुष्टि बाँकी';
  }else if(e.kind==='yearEndCancel'){
   if(!handed.has(e.bookId))unissuedCancelled+=e.count;
   row[2]='वर्षान्त कैफियत प्रस्ताव';row[16]=0;
   row[18]=e.reference+' | '+e.from+'–'+e.to+'; '+e.count+' थान; वास्तविक वर्षान्त स्वीकृति बाँकी';
  }
  rows.push(row);
 }
 if(received-issued-unissuedCancelled!==r.totals.unallocated)fail();
 const totals=Array(19).fill('');totals[2]='जम्मा / नबुझाएको';totals[6]=received;totals[9]=issued;totals[16]=r.totals.unallocated;totals[18]='नबुझाएको वर्षान्त कैफियत प्रस्ताव: '+unissuedCancelled+' थान। वितरण भइसकेका ठेलीको प्रयोग/बाँकी अलग विवरणमा।';
 return {rows,totals,received,issued,unissuedCancelled,unallocated:r.totals.unallocated,previewOnly:true,exactLayoutVerified:false,officialReceiptIssued:false,postingAuthorized:false};
}
export function receiptForm4Workbook(input){
 const r=receiptForm4Review(input),line=t=>[t,...Array(18).fill('')];
 const blob=excelWorkbook(line('फा. नं. ४ — १९ महलको नमुना रुजु; आधिकारिक प्रमाणित फाराम होइन'),[line('नमुना विद्यालय '+input.schoolId+' | '+input.fiscalYear+' | पृष्ठ संख्या र वास्तविक सही पुष्टि बाँकी'),[...FORM4_COLUMNS],...r.rows,r.totals,line('पेश गर्ने: __________  सही: __________  मिति: __________'),line('स्वीकृत गर्ने: __________  सही: __________  मिति: __________')],{sheetName:'Form4Review'});
 return {blob,filename:'preview-form4-receipt-control.xlsx',previewOnly:true,exactLayoutVerified:false,postingAuthorized:false};
}
