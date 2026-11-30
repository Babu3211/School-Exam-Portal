// IRD ITS-I012 SOP p.4: transaction details are distinct from tax deposit
// voucher details (p.6). This is a review worksheet, NOT the official .xls.
// No inferred gross/net payment, guessed TDS code, or actual submission.
import {identifiedFundSheet} from './nepal-payroll-fund-identifiers.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
export const IRD_TDS_SOP='https://ird.gov.np/public/pdf/1850759128.pdf';
const deny=()=>{throw Error('IRD कारोबार विवरण वा प्रमाण मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const text=(x,max=200)=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=max&&!/^[=+@-]/.test(x)&&!/[\u0000-\u001f]/.test(x);
const amt=x=>Number.isSafeInteger(x)&&x>=0;
const add=(a,b)=>{const n=a+b;if(!amt(n))deny();return n;};
const exact=(r,keys)=>r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).sort().join(',')===keys.slice().sort().join(',');
export function prepareIrdTransactionDraft({doc,directory,details}){
 if(!doc||!['accountant','approver'].includes(doc.role)||!doc.complete||doc.fiscalYear!=='2083/84'||!Number.isSafeInteger(doc.revision)||doc.revision<0)deny();
 const report=identifiedFundSheet(doc,'tax',directory);
 if(!report.identifiersComplete||report.participantCount<1)deny();
 const scope={schoolId:doc.schoolId,fiscalYear:doc.fiscalYear,month:doc.month,payrollRevision:doc.revision};
 if(!exact(details,[...Object.keys(scope),'rows','syntheticOnly'])||Object.keys(scope).some(k=>details[k]!==scope[k])||details.syntheticOnly!==true||!Array.isArray(details.rows)||details.rows.length!==report.participantCount)deny();
 const participants=new Set(doc.funds.rows.filter(r=>r.fundId==='tax').map(r=>r.staffId));
 const people=doc.rows.filter(r=>participants.has(r.staffId)),byStaff=new Map();
 for(const r of details.rows){
  if(!exact(r,['staffId','paymentDate','paymentPaisa','tdsType','paymentReference'])||!id(r.staffId)||!participants.has(r.staffId)||byStaff.has(r.staffId)||!amt(r.paymentPaisa)||!r.paymentPaisa||!text(r.tdsType,80)||!text(r.paymentReference))deny();
  // Only BS syntax and month ordering, not a real BS calendar certification.
  if(typeof r.paymentDate!=='string'||!/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(r.paymentDate)||monthIndex(r.paymentDate.slice(0,7))<monthIndex(doc.month))deny();
  byStaff.set(r.staffId,r);
 }
 let paymentPaisa=0,tdsPaisa=0;
 const rows=people.map((p,i)=>{
  const entry=byStaff.get(p.staffId),fund=doc.funds.rows.find(r=>r.staffId===p.staffId&&r.fundId==='tax');
  if(!entry||!fund||!amt(fund.employeePaisa)||!fund.employeePaisa||fund.employerPaisa!==0||entry.paymentPaisa<fund.employeePaisa||entry.paymentPaisa>p.grossPaisa)deny();
  paymentPaisa=add(paymentPaisa,entry.paymentPaisa);tdsPaisa=add(tdsPaisa,fund.employeePaisa);
  return [report.rows[i][0],p.staffName,'BS',entry.paymentDate.replaceAll('-','.'),entry.paymentPaisa/100,fund.employeePaisa/100,entry.tdsType,entry.paymentReference];
 });
 if(tdsPaisa!==report.totalPaisa||tdsPaisa!==report.employeePaisa)deny();
 return {...scope,format:'smss-ird-transaction-draft-v1',title:'IRD e-TDS कारोबार रुजु मस्यौदा',headers:['PAN','Name','Date Type','Payment Date','Payment Amount (NPR)','TDS Amount (NPR)','TDS Type (review)','Payment Evidence Reference'],rows,sheetName:'IRD review draft',filename:'ird-review-draft-'+doc.month+'.xlsx',paymentPaisa,tdsPaisa,metadata:['परीक्षण मस्यौदा मात्र — IRD Import फाइल होइन।','IRD SOP: '+IRD_TDS_SOP,'भुक्तानी रकम र प्रकार छुट्टै प्रमाणबाट रुजु गर्नुपर्ने; कर दाखिला भौचर अलग छ।','मिति ढाँचा मात्र जाँचिएको छ; वास्तविक पात्रो, TDS प्रकार र सरकारी नमुना पुष्टि बाँकी।'],syntheticOnly:true,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
