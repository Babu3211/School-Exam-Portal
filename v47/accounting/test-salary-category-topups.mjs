import assert from 'node:assert/strict';
import {APPOINTMENT_TYPES,resolveStaffAppointment,suggestedPayBasis} from '../staff-appointment-types.mjs';
import {createSalarySetupSample,SAMPLE_SALARY_SCOPE as scope} from './salary-setup-sample.mjs';
for(const [id,name] of Object.entries(APPOINTMENT_TYPES)){assert.equal(resolveStaffAppointment(id),id);assert.equal(resolveStaffAppointment(name),id);}
for(const [name,id] of [['बाल विकास सहजकर्ता','ecd'],['लेखापाल','schoolAssistant'],['कार्यालय सहयोगी','officeHelper'],['राहत शिक्षक','relief'],['पालिका स्रोत','municipal']])assert.equal(resolveStaffAppointment(name),id);
assert.equal(resolveStaffAppointment('अस्पष्ट पद'),null);assert.equal(suggestedPayBasis('ecd'),'fixed');assert.equal(suggestedPayBasis('schoolAssistant'),'fixed');assert.equal(suggestedPayBasis('officeHelper'),'fixed');assert.equal(suggestedPayBasis('permanent'),null);
const d=createSalarySetupSample();
const profile={...scope,id:'ecd-draft',staffId:'sample-ecd',appointment:'ecd',version:1,fromMonth:'2083-04',toMonth:'2084-03',appointmentReference:'SAMPLE',payDecisionReference:'SAMPLE',payBasis:'fixed',fixedPaisa:1500000,earnedGrades:0,incentiveEligible:false,rules:[['municipalTopup',500000],['provinceTopup',100000],['schoolTopup',200000]].map(([componentId,amountPaisa])=>({componentId,amountPaisa,method:'fixed',prorate:false,reference:'SAMPLE'}))};
const payload={...scope,recordId:profile.id,action:'create',expectedRevision:0,profile};
assert.throws(()=>d.request('payroll/profile/transaction',{...payload,profile:{...profile,appointment:'permanent'}}));
const r=d.request('payroll/profile/transaction',payload);assert.equal(r.record.sampleTotals.grossPaisa,2300000);assert.equal(r.record.sampleTotals.netPaisa,2300000);assert.equal(r.record.sampleTotals.lines.filter(l=>l.componentId.endsWith('Topup')).length,3);assert.equal(r.postingAuthorized,false);
console.log('PASS staff appointment types, exact known aliases, adjustable category basis, separate local top-ups and no posting');
