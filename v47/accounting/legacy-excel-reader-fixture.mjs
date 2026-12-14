// Independent reader fixture: only generated synthetic rows; no user workbooks.
import {irdHistoricalLayoutWorkbook,irdOwnerSampleLayoutWorkbook} from './nepal-payroll-ird-historical-layout-review.mjs';
import {writeFile} from 'node:fs/promises';
import {legacyExcelReviewWorkbook} from './nepal-legacy-excel-review.mjs';
const path=process.argv[2];if(!path)throw Error('Fixture output required');
const headers=['PAN','नाम','रकम','TDS'];
const rows=Array.from({length:200},(_,i)=>[String(i+1).padStart(9,'0'),'नमुना शिक्षक '+i+' '+('क'.repeat(100)),10000+i+0.25,1000+i+0.5]);
rows[0][1]='=1+1';
const blob=legacyExcelReviewWorkbook(headers,rows,{sheetName:'IRD review draft'});
await writeFile(path,Buffer.from(await blob.arrayBuffer()));

const review={format:'smss-ird-transaction-draft-v1',syntheticOnly:true,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false,schoolId:'000000051',fiscalYear:'2083/84',month:'2083-04',payrollRevision:1,headers:['PAN','Name','Date Type','Payment Date','Payment Amount (NPR)','TDS Amount (NPR)','TDS Type (review)','Payment Evidence Reference'],rows:Array.from({length:200},(_,i)=>[String(i+1).padStart(9,'0'),'नमुना शिक्षक '+i,'BS','2083.04.30',10000+i+0.25,1000+i+0.5,'33','Synthetic evidence']),paymentPaisa:201995000,tdsPaisa:22000000};
review.paymentPaisa=review.rows.reduce((s,r)=>s+Math.round(r[4]*100),0);
review.tdsPaisa=review.rows.reduce((s,r)=>s+Math.round(r[5]*100),0);
const historical=irdHistoricalLayoutWorkbook({review,withholderPan:'999999999',codeEvidenceReference:'Synthetic TDS type reference'});
await writeFile(path+'.historical.xls',Buffer.from(await historical.blob.arrayBuffer()));

// Exact owner-supplied schema, synthetic data only.
const ownerReview={...review,rows:review.rows.map((r,i)=>[String(123456000+i),...r.slice(1)])};
const owner=irdOwnerSampleLayoutWorkbook({review:ownerReview,withholderPan:'999999999',codeEvidenceReference:'Synthetic TDS type reference'});
await writeFile(path+'.owner.xls',Buffer.from(await owner.blob.arrayBuffer()));
