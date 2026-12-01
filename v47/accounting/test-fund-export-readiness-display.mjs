import assert from 'node:assert/strict';
import {fundExportReadiness} from './fund-export-readiness-display.mjs';
const kinds=['epfFatwari','ssfCollection','insuranceFatwari','savingsFatwari','citPensionReview','irdReview','fundIndividual'];
for(const kind of kinds){
 const r=fundExportReadiness(kind);assert.ok(r.title&&r.fileType&&r.evidenceStatus);assert.equal(r.requirements.length,3);assert.ok(r.requirements.every(x=>typeof x==='string'&&x.length>10));assert.equal(r.officialImportVerified,false);assert.equal(r.uploadReady,false);assert.equal(r.paymentAuthorized,false);
 r.requirements.length=0;assert.equal(fundExportReadiness(kind).requirements.length,3);
}
for(const kind of ['salary','bank','letter','constructor','__proto__',null,{},''])assert.equal(fundExportReadiness(kind),null);
console.log('PASS seven review-only export guidance routes; no import or payment grant');
