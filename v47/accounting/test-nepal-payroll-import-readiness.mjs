import assert from 'node:assert/strict';
import {fundImportReadiness} from './nepal-payroll-import-readiness.mjs';
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
let n=0;const eq=(a,b)=>{assert.deepEqual(a,b);n++},no=f=>{assert.throws(f);n++};
const sample=(fundId,ids)=>({fundId,rows:ids.map(id=>['tax','ssf'].includes(fundId)?[id,'Synthetic']:['','','',id]),participantCount:ids.length,identifierCount:ids.filter(Boolean).length,missingIdentifierCount:ids.filter(x=>!x).length,officialImportVerified:false,uploadReady:false,postingAuthorized:false,paymentAuthorized:false});
const tax=sample('tax',['012345678','']),t=fundImportReadiness(tax);
eq(t.format,'Excel 97–2003 (.xls)');eq(t.identifierCount,1);eq(t.missingIdentifierCount,1);eq(t.blockers.length,3);eq(t.portal,'https://taxpayerportalb.ird.gov.np/e-tds');
eq(fundImportReadiness(sample('tax',['012345678'])).uploadReady,false);
eq(fundImportReadiness(sample('epf',['000123'])).status,'sample-listed');
eq(fundImportReadiness(sample('ssf',[])).blockers.length,2);
const ssf=fundImportReadiness(sample('ssf',['012345678']));
eq(ssf.historicalBulkWorkflowVerified,true);eq(ssf.historicalBulkWorkflowPrintedPage,8);eq(ssf.historicalBulkWorkflowDate,'2020-05/06');eq(ssf.historicalBulkWorkflowSource,'https://www.ssf.gov.np/images/news/16185856575175_newsletter-vol-2.pdf#page=9');eq(ssf.currentPortalBulkWorkflowVerified,false);eq(ssf.collectionImportTemplateVerified,false);eq(ssf.uploadReady,false);eq(ssf.paymentAuthorized,false);eq(ssf.blockers[0].includes('Choose File'),true);
for(const [fundId,extensions] of [['teacherInsurance',['140','155']],['savingsGrowth',['133','124']]]){const r=fundImportReadiness(sample(fundId,['000123']));eq(r.portal,'https://eservice.nlk.org.np/');eq(r.onlineManualListed,true);eq(r.onlineManualContentVerified,false);eq(r.currentImportTemplateVerified,false);eq(r.officeExtensions,extensions);eq(r.uploadReady,false);eq(r.blockers[0].includes('eService'),true);}
for(const f of FUND_SCHEDULES){const r=fundImportReadiness(sample(f.id,[]));eq(r.uploadReady,false);eq(r.officialImportVerified,false);eq(r.postingAuthorized,false);}
no(()=>fundImportReadiness({...tax,uploadReady:true}));
no(()=>fundImportReadiness({...tax,identifierCount:2}));
no(()=>fundImportReadiness(sample('tax',['1234'])));
no(()=>fundImportReadiness(sample('epf',['abc','ABC'])));
no(()=>fundImportReadiness(sample('ssf',['=1+1'])));
no(()=>fundImportReadiness(sample('unknown',[])));
no(()=>fundImportReadiness({...tax,participantCount:4}));
console.log('PASS '+n+' fund import readiness assertions');

eq(t.status,'owner-sample-inspected');eq(t.ownerSampleStructureVerified,true);eq(t.ownerSampleSheets,['Sheet1','Sheet2','Sheet3']);eq(t.currentImportTemplateVerified,false);
