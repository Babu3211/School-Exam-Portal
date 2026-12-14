// Observed configuration of the user's reference salary app, inspected 2083/08.
// Reference rows are examples, not certified statutory rates or active school pay.
import {TEACHER_SCALE_2083} from './nepal-payroll-2083.mjs';
export const SALARY_REFERENCE_URL='https://salarymanagement.github.io/school-system/';
export const REFERENCE_SALARY_ROWS=Object.freeze([
 ['office-helper-a','का.स',24000,0,null],
 ['primary-2','प्रा. शि. द्वि.',38203,1273,'primary-2'],
 ['secondary-1','मा. शि. प्र.',61830,2061,'secondary-1'],
 ['unclassified','श्रेणीविहीन',26000,867,null],
 ['primary-1','प्रा. शि. प्र.',48058,1602,'primary-1'],
 ['lower-secondary-3','नि. मा. शि. तृ.',38203,1273,'lower-secondary-3'],
 ['lower-secondary-2','नि. मा. शि. द्वि.',48058,1602,'lower-secondary-2'],
 ['primary-3','प्रा. शि. तृ.',36199,1206,'primary-3'],
 ['office-helper-b','का.स',30000,1000,null],
 ['secondary-2','मा. शि. द्वि.',53610,1787,'secondary-2'],
 ['ecd','ECD',25000,0,null],
 ['secondary-3','मा. शि. तृ.',48058,1602,'secondary-3'],
 ['lower-secondary-1','नि. मा. शि. प्र.',53610,1787,'lower-secondary-1'],
 ['manual','अन्य (Manual)',0,0,null],
 ['accountant','लेखापाल',26000,0,null]
].map(([id,label,base,grade,officialId])=>Object.freeze({id,label,basePaisa:base*100,gradePaisa:grade*100,officialId})));
export function referenceSalaryComparison(){
 return REFERENCE_SALARY_ROWS.map(row=>{
  const official=TEACHER_SCALE_2083.find(x=>x.id===row.officialId);
  return {...row,officialBasePaisa:official?.basePaisa??null,officialGradePaisa:official?.gradePaisa??null,
   state:!official?'school-decision-required':row.basePaisa===official.basePaisa&&row.gradePaisa===official.gradePaisa?'matches-existing-annex7':'difference-review-required',
   referenceOnly:true,automaticApplication:false,postingAuthorized:false};
 });
}
// Never resolve the two office-helper pay rows by label or whitespace.
export function referenceSalaryRowById(id){return REFERENCE_SALARY_ROWS.find(x=>x.id===id)??null;}
