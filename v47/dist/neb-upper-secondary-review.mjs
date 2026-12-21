// Read-only Grade 11/12 annual review candidate. CDC 2083 sections 5, 6
// and schedule 1; NEB credit-weighted grading reference. Do not issue an
// official grade sheet or infer subject codes, credit splits or enrollment.
import {iemisGrade} from './iemis-ledger.js';
const id=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const finite=(v,min,max)=>typeof v==='number'&&Number.isFinite(v)&&v>=min&&v<=max;
function part(value,label){
 if(!value||!finite(value.fullMarks,Number.MIN_VALUE,100000)||!finite(value.creditHour,Number.MIN_VALUE,100))throw Error('Verified '+label+' maxima and credit required');
 if(value.obtained===null)return {fullMarks:value.fullMarks,creditHour:value.creditHour,obtained:null,grade:null,point:null,status:'missing'};
 if(!finite(value.obtained,0,value.fullMarks))throw Error('Invalid '+label+' obtained marks');
 const grade=iemisGrade(value.obtained/value.fullMarks*100);
 return {fullMarks:value.fullMarks,creditHour:value.creditHour,obtained:value.obtained,...grade,status:'recorded'};
}
export function reviewNebAnnualSubject({classId,subjectId,creditHour,theory,internal,isAbsent=false}){
 if(!['11','12'].includes(classId)||!id(subjectId)||!finite(creditHour,Number.MIN_VALUE,100)||typeof isAbsent!=='boolean')throw Error('Verified Grade 11/12 subject and credit required');
 const th=part(theory,'Theory'),inPart=part(internal,'Internal');
 if(Math.abs(th.creditHour+inPart.creditHour-creditHour)>1e-8)throw Error('Subject credit does not match verified credit split');
 if(isAbsent&&(th.obtained!==null||inPart.obtained!==null))throw Error('Absent subject cannot carry marks');
 const complete=!isAbsent&&th.status==='recorded'&&inPart.status==='recorded';
 // The certificate rule explicitly requires D in Theory and C in Internal
 // for grade 12. Apply the same conservative review screen in grade 11,
 // without claiming school promotion or certification authority.
 const meetsMinimum=complete&&th.point!==null&&th.point>=1.6&&inPart.point!==null&&inPart.point>=2;
 const weightedPoint=meetsMinimum?(th.point*th.creditHour+inPart.point*inPart.creditHour)/creditHour:null;
 return Object.freeze({classId,subjectId,creditHour,theory:Object.freeze(th),internal:Object.freeze(inPart),complete,meetsMinimum,weightedPoint,
  status:isAbsent?'absent':!complete?'incomplete':meetsMinimum?'reviewed':'minimum-not-met',
  finalGrade:null,certificateAuthorized:false,previewOnly:true,publicationAllowed:false});
}
export function reviewNebAnnualStudent({classId,expectedSubjectIds,subjects}){
 if(!['11','12'].includes(classId)||!Array.isArray(expectedSubjectIds)||!expectedSubjectIds.length||!expectedSubjectIds.every(id)||new Set(expectedSubjectIds).size!==expectedSubjectIds.length||!Array.isArray(subjects)||subjects.length!==expectedSubjectIds.length)throw Error('Exact independently verified student subject roster required');
 const expected=new Set(expectedSubjectIds),seen=new Set(),rows=[];
 for(const input of subjects){
  if(!input||!expected.has(input.subjectId)||seen.has(input.subjectId)||input.classId!==classId)throw Error('Unexpected or duplicate enrolled subject');
  seen.add(input.subjectId);rows.push(reviewNebAnnualSubject(input));
 }
 const creditHours=rows.reduce((s,r)=>s+r.creditHour,0);
 const complete=rows.every(r=>r.complete),meetsMinimum=complete&&rows.every(r=>r.meetsMinimum);
 const candidateGpa=meetsMinimum?rows.reduce((s,r)=>s+r.weightedPoint*r.creditHour,0)/creditHours:null;
 return Object.freeze({classId,subjects:Object.freeze(rows),creditHours,complete,meetsMinimum,candidateGpa,
  officialGpa:null,certificateAuthorized:false,previewOnly:true,publicationAllowed:false});
}
