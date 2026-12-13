// EPF Fatwari layout candidate from the official public BIFF8 sample.
// Source hash: 0199282a571bda5a56d56ad209b05517e2032daac57613830f7857b5e4f4953f
// Historical EPF instructions: YYMM, YYYYMMDD, first sheet, no formulas/password.
// Synthetic review only; never submit or imply portal import certification.
import {legacyExcelReviewWorkbook} from './nepal-legacy-excel-review.mjs';
const fail=()=>{throw Error('सञ्चयकोष फाँटवारी विवरण मिलेन।');};
const money=n=>Number.isSafeInteger(n)&&n>=0;
const numericId=s=>typeof s==='string'&&/^[1-9]\d{6}$/.test(s);
const safeText=s=>typeof s==='string'&&s.trim()===s&&s.length>0&&s.length<=200&&!/[\u0000-\u001f]/.test(s);
export function epfFatwariReview({report,month,schoolName,officeCode,depositDate,confirmedPaisa}){
 if(report?.fundId!=='epf'||report.uploadReady!==false||report.officialImportVerified!==false||report.postingAuthorized!==false||report.paymentAuthorized!==false||!Array.isArray(report.rows)||!report.rows.length||report.rows.length>200||report.participantCount!==report.rows.length||report.identifierCount!==report.rows.length||report.missingIdentifierCount!==0||!safeText(schoolName)||!numericId(officeCode)||!money(confirmedPaisa)||confirmedPaisa<=0||!money(report.employeePaisa)||!money(report.employerPaisa)||report.totalPaisa!==confirmedPaisa||report.totalPaisa!==report.employeePaisa+report.employerPaisa)fail();
 if(typeof month!=='string'||!/^2083-(0[4-9]|1[0-2])$|^2084-0[1-3]$/.test(month)||report.filename!=='entry-draft-epf-'+month+'.xlsx'||typeof depositDate!=='string'||!/^20\d{2}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[0-2])$/.test(depositDate)||depositDate.slice(0,7)<month)fail();
 const seen=new Set();let emp=0,org=0;
 const rows=report.rows.map((r,i)=>{
  if(!Array.isArray(r)||r.length!==7||r[0]!==i+1||!safeText(r[1])||!safeText(r[2])||!numericId(r[3])||seen.has(r[3]))fail();
  seen.add(r[3]);const paisa=r.slice(4).map(x=>{if(typeof x!=='number'||!Number.isFinite(x))fail();const p=Math.round(x*100);if(!money(p)||Math.abs(x-p/100)>1e-9)fail();return p;});
  if(paisa[0]+paisa[1]!==paisa[2]||!paisa[2])fail();
  emp+=paisa[0];org+=paisa[1];if(!money(emp)||!money(org))fail();
  return [i+1,r[1],r[2],Number(r[3]),'',paisa[2]/100,paisa[0]/100,paisa[1]/100];
 });
 if(emp!==report.employeePaisa||org!==report.employerPaisa)fail();
 const row=(a='',b='')=>[a,b,'','','','','',''];
 const code=Number(month.slice(2).replace('-',''));
 const grid=[row('EMPLOYEES PROVIDENT FUND'),row(),row('Organization: '+schoolName),row(),row(),row('OFFICE CODE',Number(officeCode)),row('Total Amount :',confirmedPaisa/100),row('FROM MONTH',code),row('TO MONTH',code),row('DEPOSIT DATE',Number(depositDate.replaceAll('-',''))),row(),row(),row(),row(),['Sno','Designation','Name','PF Number','','Total Fund Deducted','PF Deducted from Employee','PF Contribution by Employeer'],...rows];
 return {title:'EPF Fatwari — परीक्षण मस्यौदा',sheetName:'Sheet1',filename:'epf-fatwari-review-'+month+'.xls',grid,participantCount:rows.length,totalPaisa:confirmedPaisa,templateStructureVerified:true,calendarVerified:false,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false};
}
export function epfFatwariReviewWorkbook(input){
 const review=epfFatwariReview(input);
 return {review,blob:legacyExcelReviewWorkbook(review.grid[0],review.grid.slice(1),{sheetName:review.sheetName,skipEmptyCells:true})};
}
