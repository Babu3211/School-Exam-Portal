// Historical seven-column layout documented in IRD TDS entry SOP p.5 (2077).
// https://giwmscdnone.gov.np/media/pdf_upload/tds6_yeq4vj3.pdf
// This is a format rehearsal ONLY, not the current authenticated portal
// Download Sample workbook. Do not upload this file or certify current codes.
import {legacyExcelReviewWorkbook} from './nepal-legacy-excel-review.mjs';
const deny=()=>{throw Error('IRD सात स्तम्भको परीक्षण विवरण मिलेन।');};
const money=x=>Number.isSafeInteger(x)&&x>=0;
const paisa=x=>{if(typeof x!=='number'||!Number.isFinite(x))deny();const n=Math.round(x*100);if(!money(n)||Math.abs(x-n/100)>1e-9)deny();return n;};
const add=(a,b)=>{const n=a+b;if(!money(n))deny();return n;};
const pan=x=>typeof x==='string'&&/^\d{9}$/.test(x);
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200&&!/[\u0000-\u001f]/.test(x)&&!(/^[=+@-]/.test(x));
const expected=['PAN','Name','Date Type','Payment Date','Payment Amount (NPR)','TDS Amount (NPR)','TDS Type (review)','Payment Evidence Reference'];
export function irdHistoricalLayoutReview({review,withholderPan,codeEvidenceReference}){
 if(review?.format!=='smss-ird-transaction-draft-v1'||review.syntheticOnly!==true||review.officialImportVerified!==false||review.uploadReady!==false||review.postingAuthorized!==false||review.paymentAuthorized!==false||review.executionAllowed!==false||!/^\d{9}$/.test(review.schoolId)||review.fiscalYear!=='2083/84'||!/^2083-(0[4-9]|1[0-2])$|^2084-0[1-3]$/.test(review.month)||!Number.isSafeInteger(review.payrollRevision)||review.payrollRevision<0||!Array.isArray(review.headers)||JSON.stringify(review.headers)!==JSON.stringify(expected)||!Array.isArray(review.rows)||!review.rows.length||review.rows.length>200||!pan(withholderPan)||!text(codeEvidenceReference)||![review.paymentPaisa,review.tdsPaisa].every(money))deny();
 let payment=0,tds=0;
 const rows=review.rows.map(r=>{
  if(!Array.isArray(r)||r.length!==8)deny();
  const [p,name,dateType,date,amount,tax,code,reference]=r;
  if(!pan(p)||p===withholderPan||!text(name)||dateType!=='BS'||typeof date!=='string'||!/^20\d{2}\.(0[1-9]|1[0-2])\.(0[1-9]|[12]\d|3[0-2])$/.test(date)||date.slice(0,7).replace('.','-')<review.month||typeof code!=='string'||!/^[1-9]\d{0,5}$/.test(code)||!text(reference))deny();
  const a=paisa(amount),t=paisa(tax);if(!t||t>a)deny();
  payment=add(payment,a);tds=add(tds,t);
  // Preserve PAN as text, use numeric amounts and reviewer-supplied numeric
  // type. Original review with evidence remains the companion document.
  return [p,name,date,dateType,a/100,t/100,Number(code)];
 });
 if(payment!==review.paymentPaisa||tds!==review.tdsPaisa)deny();
 return {format:'smss-ird-historical-layout-review-v1',headers:['Pan','Name','T Date','Date Type','Payment Amount','TDS Amount','TDS Type'],rows,sheetName:'Sheet1',filename:'ird-historical-layout-REVIEW-ONLY-'+review.month+'.xls',month:review.month,paymentPaisa:payment,tdsPaisa:tds,codeEvidenceReference,historicalColumnOrderVerified:true,currentTemplateVerified:false,cellTypesVerified:false,calendarVerified:false,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
export function irdHistoricalLayoutWorkbook(input){
 const review=irdHistoricalLayoutReview(input);
 return {review,blob:legacyExcelReviewWorkbook(review.headers,review.rows,{sheetName:review.sheetName})};
}

// Owner-supplied TDS Transaction Upload Sample File .xls, BIFF8 schema only.
// Never retain or publish source workbook, sample PAN, names or amounts.
export const IRD_OWNER_SAMPLE=Object.freeze({sha256:'05bce2ae635162ff4b1b2bdafd767aca0bd23e7f7160a999c9d1135289221963',sheetNames:Object.freeze(['Sheet1','Sheet2','Sheet3']),headers:Object.freeze(['Pan','Name','T Date','Date Type','Payment Amount','TDS Amount','TDS Type']),cellTypes:Object.freeze(['number','text','text','text','number','number','number']),observedDateType:'BS',observedTdsType:33});
export function irdOwnerSampleLayoutReview(input){
 const h=irdHistoricalLayoutReview(input);
 // Numeric PAN matches supplied sample. Never silently discard leading zeros.
 if(h.rows.some(r=>!(/^[1-9]\d{8}$/.test(r[0]))))deny();
 return {...h,format:'smss-ird-owner-sample-layout-review-v1',rows:h.rows.map(r=>[Number(r[0]),...r.slice(1)]),filename:'ird-sample-format-REVIEW-ONLY-'+h.month+'.xls',sampleSha256:IRD_OWNER_SAMPLE.sha256,ownerSampleStructureVerified:true,ownerSampleCellTypesMatched:true,emptySheetNames:['Sheet2','Sheet3'],currentTemplateVerified:false,cellTypesVerified:false,portalAcceptanceVerified:false};
}
export function irdOwnerSampleLayoutWorkbook(input){
 const review=irdOwnerSampleLayoutReview(input);
 return {review,blob:legacyExcelReviewWorkbook(review.headers,review.rows,{sheetName:'Sheet1',emptySheetNames:review.emptySheetNames})};
}
