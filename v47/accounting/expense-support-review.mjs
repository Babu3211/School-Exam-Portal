// Text-based draft forms 22–24, Manual 2076. No statutory rates, official approval or posting.
import {excelWorkbook} from '../excel-workbook.mjs';
const fail=()=>{throw Error('भ्रमण वा सानो नगदीको विवरण, रकम वा प्रमाण मिलेन।');};
const amt=n=>Number.isSafeInteger(n)&&n>=0;
const positive=n=>amt(n)&&n>0;
const add=(a,b)=>{const n=a+b;if(!amt(n))fail();return n;};
const text=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x);
const optional=x=>x===''||text(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
const yearOK=y=>typeof y==='string'&&/^\d{4}\/\d{2}$/.test(y)&&Number(y.slice(5))===(Number(y.slice(0,4))+1)%100;
const date=(d,y)=>{if(typeof d!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(d))return false;const [a,m]=d.split('-').map(Number),b=Number(y.slice(0,4));return a===b&&m>=4||a===b+1&&m<=3;};
const scope=(s,y)=>{if(typeof s!=='string'||!/^\d{9}$/.test(s)||!yearOK(y))fail();};
const flags={previewOnly:true,officialReport:false,exactLayoutVerified:false,postingAuthorized:false};
export function travelOrderReview({schoolId,fiscalYear,order}){
 scope(schoolId,fiscalYear);
 if(!exact(order,'advancePaisa,date,destination,end,mode,notes,number,position,purpose,staffCode,staffName,start')||!['number','staffName','staffCode','position','destination','purpose'].every(k=>text(order[k]))||!optional(order.notes)||!['school','public','hire'].includes(order.mode)||![order.date,order.start,order.end].every(d=>date(d,fiscalYear))||order.date>order.start||order.start>order.end||!amt(order.advancePaisa))fail();
 return {...flags,schoolId,fiscalYear,order:structuredClone(order),approvalVerified:false};
}
export function travelBillReview({schoolId,fiscalYear,order,bill}){
 const r=travelOrderReview({schoolId,fiscalYear,order});
 if(!exact(bill,'advanceReceivedPaisa,approvalReference,approvedLimitPaisa,budgetAvailablePaisa,expenseEvidence,legs,perDiemRateReference,reportReference,submittedDate')||!['approvalReference','expenseEvidence','perDiemRateReference','reportReference'].every(k=>text(bill[k]))||!date(bill.submittedDate,fiscalYear)||bill.submittedDate<order.end||![bill.advanceReceivedPaisa,bill.approvedLimitPaisa,bill.budgetAvailablePaisa].every(amt)||bill.advanceReceivedPaisa>order.advancePaisa||!Array.isArray(bill.legs)||bill.legs.length<1||bill.legs.length>100)fail();
 let travel=0,allowance=0,misc=0,previous=order.start;
 const rows=bill.legs.map(l=>{
  if(!exact(l,'days,fromDate,fromPlace,miscDescription,miscPaisa,mode,notes,ratePaisa,toDate,toPlace,travelPaisa')||![l.fromPlace,l.toPlace,l.mode].every(text)||![l.notes,l.miscDescription].every(optional)||l.miscPaisa>0&&!text(l.miscDescription)||![l.fromDate,l.toDate].every(d=>date(d,fiscalYear))||l.fromDate<previous||l.fromDate>l.toDate||l.toDate>order.end||!Number.isInteger(l.days)||l.days<0||l.days>366||![l.travelPaisa,l.ratePaisa,l.miscPaisa].every(amt))fail();
  previous=l.toDate;const a=l.days*l.ratePaisa;if(!amt(a))fail();travel=add(travel,l.travelPaisa);allowance=add(allowance,a);misc=add(misc,l.miscPaisa);
  return [l.fromPlace,l.fromDate,l.toPlace,l.toDate,l.mode,l.travelPaisa/100,l.days,l.ratePaisa/100,a/100,l.miscDescription,l.miscPaisa/100,add(add(l.travelPaisa,a),l.miscPaisa)/100,l.notes];
 });
 const gross=add(add(travel,allowance),misc),net=gross-bill.advanceReceivedPaisa;
 // User-supplied limits are evidence for review, not authenticated budget or payment authority.
 return {...r,rows,bill:structuredClone(bill),travelPaisa:travel,allowancePaisa:allowance,miscPaisa:misc,grossPaisa:gross,payablePaisa:Math.max(0,net),refundPaisa:Math.max(0,-net),withinSuppliedLimits:gross<=bill.approvedLimitPaisa&&Math.max(0,net)<=bill.budgetAvailablePaisa,rateVerified:false,budgetVerified:false};
}
export function pettyCashReview({schoolId,fiscalYear,limitPaisa,events}){
 scope(schoolId,fiscalYear);if(!positive(limitPaisa)||!Array.isArray(events)||events.length<1||events.length>1000)fail();
 let balance=0,spent=0,replenished=0,last='',outstanding=0;const seen=new Set(),rows=[];
 for(const [i,e] of events.entries()){
  if(!exact(e,'amountPaisa,date,description,kind,purpose,reference,subject')||!date(e.date,fiscalYear)||e.date<last||!positive(e.amountPaisa)||![e.description,e.purpose,e.reference,e.subject].every(text)||seen.has(e.reference))fail();
  last=e.date;seen.add(e.reference);let receipt=0,payment=0;
  if(e.kind==='opening'&&i===0&&e.amountPaisa===limitPaisa){receipt=e.amountPaisa;balance=receipt;}
  else if(i>0&&e.kind==='expense'&&e.amountPaisa<=balance){payment=e.amountPaisa;balance-=payment;spent=add(spent,payment);outstanding=add(outstanding,payment);}
  else if(i>0&&e.kind==='replenish'&&e.amountPaisa<=outstanding){receipt=e.amountPaisa;balance=add(balance,receipt);replenished=add(replenished,receipt);outstanding-=receipt;}
  else fail();
  if(add(balance,outstanding)!==limitPaisa)fail();
  rows.push([e.date,e.subject,e.description,e.reference,receipt/100,payment/100,balance/100,e.purpose]);
 }
 return {...flags,schoolId,fiscalYear,limitPaisa,balancePaisa:balance,spentPaisa:spent,replenishedPaisa:replenished,requestPaisa:outstanding,rows};
}
const output=(title,rows,name)=>{const width=Math.max(2,...rows.map(r=>r.length)),pad=r=>[...r,...Array(width-r.length).fill('')];return {blob:excelWorkbook(pad([title+' — नमुना; आधिकारिक प्रमाणित होइन']),rows.map(pad),{sheetName:name}),filename:'preview-'+name+'.xlsx',...flags};};
const scopeRows=r=>[['विद्यालय संकेत / आ.व.',r.schoolId+' / '+r.fiscalYear]];
export function travelOrderWorkbook(input){
 const r=travelOrderReview(input),o=r.order;
 return output('फा. २२ भ्रमण आदेश',[...scopeRows(r),['आदेश नं.',o.number],['आदेश मिति',o.date],['कर्मचारी संकेत',o.staffCode],['नाम',o.staffName],['पद',o.position],['गन्तव्य',o.destination],['उद्देश्य',o.purpose],['अवधि',o.start+' — '+o.end],['साधन',({school:'विद्यालयको',public:'सार्वजनिक',hire:'भाडाको'})[o.mode]],['माग पेश्की रु.',o.advancePaisa/100],['अन्य विवरण',o.notes],['भ्रमण गर्ने / सही / मिति',''],['स्वीकृत गर्ने / सही / मिति',''],['हाजिरीमा जनाएको / सही / मिति','']],'Form22');
}
export function travelBillWorkbook(input){
 const r=travelBillReview(input),b=r.bill,o=r.order;
 return output('फा. २३ दैनिक तथा भ्रमण खर्च बिल',[...scopeRows(r),['आदेश नं. / मिति',o.number+' / '+o.date],['कर्मचारी',o.staffName+' / '+o.position+' / '+o.staffCode],['भ्रमण प्रतिवेदन',b.reportReference],['उद्देश्य',o.purpose],['बिल प्रमाण',b.expenseEvidence],['दर प्रमाण',b.perDiemRateReference],['स्वीकृति सन्दर्भ (रुजु बाँकी)',b.approvalReference],['देखि स्थान','मिति','सम्म स्थान','मिति','साधन','भ्रमण खर्च रु.','दिन','दर रु.','दैनिक भत्ता रु.','फुटकर विवरण','फुटकर रु.','कुल रु.','कैफियत'],...r.rows,['कुल रु.',r.grossPaisa/100],['प्राप्त पेश्की रु.',b.advanceReceivedPaisa/100],['पाउनुपर्ने रु.',r.payablePaisa/100],['फिर्ता गर्नुपर्ने रु.',r.refundPaisa/100],['दिइएको सीमा भित्र?',r.withinSuppliedLimits?'हो — प्रमाणित होइन':'होइन'],['जाँच / स्वीकृति / सही','']],'Form23');
}
export function pettyCashWorkbook(input){
 const r=pettyCashReview(input);
 return output('फा. २४ सानो नगदी कोष',[...scopeRows(r),['तोकिएको कोष रु.',r.limitPaisa/100],['मिति','खर्च शीर्षक','विवरण','बिल नं.','प्राप्ति रु.','भुक्तानी रु.','बाँकी रु.','प्रयोजन'],...r.rows,['जम्मा खर्च रु.',r.spentPaisa/100],['सोधभर्ना प्राप्त रु.',r.replenishedPaisa/100],['बाँकी रु.',r.balancePaisa/100],['सोधभर्ना माग रु.',r.requestPaisa/100],['जिम्मा लिने / प्रमाणित गर्ने / सही','']],'Form24');
}
