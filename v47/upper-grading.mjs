// Classes 11 and 12 (National Examinations Board way): Theory and Internal/Practical are graded
// separately. A student needs 35% in Theory (D) and 40% in Internal/Practical (C); below that the
// subject is NG and no GPA is given. GPA weighs each part by its share of the credit hours.
// Letter Grading Directive bands are the ones already used for the other classes.
import {iemisGrade,iemisFinalGrade} from './iemis-ledger.js';
export const THEORY_MIN=35,INTERNAL_MIN=40;
export const isTheoryPart=name=>/^\s*TH\b|theor|सैद्धान्तिक|सिद्धान्त|लिखित/iu.test(String(name??''));
const NG=()=>({grade:'NG',point:null,remark:'Not Graded'});
const part=(list,values)=>{
 const full=list.reduce((n,c)=>n+c.fullMarks,0);if(!full)return {full:0,obtained:null,grade:null,percent:null};
 const obtained=Number(list.reduce((n,c)=>n+values[c.key],0).toFixed(6)),percent=Math.min(100,obtained/full*100);
 return {full,obtained,percent,grade:iemisGrade(percent)};
};
export function upperSummary(components,row){
 const th=components.filter(c=>isTheoryPart(c.name)),inn=components.filter(c=>!isTheoryPart(c.name));
 const full=components.reduce((n,c)=>n+c.fullMarks,0),fulls={full,inFull:inn.reduce((n,c)=>n+c.fullMarks,0),theoryFull:th.reduce((n,c)=>n+c.fullMarks,0)};
 const none={obtained:null,totalGrade:null,inObtained:null,inGrade:null,theoryObtained:null,theoryGrade:null,effectivePoint:null};
 if(!row)return {absent:false,complete:false,...fulls,...none,missing:true,upper:true};
 // As in the other classes, an absent subject is complete as a record but gives no grade.
 if(row.isAbsent)return {absent:true,complete:false,...fulls,...none,upper:true};
 const t=part(th,row.values),i=part(inn,row.values);
 const pass=(!t.full||t.percent>=THEORY_MIN)&&(!i.full||i.percent>=INTERNAL_MIN);
 const effectivePoint=pass?(t.full*(t.grade?.point??0)+i.full*(i.grade?.point??0))/full:null;
 return {absent:false,complete:true,...fulls,obtained:Number(((t.obtained??0)+(i.obtained??0)).toFixed(6)),effectivePoint,totalGrade:pass?iemisFinalGrade(effectivePoint):NG(),
  inObtained:i.obtained,inGrade:i.grade,theoryObtained:t.obtained,theoryGrade:t.grade,upper:true};
}
export function upperGpa(results){
 let sum=0,credits=0;
 for(const {summary:s,creditHour:c} of results){
  if(!s?.complete||!Number.isFinite(s.effectivePoint)||!Number.isFinite(c)||c<=0)return null;
  sum+=c*s.effectivePoint;credits+=c;
 }
 return credits?sum/credits:null;
}
