import assert from 'node:assert/strict';
import {fundExportReadiness} from './fund-export-readiness-display.mjs';
const kinds=['epfFatwari','ssfCollection','insuranceFatwari','savingsFatwari','citPensionReview','irdReview','fundIndividual'];
for(const kind of kinds){
 const r=fundExportReadiness(kind);assert.ok(r.title&&r.fileType&&r.evidenceStatus);assert.equal(r.requirements.length,3);assert.ok(r.requirements.every(x=>typeof x==='string'&&x.length>10));assert.equal(r.officialImportVerified,false);assert.equal(r.uploadReady,false);assert.equal(r.paymentAuthorized,false);
 r.requirements.length=0;assert.equal(fundExportReadiness(kind).requirements.length,3);
}
for(const kind of ['salary','bank','letter','constructor','__proto__',null,{},''])assert.equal(fundExportReadiness(kind),null);
console.log('PASS seven review-only export guidance routes; no import or payment grant');

import {fundTemplateDirectory} from './fund-export-readiness-display.mjs';
const epf=fundTemplateDirectory('epfFatwari');assert.equal(epf.officialSample,'https://epf.org.np/wp-content/uploads/2025/06/Fatwari-Data-Import-Form-4f1f.xls');assert.equal(epf.headers,null);for(const kind of kinds.filter(k=>!['fundIndividual','epfFatwari'].includes(k))){const v=fundTemplateDirectory(kind);assert.ok(v.headers.length>3&&v.filename.endsWith('-REVIEW-ONLY.xlsx'));assert.equal(v.uploadReady,false);assert.equal(v.officialImportVerified,false);v.headers.length=0;assert.ok(fundTemplateDirectory(kind).headers.length>3);}assert.deepEqual(fundTemplateDirectory('irdReview').headers,['Pan','Name','T Date','Date Type','Payment Amount','TDS Amount','TDS Type']);assert.equal(fundTemplateDirectory('constructor'),null);console.log('PASS matched fund template directories, official EPF link and explicit review-only labels');
