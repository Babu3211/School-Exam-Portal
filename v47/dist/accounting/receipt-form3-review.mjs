// Manual 2076 Form 3, printed p.50: seven fields, linked to Form 4 review.
// Only synthetic already-used serials; no official receipt or financial posting.
import {reviewReceiptControl} from './receipt-control-review.mjs';
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=()=>{throw Error('रसिद नं., प्राप्ति विवरण वा रकम मिलेन।');};
const txt=v=>typeof v==='string'&&v===v.trim()&&v.length>0&&v.length<=160&&!/[\u0000-\u001f]/.test(v);
const optional=v=>v===''||txt(v);
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===k.split(',').sort().join(',');
const pos=n=>Number.isSafeInteger(n)&&n>0;
const sum=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))fail();return n;};
const media={cash:'नगद',cheque:'चेक',bank:'बैंक भौचर'};
const flags={previewOnly:true,officialReceiptIssued:false,postingAuthorized:false,exactLayoutVerified:false,collectionVerified:false};
export const FORM3_HEADERS=Object.freeze(['क्र.सं.','प्राप्ति संकेत नं.','प्राप्ति शीर्षक विवरण','वापत / प्रयोजन','रकम रु.','प्राप्तिको माध्यम','चेक वा अन्य वित्तीय उपकरण नं.']);
export function receiptForm3Review({control,receipts}){
 const r=reviewReceiptControl(control);
 if(!Array.isArray(receipts)||receipts.length>1000)fail();
 const used=new Map(r.history.filter(e=>e.kind==='used').map(e=>[e.from,e])),seen=new Set();
 let totalPaisa=0;
 const forms=receipts.map(a=>{
  if(!exact(a,'serial,payer,receiverRole,amountWords,pan,lines')||!pos(a.serial)||seen.has(a.serial)||![a.payer,a.receiverRole].every(txt)||!optional(a.amountWords)||!(a.pan===''||typeof a.pan==='string'&&/^\d{9}$/.test(a.pan))||!Array.isArray(a.lines)||!a.lines.length||a.lines.length>50)fail();
  const event=used.get(a.serial);if(!event)fail();seen.add(a.serial);
  let receiptTotal=0;const lineKeys=new Set();
  const rows=a.lines.map((l,i)=>{
   if(!exact(l,'code,heading,purpose,amountPaisa,medium,instrument')||typeof l.code!=='string'||!/^\d{5}$/.test(l.code)||![l.heading,l.purpose].every(txt)||!pos(l.amountPaisa)||!Object.hasOwn(media,l.medium)||(l.medium==='cash'?l.instrument!=='':!txt(l.instrument)))fail();
   const key=JSON.stringify([l.code,l.purpose,l.medium,l.instrument]);if(lineKeys.has(key))fail();lineKeys.add(key);
   receiptTotal=sum(receiptTotal,l.amountPaisa);
   return [i+1,l.code,l.heading,l.purpose,l.amountPaisa/100,media[l.medium],l.instrument];
  });
  totalPaisa=sum(totalPaisa,receiptTotal);
  return {...a,date:event.date,bookId:event.bookId,receiver:event.person,controlReference:event.reference,totalPaisa:receiptTotal,rows:[...rows,['','','','जम्मा',receiptTotal/100,'','']]};
 });
 return {...flags,schoolId:r.schoolId,fiscalYear:r.fiscalYear,forms,totalPaisa,unlinkedUsedSerials:[...used.keys()].filter(n=>!seen.has(n))};
}
export function receiptForm3Workbook(input,serial){
 const r=receiptForm3Review(input),a=r.forms.find(x=>x.serial===serial);if(!a)fail();
 const pad=x=>[...x,...Array(7-x.length).fill('')],rows=[];
 // Three clearly watermarked draft copies, no claim of actual issue or official numbering.
 for(const label of ['पहिलो प्रति — बुझाउने (रातो)','दोस्रो प्रति — सम्बन्धित फाँट (पहेंलो)','तेस्रो प्रति — ठेली (सेतो)']){
  rows.push(pad([label+' | नमुना — आधिकारिक रसिद होइन']),pad(['नमुना विद्यालय',r.schoolId,'आ.व.',r.fiscalYear]),pad(['ठेली',a.bookId,'रसिद नं.',a.serial,'मिति',a.date]),pad(['काल्पनिक बुझाउने',a.payer,'जम्मा रु.',a.totalPaisa/100]),pad(['अक्षरेपी (प्रमाणित गर्न बाँकी)',a.amountWords]),FORM3_HEADERS,...a.rows,pad(['बुझाउने सही','','स्थायी लेखा नं.',a.pan]),pad(['बुझिलिने नाम',a.receiver,'दर्जा',a.receiverRole,'सही','']),pad(['प्रिन्ट मिति','','प्रिन्ट गर्ने नाम','']),pad(['नियन्त्रण सन्दर्भ',a.controlReference]),pad(['']));
 }
 return {...flags,blob:excelWorkbook(pad(['फाराम ३ — नगदी/प्राप्ति रसिद परीक्षण मस्यौदा']),rows,{sheetName:'Form3Review'}),filename:'preview-form3-'+serial+'.xlsx'};
}
