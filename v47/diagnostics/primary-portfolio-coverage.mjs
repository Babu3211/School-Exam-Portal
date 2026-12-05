// Aggregate only; same validated read models as the actual portfolio UI.
import {prepareObservationPortfolio,prepareIndicatorPortfolio} from '../primary-assessment-portfolio.mjs';
const grades=['1','2','3','4','5'];
export function summarizePrimaryPortfolio({schoolId,students,subjects,ordinary,indicators}){
 if(!Array.isArray(students)||students.length>300||!Array.isArray(subjects)||subjects.length>200||!Array.isArray(ordinary)||ordinary.length>1500||!Array.isArray(indicators)||indicators.length>500)throw Error('Audit bounds exceeded');
 const byStudent=new Map(students.map(s=>[s.id,s]));
 if(byStudent.size!==students.length||[...students,...subjects].some(s=>s.schoolId!==schoolId))throw Error('Unexpected roster/catalogue scope');
 const byClass=Object.fromEntries(grades.map(g=>[g,{activeStudents:students.filter(s=>s.class===g&&s.active!==false).length,ordinaryRecords:0,indicatorRecords:0,studentsWithValidEvidence:0,studentsWithNoEvidence:0,studentsWithReviewRequired:0}]));
 const seenEvidence=new Set(),review=new Set();
 const norm=s=>typeof s==='string'?s.normalize('NFC').trim().replace(/\s+/g,' ').toLowerCase():'';
 const run=(docs,kind)=>{
  const summary={records:docs.length,validCurrent:0,excludedHistorical:0,unmatchedStudent:0,inactiveOrOutsidePrimary:0,invalidPortfolioRecords:0,subjectLabelReview:0};
  const groups=new Map();
  for(const d of docs){
   const f=d.data();
   if(f?.schoolId!==schoolId||f.academicYear!=='2083')throw Error('Unexpected observation scope');
   const student=byStudent.get(f.studentId);
   if(!student){summary.unmatchedStudent++;continue}
   if(student.active===false||!grades.includes(student.class)||kind==='indicator'&&!['1','2','3'].includes(student.class)){summary.inactiveOrOutsidePrimary++;continue}
   const group=groups.get(student.id)??[];group.push(d);groups.set(student.id,group);
  }
  for(const [id,records] of groups){
   const student=byStudent.get(id),grade=student.class;
   try{
    const result=(kind==='ordinary'?prepareObservationPortfolio:prepareIndicatorPortfolio)({schoolId,grade,student,docs:records});
    summary.validCurrent+=result.rows.length;summary.excludedHistorical+=result.historical;
    byClass[grade][kind==='ordinary'?'ordinaryRecords':'indicatorRecords']+=result.rows.length;
    if(result.rows.length)seenEvidence.add(id);
    const names=new Set(subjects.filter(s=>s.class===grade&&s.active===true).map(s=>norm(s.name)));
    for(const row of result.rows)if(!names.has(norm(row.subject))){summary.subjectLabelReview++;review.add(id)}
   }catch{summary.invalidPortfolioRecords+=records.length;review.add(id)}
  }
  return summary;
 };
 const observation=run(ordinary,'ordinary'),indicator=run(indicators,'indicator');
 for(const s of students)if(grades.includes(s.class)&&s.active!==false){
  const c=byClass[s.class];
  if(seenEvidence.has(s.id))c.studentsWithValidEvidence++;
  else c.studentsWithNoEvidence++;
  if(review.has(s.id))c.studentsWithReviewRequired++;
 }
 return {schoolId,year:'2083',byClass,observation,indicator,readOnly:true,officialAssessmentApproved:false,sourceParityVerified:false};
}
