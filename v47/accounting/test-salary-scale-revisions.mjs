import assert from 'node:assert/strict';
import {TEACHER_SCALE_2083,makePayroll2083Draft} from './nepal-payroll-2083.mjs';
import {createSalaryScaleRevisionBook} from './salary-scale-revisions.mjs';
import {createSalarySetupSample,SAMPLE_SALARY_SCOPE as scope} from './salary-setup-sample.mjs';
const book=createSalaryScaleRevisionBook();
for(const scale of TEACHER_SCALE_2083){const args={scaleId:scale.id,effectiveMonth:'2083-08',basePaisa:scale.basePaisa+100000,gradePaisa:scale.gradePaisa+1000,maxGrades:scale.maxGrades,reference:'SYNTHETIC'};assert.equal(book.add(args).revision,1);assert.equal(book.forMonth(scale.id,'2083-07').basePaisa,scale.basePaisa);assert.equal(book.forMonth(scale.id,'2083-08').basePaisa,args.basePaisa);assert.throws(()=>book.add(args));assert.throws(()=>book.add({...args,effectiveMonth:'2083-04'}));}
assert.equal(book.history().length,11);
const d=createSalarySetupSample(),scale=TEACHER_SCALE_2083[0],person='sample-permanent';
d.addScaleRevision({scaleId:scale.id,effectiveMonth:'2083-08',basePaisa:scale.basePaisa+100000,gradePaisa:scale.gradePaisa,maxGrades:scale.maxGrades,reference:'SAMPLE'});
const profile={...scope,id:'raise-demo',staffId:person,appointment:'permanent',version:1,fromMonth:'2083-04',toMonth:'2084-03',appointmentReference:'SAMPLE',payDecisionReference:'SAMPLE',payBasis:'annex7',scaleId:scale.id,scaleEligibilityReference:'SAMPLE',earnedGrades:1,incentiveEligible:false,rules:[]};
const r=d.request('payroll/profile/transaction',{...scope,recordId:profile.id,action:'create',expectedRevision:0,profile});
assert.equal(r.record.monthlyScalePreview[3].basicPaisa,scale.basePaisa);assert.equal(r.record.monthlyScalePreview[4].basicPaisa,scale.basePaisa+100000);assert.equal(r.record.monthlyScalePreview[4].grossPaisa,scale.basePaisa+100000+scale.gradePaisa);assert.equal(r.postingAuthorized,false);
d.addScaleRevision({scaleId:scale.id,effectiveMonth:'2083-10',basePaisa:scale.basePaisa+200000,gradePaisa:scale.gradePaisa,maxGrades:scale.maxGrades,reference:'SAMPLE2'});
const saved=d.request('payroll/profile/read',{...scope,view:'own',pageSize:25,cursor:null});assert.equal(saved.rows[0].monthlyScalePreview[6].basicPaisa,scale.basePaisa+100000);
const other='000000071';assert.throws(()=>makePayroll2083Draft({schoolId:other,fiscalYear:scope.fiscalYear,month:'2083-08',staff:{id:person,schoolId:other,name:'Sample',active:true},profile:{...profile,schoolId:other},reference:'SAMPLE',period:{unit:'month',fullUnits:1,paidUnits:1,reference:'SAMPLE'},requireFunding:false,sampleScaleOverride:d.scaleForMonth(scale.id,'2083-08')}));
console.log('PASS versioned all 11 salary scales, effective months, immutable saved sample, synthetic-only override');

const batch=createSalaryScaleRevisionBook(),updates=TEACHER_SCALE_2083.slice(0,2).map(s=>({scaleId:s.id,effectiveMonth:'2083-08',basePaisa:s.basePaisa+100000,gradePaisa:s.gradePaisa,maxGrades:s.maxGrades,reference:'SYNTHETIC BATCH'}));assert.throws(()=>batch.addBatch([updates[0],{...updates[1],basePaisa:0}]));assert.equal(batch.history().length,0);assert.throws(()=>batch.addBatch([updates[0],updates[0]]));assert.equal(batch.addBatch(updates).length,2);assert.equal(batch.history().length,2);assert.equal(batch.forMonth(updates[0].scaleId,'2083-07').basePaisa,TEACHER_SCALE_2083[0].basePaisa);console.log('PASS atomic multi-level scale revision, invalid-row rollback and duplicate denial');

import {resolveTeacherScale2083,GRANT_REFERENCE_2083} from './nepal-payroll-2083.mjs';
for(const [label,id] of [['मा. शि. प्र.','secondary-1'],['मा. शि. द्वि.','secondary-2'],['नि. मा. शि. त्र.','lower-secondary-3'],['प्रा. शि. त्र.','primary-3'],['प्रा. शि. द्वि.','primary-2']])assert.equal(resolveTeacherScale2083(label),id);assert.equal(resolveTeacherScale2083('मा. शि.','स्थायी'),null);assert.equal(resolveTeacherScale2083('मा. शि. प्र.','प्रा. शि. त्र.'),null);assert.equal(resolveTeacherScale2083('का.स.'),null);assert.equal(GRANT_REFERENCE_2083.requiresVerifiedRelease,true);assert.equal(GRANT_REFERENCE_2083.automaticApplication,false);console.log('PASS reference salary designations, ambiguity denial and grant evidence guard');
