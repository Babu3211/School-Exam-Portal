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

const range=demo.calculateRange({staffIds:['sample-permanent','sample-relief'],fromMonth:'2083-04',toMonth:'2083-06',reference:'SAMPLE PERIOD'});assert.equal(range.months.length,3);assert.equal(range.rows.length,2);assert.equal(range.totals.grossPaisa,18000000);assert.equal(range.totals.deductionPaisa,1800000);assert.equal(range.totals.netPaisa,16200000);assert.equal(range.paymentAuthorized,false);assert.equal(range.postingAuthorized,false);assert.equal(range.rows[0].monthly.length,3);assert.equal(demo.count(),20);for(const args of [{staffIds:['sample-permanent','sample-permanent']},{staffIds:['foreign']},{staffIds:[]},{fromMonth:'2084-03',toMonth:'2083-04'},{reference:''}])assert.throws(()=>demo.calculateRange({staffIds:['sample-permanent'],fromMonth:'2083-04',toMonth:'2083-06',reference:'SAMPLE',...args}));console.log('PASS selected staff month range, exact totals, invalid selection and no posting');

import {calculatedSalarySheet} from './salary-document-sample.mjs';
const periodArgs={staffIds:['sample-permanent','sample-relief'],fromMonth:'2083-04',toMonth:'2083-06',reference:'SAMPLE PERIOD'};
const festival=demo.calculateRange({...periodArgs,oneTimeAllowance:{componentId:'festival',month:'2083-06',reference:'SAMPLE FESTIVAL'}});
assert.equal(festival.totals.netPaisa,22200000);
assert.deepEqual(festival.rows[0].monthly.map(m=>m.row.lines.find(l=>l.componentId==='festival')?.amountPaisa??0),[0,0,3000000]);
const dress=demo.calculateRange({...periodArgs,oneTimeAllowance:{componentId:'dress',month:'2083-05',amountPaisa:500000,reference:'SAMPLE DRESS'}});
assert.equal(dress.totals.netPaisa,17200000);
assert.deepEqual(dress.rows[0].monthly.map(m=>m.row.lines.find(l=>l.componentId==='dress')?.amountPaisa??0),[0,500000,0]);
const sheet=calculatedSalarySheet(dress);
assert.ok(sheet.headers.includes('पोशाक'));assert.equal(sheet.rows.at(-1)[sheet.headers.indexOf('खुद पाउने')],172000);assert.equal(sheet.paymentAuthorized,false);
for(const a of [{componentId:'festival',month:'2083-07',reference:'SAMPLE'},{componentId:'dress',month:'2083-05',amountPaisa:0,reference:'SAMPLE'},{componentId:'festival',month:'2083-05',reference:''}])assert.throws(()=>demo.calculateRange({...periodArgs,oneTimeAllowance:a}));
assert.equal(demo.calculateRange(periodArgs).totals.netPaisa,16200000);
console.log('PASS one-time festival/dress allowance, exact receipt reconciliation, invalid month and no saved profile mutation');

import {calculatedFundSheet} from './salary-document-sample.mjs';
const epf=calculatedFundSheet(dress,'restricted-epfFatwari');
assert.equal(epf.employeePaisa,1800000);assert.equal(epf.employerPaisa,1800000);assert.equal(epf.totalPaisa,3600000);
assert.equal(epf.rows.length,2);assert.equal(epf.rows[0][3],'');assert.equal(epf.rows[0][4],18000);assert.equal(epf.uploadAuthorized,false);
const old=read().rows.find(r=>r.profile.staffId==='sample-relief');
const extra=[['teacherInsuranceEmployee',40000],['teacherInsuranceEmployer',40000],['cit',200000],['ssfEmployee',10000],['ssfEmployer',20000]].map(([componentId,amountPaisa])=>({componentId,amountPaisa,method:'fixed',prorate:false,reference:'SAMPLE'}));
demo.request('payroll/profile/transaction',{...scope,recordId:old.id,action:'edit',expectedRevision:old.revision,profile:{...old.profile,rules:[...old.profile.rules,...extra]}});
const funded=demo.calculateRange(periodArgs),insurance=calculatedFundSheet(funded,'restricted-insuranceFatwari'),cit=calculatedFundSheet(funded,'reference-cit'),ssf=calculatedFundSheet(funded,'restricted-ssfCollection');
assert.equal(insurance.totalPaisa,240000);assert.deepEqual(insurance.rows[0].slice(0,4),['','','',2400]);assert.equal(cit.totalPaisa,600000);assert.equal(ssf.totalPaisa,90000);
assert.equal(calculatedFundSheet(funded,'restricted-savingsFatwari').totalPaisa,0);
const tampered=structuredClone(funded);tampered.rows[0].monthly[0].row.lines[0].amountPaisa++;
assert.throws(()=>calculatedFundSheet(tampered,'restricted-epfFatwari'));
assert.throws(()=>calculatedFundSheet(funded,'bank-letter'));
console.log('PASS exact multi-month fund deductions and employer contributions, separate CIT and savings, blank IDs, and tampered batch rejection');

import {calculatedBankSheet,calculatedBankLetter} from './salary-document-sample.mjs';
const bank=calculatedBankSheet(funded);
assert.equal(bank.netPaisa,funded.totals.netPaisa);
assert.equal(bank.rows.at(-1)[4],funded.totals.netPaisa/100);
assert.ok(bank.rows.slice(0,-1).every(r=>r[3]===''));
assert.equal(bank.paymentAuthorized,false);
const letter=calculatedBankLetter(funded,{profile:{nameNepali:'नमुना <विद्यालय>'},letterDate:'2083-06-30'});
assert.equal(letter.sheet.netPaisa,bank.netPaisa);
assert.match(letter.markup,/बैंकमा पेश नगर्नुहोस्/);
assert.match(letter.markup,/कुनै रकम जम्मा गर्ने अनुरोध होइन/);
assert.match(letter.markup,/&lt;विद्यालय&gt;/);
assert.match(await letter.blob.text(),/SAMPLE-ONLY/);
assert.equal(letter.paymentAuthorized,false);
assert.throws(()=>calculatedBankLetter(funded,{letterDate:'2083-99-99'}));
assert.throws(()=>calculatedBankSheet(tampered));
console.log('PASS selected calculated bank amount, blank account identifiers, explicit non-payment Word draft and invalid batch rejection');

import {calculatedTdsSheet} from './salary-document-sample.mjs';
const taxOld=read().rows.find(r=>r.profile.staffId==='sample-relief');
demo.request('payroll/profile/transaction',{...scope,recordId:taxOld.id,action:'edit',expectedRevision:taxOld.revision,profile:{...taxOld.profile,rules:[...taxOld.profile.rules,{componentId:'tax',amountPaisa:30000,method:'fixed',prorate:false,reference:'SAMPLE TAX'}]}});
const taxed=demo.calculateRange(periodArgs),tds=calculatedTdsSheet(taxed);
assert.deepEqual(tds.headers,['Pan','Name','TDate','Date Type','Payment Amount','TDS Amount','TDS Type']);
assert.equal(tds.taxPaisa,90000);
assert.equal(tds.rows.length,1);
assert.deepEqual(tds.rows[0],['',taxed.rows[1].staffName,'','','',900,'']);
assert.equal(tds.uploadAuthorized,false);
assert.equal(calculatedTdsSheet(funded).taxPaisa,0);
assert.equal(calculatedTdsSheet(funded).rows.length,0);
assert.equal(funded.totals.netPaisa-taxed.totals.netPaisa,tds.taxPaisa);
assert.throws(()=>calculatedTdsSheet(tampered));
console.log('PASS selected-period tax deduction reconciliation, exact seven headers, unknown IRD fields blank and no upload authorization');

import {calculatedReferenceSalarySheet} from './salary-document-sample.mjs';
import {REFERENCE_REPORT_HEADERS} from './salary-reference-layout.mjs';
const refReceipt=calculatedReferenceSalarySheet(dress);
assert.deepEqual(refReceipt.headers,REFERENCE_REPORT_HEADERS.salary);
assert.equal(refReceipt.headers.length,27);assert.ok(refReceipt.rows.every(r=>r.length===27));
assert.equal(refReceipt.rows[0][3],30000);assert.equal(refReceipt.rows[0][5],0);assert.equal(refReceipt.rows[0][14],30000);assert.equal(refReceipt.rows[0][18],9000);assert.equal(refReceipt.rows[0][26],86000);assert.equal(refReceipt.rows.at(-1)[26],172000);
assert.equal(refReceipt.rows[0][13],'');assert.equal(refReceipt.rows[0][22],0);assert.ok(refReceipt.notes.some(n=>n.includes('पोशाक')));
assert.equal(calculatedReferenceSalarySheet(festival).rows.at(-1)[22],60000);
const refTaxed=calculatedReferenceSalarySheet(taxed);
assert.equal(refTaxed.rows.at(-1)[24],900);assert.equal(refTaxed.rows.at(-1)[26],taxed.totals.netPaisa/100);assert.equal(refTaxed.rows.at(-1)[23],(taxed.totals.netPaisa+90000)/100);
assert.equal(refReceipt.paymentAuthorized,false);assert.throws(()=>calculatedReferenceSalarySheet(tampered));
console.log('PASS exact reference 27-column selected-period receipt, single incentive display, reconciled tax and net, festival and dress separation, tamper refusal');

const change={staffId:'sample-permanent',month:'2083-05',fullDays:30,paidDays:15,advancePaisa:200000,reference:'SAMPLE DAYS AND ADVANCE'};
const adjusted=demo.calculateRange({...periodArgs,staffAdjustments:[change]});
assert.equal(adjusted.rows[0].monthly[1].row.basicPaisa,1500000);
assert.equal(adjusted.rows[0].monthly[1].row.lines.find(l=>l.componentId==='loan').amountPaisa,200000);
assert.equal(adjusted.rows[0].monthly[0].row.basicPaisa,3000000);
assert.equal(adjusted.rows[0].monthly[2].row.basicPaisa,3000000);
assert.equal(adjusted.rows[1].netPaisa,taxed.rows[1].netPaisa);
assert.equal(adjusted.totals.netPaisa,taxed.totals.netPaisa-1700000);
const adjustedReceipt=calculatedReferenceSalarySheet(adjusted);assert.equal(adjustedReceipt.rows[0][3],'');assert.equal(adjustedReceipt.rows[0][25],2000);assert.equal(adjustedReceipt.rows.at(-1)[26],adjusted.totals.netPaisa/100);
const adjustedDress=demo.calculateRange({...periodArgs,staffAdjustments:[change],oneTimeAllowance:{componentId:'dress',month:'2083-05',amountPaisa:500000,reference:'SAMPLE DRESS'}});assert.equal(adjustedDress.totals.netPaisa,adjusted.totals.netPaisa+1000000);
for(const staffAdjustments of [[change,change],[{...change,staffId:'foreign'}],[{...change,month:'2083-07'}],[{...change,paidDays:31}],[{...change,fullDays:0}],[{...change,advancePaisa:-1}],[{...change,reference:''}]])assert.throws(()=>demo.calculateRange({...periodArgs,staffAdjustments}));
assert.equal(demo.calculateRange(periodArgs).totals.netPaisa,taxed.totals.netPaisa);
console.log('PASS selected staff/month paid-day and advance adjustment, one-time allowance combination, exact receipt and invalid adjustment refusal');

// Portable, school-bound draft backup; restore does not use calculated values.
const backup=demo.backup(),restored=createSalarySetupSample();
assert.equal(restored.restore(backup).profileCount,20);assert.equal(restored.calculateRange(periodArgs).totals.netPaisa,taxed.totals.netPaisa);
const before=restored.backup();const invalid=JSON.parse(backup);invalid.profiles.at(-1).staffId='not-registered';
assert.throws(()=>restored.restore(JSON.stringify(invalid)));assert.equal(restored.backup(),before);
const foreign=createSalarySetupSample({backupSchoolId:'123456789'});assert.throws(()=>foreign.restore(backup));assert.equal(foreign.count(),0);
const malicious=JSON.parse(backup);malicious.profiles[0].approved=true;assert.throws(()=>restored.restore(JSON.stringify(malicious)));assert.equal(restored.backup(),before);
restored.addScaleRevision({scaleId:read().scales[0].id,effectiveMonth:'2083-05',basePaisa:4000000,gradePaisa:100000,maxGrades:5,reference:'SAMPLE'});
const withScale=restored.backup();const again=createSalarySetupSample();assert.equal(again.restore(withScale).scaleCount,1);assert.equal(again.scaleForMonth(read().scales[0].id,'2083-05').basePaisa,4000000);
console.log('PASS school-bound salary draft backup, validated recalculation, atomic rollback, foreign school and approval injection rejection');

const adjustmentBackup=demo.backup([change]);const adjustmentRestore=createSalarySetupSample();const restoredChanges=adjustmentRestore.restore(adjustmentBackup);
assert.deepEqual(restoredChanges.staffAdjustments,[change]);assert.equal(adjustmentRestore.calculateRange({...periodArgs,staffAdjustments:restoredChanges.staffAdjustments}).totals.netPaisa,adjusted.totals.netPaisa);
const priorAdjustmentBackup=adjustmentRestore.backup([change]);const badAdjustment=JSON.parse(adjustmentBackup);badAdjustment.staffAdjustments[0].paidDays=31;
assert.throws(()=>adjustmentRestore.restore(JSON.stringify(badAdjustment)));assert.equal(adjustmentRestore.backup([change]),priorAdjustmentBackup);
assert.throws(()=>demo.backup([change,change]));assert.throws(()=>demo.backup([{...change,staffName:'foreign'}]));
const legacyBackup=JSON.parse(backup);delete legacyBackup.staffAdjustments;assert.deepEqual(createSalarySetupSample().restore(JSON.stringify(legacyBackup)).staffAdjustments,[]);
console.log('PASS backup and restore selected staff/month advance and days, recalculation, atomic refusal and legacy compatibility');

import {prepareFullSalaryProfileProposal,mapSalaryFormProposal} from './finance-browser-salary-form-bridge.mjs';
import {PAYROLL_COMPONENTS,TEACHER_SCALE_2083} from './nepal-payroll-2083.mjs';
const proposalSchool='123456789',proposalStaff={id:'synthetic-staff',name:'Synthetic staff',schoolId:proposalSchool,active:true,appointment:'permanent'},proposalCtx={schoolId:proposalSchool,staff:proposalStaff,makerUid:'synthetic-maker',approverUid:'synthetic-checker',proposalId:'0123456789abcdef0123456789abcdef'};
const componentRules=PAYROLL_COMPONENTS.filter(c=>!['grade','incentive','cit'].includes(c.id)).map(c=>({componentId:c.id,method:'fixed',amountPaisa:10000,prorate:false,reference:'SAMPLE '+c.id}));
const fullProfile={schoolId:proposalSchool,fiscalYear:'2083/84',id:'synthetic-profile',version:1,staffId:proposalStaff.id,appointment:proposalStaff.appointment,fromMonth:'2083-04',toMonth:'2084-03',appointmentReference:'SAMPLE APPOINTMENT',payDecisionReference:'SAMPLE DECISION',payBasis:'fixed',fixedPaisa:3000000,earnedGrades:0,incentiveEligible:false,rules:componentRules};
const full=prepareFullSalaryProfileProposal(fullProfile,proposalCtx);
assert.deepEqual(full.proposal.profile,fullProfile);assert.equal(full.monthly.length,12);assert.equal(full.monthly[0].month,'2083-04');assert.equal(full.monthly.at(-1).month,'2084-03');
const componentType=id=>PAYROLL_COMPONENTS.find(c=>c.id===id).type;
const sumType=type=>componentRules.filter(c=>componentType(c.componentId)===type).length*10000;
assert.equal(full.monthly[0].grossPaisa,3000000+sumType('earning'));assert.equal(full.monthly[0].deductionPaisa,sumType('deduction'));assert.equal(full.monthly[0].netPaisa,full.monthly[0].grossPaisa-full.monthly[0].deductionPaisa);assert.equal(full.monthly[0].totalEmployerCostPaisa,full.monthly[0].grossPaisa+sumType('employerContribution'));
assert.equal(full.proposalStored,false);assert.equal(full.serverAuthorizationVerified,false);assert.equal(full.postingAuthorized,false);assert.equal(full.paymentAuthorized,false);assert.throws(()=>mapSalaryFormProposal(fullProfile,proposalCtx));
const {fixedPaisa,...govtProfile}=fullProfile;const scale=TEACHER_SCALE_2083[0];const gov=prepareFullSalaryProfileProposal({...govtProfile,payBasis:'annex7',scaleId:scale.id,earnedGrades:2,scaleEligibilityReference:'SAMPLE ELIGIBILITY',incentiveEligible:true,incentiveReference:'SAMPLE INCENTIVE',rules:[{componentId:'pfEmployee',method:'rate',basisPoints:1000,basis:'basePlusGrade',prorate:true,reference:'SAMPLE EPF'},{componentId:'festival',method:'fixed',amountPaisa:10000,prorate:false,month:'2083-05',reference:'SAMPLE FESTIVAL'}]},proposalCtx);assert.equal(gov.monthly[0].basicPaisa,scale.basePaisa);assert.equal(gov.monthly[0].deductionPaisa,Math.round((scale.basePaisa+2*scale.gradePaisa)/10));assert.equal(gov.monthly[1].grossPaisa-gov.monthly[0].grossPaisa,10000);
for(const bad of [{...fullProfile,approved:true},{...fullProfile,rules:[...componentRules,componentRules[0]]},{...fullProfile,rules:[...componentRules,{componentId:'cit',method:'fixed',amountPaisa:100,prorate:false,reference:'SAMPLE'}]},{...fullProfile,rules:[{componentId:'tax',method:'rate',basisPoints:100,basis:'base',prorate:false,reference:'SAMPLE'}]},{...fullProfile,rules:[{componentId:'dearness',method:'fixed',amountPaisa:-1,prorate:false,reference:'SAMPLE'}]},{...fullProfile,schoolId:'999999999'},{...fullProfile,appointment:'relief'}])assert.throws(()=>prepareFullSalaryProfileProposal(bad,proposalCtx));
assert.throws(()=>prepareFullSalaryProfileProposal(fullProfile,{...proposalCtx,approverUid:proposalCtx.makerUid}));assert.throws(()=>prepareFullSalaryProfileProposal(fullProfile,{...proposalCtx,staff:{...proposalStaff,active:false}}));
console.log('PASS full-profile proposal preserves all allowed component rules and exact monthly totals, refuses wrong school, self-review, duplicate deductions and unsupported old transport; no production write');
