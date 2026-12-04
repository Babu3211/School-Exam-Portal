import assert from 'node:assert/strict';
import {irdHistoricalLayoutReview,irdHistoricalLayoutWorkbook} from './nepal-payroll-ird-historical-layout-review.mjs';
const review={format:'smss-ird-transaction-draft-v1',syntheticOnly:true,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false,executionAllowed:false,schoolId:'000000051',fiscalYear:'2083/84',month:'2083-04',payrollRevision:5,headers:['PAN','Name','Date Type','Payment Date','Payment Amount (NPR)','TDS Amount (NPR)','TDS Type (review)','Payment Evidence Reference'],rows:[['012345678','Synthetic A','BS','2083.04.30',16205.80,162.06,'33','Synthetic payment evidence'],['000123456','Synthetic B','BS','2083.05.01',17162,171.62,'33','Synthetic payment evidence B']],paymentPaisa:3336780,tdsPaisa:33368};
const args={review,withholderPan:'999999999',codeEvidenceReference:'Synthetic code evidence'},original=structuredClone(args);
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},no=f=>{assert.throws(f);n++};
const out=irdHistoricalLayoutReview(args);
eq(out.headers,['Pan','Name','T Date','Date Type','Payment Amount','TDS Amount','TDS Type']);
eq(out.rows[0],['012345678','Synthetic A','2083.04.30','BS',16205.8,162.06,33]);eq(out.rows[1][0],'000123456');
eq(out.paymentPaisa,3336780);eq(out.tdsPaisa,33368);eq(out.currentTemplateVerified,false);eq(out.cellTypesVerified,false);eq(out.historicalColumnOrderVerified,true);eq(out.uploadReady,false);eq(out.officialImportVerified,false);eq(out.executionAllowed,false);eq(out.filename,'ird-historical-layout-REVIEW-ONLY-2083-04.xls');eq(args,original);
no(()=>irdHistoricalLayoutReview({...args,withholderPan:'012345678'}));no(()=>irdHistoricalLayoutReview({...args,withholderPan:'1234'}));no(()=>irdHistoricalLayoutReview({...args,codeEvidenceReference:''}));no(()=>irdHistoricalLayoutReview({...args,review:{...review,uploadReady:true}}));no(()=>irdHistoricalLayoutReview({...args,review:{...review,syntheticOnly:false}}));no(()=>irdHistoricalLayoutReview({...args,review:{...review,tdsPaisa:33367}}));no(()=>irdHistoricalLayoutReview({...args,review:{...review,headers:review.headers.slice(0,7)}}));
const alter=(i,value)=>({...args,review:{...review,rows:review.rows.map((r,j)=>j===0?r.map((v,k)=>k===i?value:v):r)}});
for(const [i,v] of [[0,'12345678'],[2,'AD'],[3,'2083.03.30'],[3,'2083.04.33'],[4,100],[5,0],[5,162.061],[6,'salary'],[6,'033'],[7,'']])no(()=>irdHistoricalLayoutReview(alter(i,v)));
const x=irdHistoricalLayoutWorkbook(args);eq(x.review,out);eq(Buffer.from(await x.blob.arrayBuffer()).subarray(0,8).toString('hex'),'d0cf11e0a1b11ae1');
console.log('PASS '+n+' IRD historical seven-column layout, payer PAN, code and BIFF8 review assertions');

import {irdOwnerSampleLayoutReview,irdOwnerSampleLayoutWorkbook,IRD_OWNER_SAMPLE} from './nepal-payroll-ird-historical-layout-review.mjs';
const ownerArgs={...args,review:{...review,rows:review.rows.map((r,i)=>[i?'123456782':'123456781',...r.slice(1)])}};
const owner=irdOwnerSampleLayoutReview(ownerArgs);
eq(owner.rows[0],[123456781,'Synthetic A','2083.04.30','BS',16205.8,162.06,33]);
eq(owner.emptySheetNames,['Sheet2','Sheet3']);eq(owner.ownerSampleStructureVerified,true);eq(owner.portalAcceptanceVerified,false);eq(owner.uploadReady,false);
no(()=>irdOwnerSampleLayoutReview(args));
const wb=Buffer.from(await irdOwnerSampleLayoutWorkbook(ownerArgs).blob.arrayBuffer());
const stream=wb.subarray(512),sheets=[];let offset=0;
while(offset+4<=stream.length){const id=stream.readUInt16LE(offset),n=stream.readUInt16LE(offset+2),v=stream.subarray(offset+4,offset+4+n);offset+=4+n;if(id===0x85)sheets.push({at:v.readUInt32LE(0),name:v.subarray(8).toString('utf16le')});if(id===10)break;}
eq(sheets.map(s=>s.name),IRD_OWNER_SAMPLE.sheetNames);
for(let i=0;i<sheets.length;i++){let o=sheets[i].at,types=[];eq(stream.readUInt16LE(o),0x809);while(o+4<=stream.length){const id=stream.readUInt16LE(o),n=stream.readUInt16LE(o+2),v=stream.subarray(o+4,o+4+n);o+=4+n;if(id===10)break;if(id===0xfd||id===0x203)types.push([v.readUInt16LE(0),v.readUInt16LE(2),id===0x203?'number':'text']);}if(i===0)eq(types.filter(x=>x[0]===1).map(x=>x[2]),IRD_OWNER_SAMPLE.cellTypes);else eq(types,[]);}
console.log('PASS supplied IRD sample layout: three sheet names, numeric PAN and TDS type, exact cell types, no leading-zero loss or portal acceptance claim');
