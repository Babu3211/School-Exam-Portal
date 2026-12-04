import assert from 'node:assert/strict';
import {TEACHER_SCALE_2083,APPOINTMENT_TYPES,PAYROLL_COMPONENTS,makePayroll2083Draft,estimateResidentTax2083,monthIndex} from './nepal-payroll-2083.mjs';
let n=0;const eq=(a,b)=>{assert.equal(a,b);n++},no=f=>{assert.throws(f);n++};
const schoolId='000000071',fiscalYear='2083/84',scope={schoolId,fiscalYear},staff={schoolId,id:'teacher1',name:'Synthetic teacher',active:true};
const profile={...scope,id:'p1',version:1,staffId:staff.id,appointment:'permanent',appointmentReference:'synthetic appointment',payDecisionReference:'synthetic salary decision',fromMonth:'2083-04',toMonth:'2084-03',payBasis:'annex7',scaleId:'secondary-3',earnedGrades:3,scaleEligibilityReference:'synthetic scale eligibility',incentiveEligible:true,incentiveReference:'synthetic incentive eligibility',rules:[]};
const period={fullUnits:1,paidUnits:1,unit:'month',reference:'approved period'},base={...scope,staff,month:'2083-04',profile,period,reference:'synthetic salary',funding:[{id:'f1',type:'federal',reference:'synthetic grant',amountPaisa:5766980}]};
const draft=(patch={})=>makePayroll2083Draft({...base,...patch});
eq(TEACHER_SCALE_2083.length,11);
for(const scale of TEACHER_SCALE_2083){eq(scale.basePaisa+scale.gradePaisa*scale.maxGrades,scale.maxPaisa);const p={...profile,scaleId:scale.id,earnedGrades:scale.maxGrades,incentiveEligible:false};eq(draft({profile:p,funding:[{...base.funding[0],amountPaisa:scale.maxPaisa}]}).row.grossPaisa,scale.maxPaisa);}
const x=draft();eq(x.row.basicPaisa,4805800);eq(x.row.grossPaisa,5766980);eq(x.row.netPaisa,5766980);eq(x.entry.lines.find(l=>l.componentId==='incentive').amountPaisa,480580);
eq(x.postingAuthorized,false);eq(x.paymentAuthorized,false);eq(x.statutoryRatesVerified,false);
for(const appointment of Object.keys(APPOINTMENT_TYPES)){const p={...profile,appointment,payBasis:'fixed',fixedPaisa:2000000,earnedGrades:0,incentiveEligible:false};eq(draft({profile:p,funding:[{...base.funding[0],amountPaisa:2000000}]}).row.netPaisa,2000000);}
const rules=[{componentId:'dearness',method:'fixed',amountPaisa:500000,prorate:true,reference:'synthetic allowance'},{componentId:'pfEmployee',method:'rate',basis:'basePlusGrade',basisPoints:1000,prorate:true,reference:'synthetic fund'},{componentId:'pfEmployer',method:'rate',basis:'basePlusGrade',basisPoints:1000,prorate:true,reference:'synthetic fund'},{componentId:'festival',method:'fixed',amountPaisa:5286400,month:'2083-06',prorate:false,reference:'synthetic festival'}];
const full=draft({profile:{...profile,rules},funding:[{id:'f1',type:'federal',reference:'synthetic grant',amountPaisa:6000000},{id:'f2',type:'municipal',reference:'synthetic grant',amountPaisa:795620}]});
eq(full.row.grossPaisa,6266980);eq(full.row.deductionPaisa,528640);eq(full.row.netPaisa,5738340);eq(full.row.totalEmployerCostPaisa,6795620);
const festival=draft({month:'2083-06',profile:{...profile,rules},funding:[{...base.funding[0],amountPaisa:12082020}]});eq(festival.row.grossPaisa,11553380);
const half=draft({period:{...period,unit:'days',fullUnits:30,paidUnits:15},funding:[{...base.funding[0],amountPaisa:2883490}]});eq(half.row.grossPaisa,2883490);
no(()=>draft({profile:{...profile,earnedGrades:9}}));no(()=>draft({profile:{...profile,schoolId:'000000072'}}));no(()=>draft({profile:{...profile,incentiveReference:''}}));no(()=>draft({profile:{...profile,scaleEligibilityReference:''}}));
no(()=>draft({month:'2084-04'}));no(()=>draft({profile:{...profile,toMonth:'2083-03'}}));no(()=>draft({period:{...period,paidUnits:2}}));no(()=>draft({funding:[]}));no(()=>draft({funding:[{...base.funding[0],amountPaisa:1}]}));
no(()=>draft({adjustments:[{componentId:'grade',method:'fixed',amountPaisa:1,prorate:false,reference:'invalid'}]}));
no(()=>draft({adjustments:[{componentId:'tax',method:'rate',basis:'base',basisPoints:100,prorate:false,reference:'invalid'}]}));
no(()=>draft({adjustments:[{componentId:'dress',method:'fixed',amountPaisa:10000,prorate:false,month:'2083-05',reference:'invalid'}]}));
eq(PAYROLL_COMPONENTS.length,40);eq(monthIndex('2084-03'),11);
const tax=(rupees,firstBandExempt=false)=>estimateResidentTax2083({annualTaxablePaisa:rupees*100,firstBandExempt,eligibilityReference:'synthetic reviewed taxable income'}).taxPaisa/100;
eq(tax(1000000),10000);eq(tax(1500000),60000);eq(tax(2500000),260000);eq(tax(4000000),665000);eq(tax(5000000),955000);eq(tax(1500000,true),50000);
no(()=>estimateResidentTax2083({annualTaxablePaisa:1000000,firstBandExempt:false,eligibilityReference:''}));
console.log('PASS '+n+' Nepal 2083/84 teacher salary scales, appointment profiles, grade, funding and illustrative tax assertions');

import {REFERENCE_SALARY_ROWS,referenceSalaryComparison,referenceSalaryRowById} from './salary-reference-school-catalog.mjs';
eq(REFERENCE_SALARY_ROWS.length,15);
eq(new Set(REFERENCE_SALARY_ROWS.map(r=>r.id)).size,15);
eq(referenceSalaryRowById('office-helper-a').basePaisa,2400000);
eq(referenceSalaryRowById('office-helper-b').basePaisa,3000000);
eq(referenceSalaryRowById('का.स'),null);
eq(referenceSalaryRowById('manual').basePaisa,0);
const referenceComparison=referenceSalaryComparison();
eq(referenceComparison.filter(r=>r.state==='difference-review-required').length,4);
eq(referenceComparison.filter(r=>r.state==='matches-existing-annex7').length,5);
eq(referenceComparison.filter(r=>r.state==='school-decision-required').length,6);
for(const row of referenceComparison){eq(row.automaticApplication,false);eq(row.postingAuthorized,false);}
eq(TEACHER_SCALE_2083.find(r=>r.id==='secondary-1').basePaisa,6246600);
console.log('PASS reference salary catalogue, distinct school rows and non-activation checks');

import {compareReferenceSalary} from './salary-reference-calculation.mjs';
const sample={syntheticOnly:true,scale:40000,gradeCount:2,gradeRate:1000,permanent:true,insuranceSelected:true,daysWorked:30,epfPercent:20,citType:'amount',citValue:2000,incentive:0,headship:0,dearness:5000,local:0,months:3,allowance:'festival',dressAmount:5000,advance:1000,gender:'पुरुष'};
const parity=compareReferenceSalary(sample);
eq(parity.basic,42000);eq(parity.monthlyGross,51600);eq(parity.periodDeduction,33600);eq(parity.allowanceAmount,42000);eq(parity.taxable,163200);eq(parity.tax,1632);eq(parity.net,160568);eq(parity.executionAllowed,false);
eq(compareReferenceSalary({...sample,daysWorked:3}).monthlyGross,5160);
eq(compareReferenceSalary({...sample,allowance:'dress'}).allowanceAmount,5000);
eq(compareReferenceSalary({...sample,allowance:'none'}).allowanceAmount,0);
eq(compareReferenceSalary({...sample,gender:'महिला (छुट सहित)'}).taxRate,.01);
eq(compareReferenceSalary({...sample,gender:'महिला'}).taxRate,.009);
no(()=>compareReferenceSalary({...sample,syntheticOnly:false}));no(()=>compareReferenceSalary({...sample,daysWorked:31}));no(()=>compareReferenceSalary({...sample,months:13}));
console.log('PASS synthetic reference salary formula parity and safety flags');

import {REFERENCE_PROFILE_SHORTCUTS} from './nepal-payroll-settings-ui.mjs';
eq(new Set(REFERENCE_PROFILE_SHORTCUTS.map(r=>r[0])).size,REFERENCE_PROFILE_SHORTCUTS.length);
for(const [id,label] of REFERENCE_PROFILE_SHORTCUTS){eq(PAYROLL_COMPONENTS.some(c=>c.id===id),true);eq(label.length>0,true);}
for(const id of ['cit','savingsGrowthEmployee','citPensionEmployee','ssfEmployee','tax','teacherInsuranceEmployee','teacherInsuranceEmployer','pfEmployee','pfEmployer','loan'])eq(REFERENCE_PROFILE_SHORTCUTS.some(r=>r[0]===id),true);
eq(REFERENCE_PROFILE_SHORTCUTS.some(r=>['grade','incentive'].includes(r[0])),false);
console.log('PASS reference quick entry controls use unique supported payroll components, separate statutory and fund categories');
