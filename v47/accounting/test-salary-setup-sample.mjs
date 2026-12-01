import assert from 'node:assert/strict';
import {createSalarySetupSample,SAMPLE_SALARY_SCOPE as scope} from './salary-setup-sample.mjs';
import {APPOINTMENT_TYPES} from './nepal-payroll-2083.mjs';
const demo=createSalarySetupSample(),read=()=>demo.request('payroll/profile/read',{...scope,view:'own',pageSize:25,cursor:null});
assert.equal(read().staff.length,Object.keys(APPOINTMENT_TYPES).length);assert.equal(read().scales.length,11);
for(const appointment of Object.keys(APPOINTMENT_TYPES)){
 const id='draft-'+appointment,profile={...scope,id,version:1,staffId:'sample-'+appointment,appointment,fromMonth:'2083-04',toMonth:'2084-03',appointmentReference:'SAMPLE',payDecisionReference:'SAMPLE',payBasis:'fixed',fixedPaisa:3000000,earnedGrades:0,incentiveEligible:false,rules:[{componentId:'pfEmployee',method:'rate',basisPoints:1000,basis:'base',prorate:false,reference:'SAMPLE'},{componentId:'pfEmployer',method:'rate',basisPoints:1000,basis:'base',prorate:false,reference:'SAMPLE'}]};
 const payload={...scope,recordId:id,action:'create',expectedRevision:0,profile};
 const r=demo.request('payroll/profile/transaction',payload);
 assert.equal(r.record.sampleTotals.netPaisa,2700000);assert.equal(r.record.sampleTotals.totalEmployerCostPaisa,3300000);assert.equal(r.record.status,'draft');assert.equal(r.postingAuthorized,false);assert.throws(()=>demo.request('payroll/profile/transaction',{...payload,action:'approve'}));assert.throws(()=>demo.request('payroll/profile/transaction',payload));
}
assert.equal(read().rows.length,20);assert.equal(createSalarySetupSample().count(),0);assert.throws(()=>demo.request('payroll/profile/read',{...scope,schoolId:'300160003',view:'own',pageSize:25,cursor:null}));assert.throws(()=>demo.request('payroll/profile/read',{...scope,view:'approved',pageSize:25,cursor:null}));assert.equal(read().postingAuthorized,false);console.log('PASS all 20 appointment category sample profiles, fund calculations, scope, no approval or persistence');
