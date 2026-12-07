// Private upper secondary component-grade review. No guessed subject codes,
// enrollment completeness, credit splits, final grades, GPA or official sheet.
import {iemisGrade} from './iemis-ledger.js';
import {renderNebPrivateComponentSheet} from './neb-grade-sheet-review.mjs';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';
const eq=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const component=(c,key)=>c.key===key&&c.name.trim().toLowerCase()===key;
export function prepareNebPrivateGradeLedger({schoolId,classNo,term,school,students,subjects,registeredSubjects=subjects,bySubject,inventory}){
 if(!['11','12'].includes(classNo)||term!=='final'||inventory?.schoolId!==schoolId||inventory.classId!==classNo||inventory.registrationComplete!==false||inventory.gradeAuthorized!==false)throw Error('Upper secondary private Final assignment inventory required');
 prepareConfiguredMarksReview({schoolId,classNo,term,students,subjects,registeredSubjects,bySubject});
 const byId=new Map(subjects.map(s=>[s.id,s])),studentIds=students.map(s=>s.id);
 if(!Array.isArray(inventory.studentRows)||!eq(inventory.studentRows.map(r=>r.studentId),studentIds))throw Error('Assignment and Draft roster mismatch');
 const assigned=new Map(inventory.studentRows.map(r=>[r.studentId,r.subjectIds]));
 const allowed=new Set(registeredSubjects.filter(s=>s.active===true).map(s=>s.id));
 if(assigned.size!==students.length||[...assigned.values()].some(ids=>!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id))))throw Error('Invalid observed assignment list');
 const index=new Map();
 for(const sub of subjects){
  const snapshot=bySubject.get(sub.id),parts=snapshot.components;
  if(!Array.isArray(parts)||parts.length!==2)continue;
  const th=parts.find(c=>component(c,'theory')),int=parts.find(c=>component(c,'internal'));
  if(!th||!int||th.fullMarks<=0||int.fullMarks<=0)continue;
  index.set(sub.id,{th,int,entries:new Map(snapshot.entries.map(r=>[r.studentId,r]))});
 }
 const headers=['Student ID','Student Name','Subject','TH Marks','TH Full Marks','TH Grade','IN Marks','IN Full Marks','IN Grade','Minimum Review'];
 const rows=[];
 const records=[];
 for(const st of students){
  const name=String(st.nameEnglish??st.name??st.id);
  const ids=assigned.get(st.id);
  if(!ids.length){rows.push([st.id,name,'No assigned subjects','—','—','—','—','—','—','Registration incomplete']);continue;}
  for(const id of ids){
   const sub=byId.get(id)??registeredSubjects.find(s=>s.id===id),p=index.get(id),r=p?.entries.get(st.id);
   if(!p||!r){rows.push([st.id,name,sub.name,'—','—','—','—','—','—','Settings or Draft requires review']);continue;}
   if(r.isAbsent){rows.push([st.id,name,sub.name,'Abs',p.th.fullMarks,'—','Abs',p.int.fullMarks,'—','Absent']);continue;}
   const th=r.values[p.th.key],int=r.values[p.int.key],tg=iemisGrade(th/p.th.fullMarks*100),ig=iemisGrade(int/p.int.fullMarks*100);
   const minimum=tg.point!==null&&tg.point>=1.6&&ig.point!==null&&ig.point>=2;
   rows.push([st.id,name,sub.name,th,p.th.fullMarks,tg.grade,int,p.int.fullMarks,ig.grade,minimum?'D/C minimum met':'D/C minimum not met']);
   records.push({studentId:st.id,subjectId:id,minimum});
  }
 }
 const safeStudents=students.map(s=>Object.freeze({id:s.id,nameEnglish:String(s.nameEnglish??s.name??s.id)}));
 const sheetFor=studentId=>{const student=safeStudents.find(s=>s.id===studentId);if(!student)throw Error('Student outside private review');return renderNebPrivateComponentSheet({school,classNo,student,rows:rows.filter(r=>r[0]===studentId)});};
 return Object.freeze({schoolId,classNo,term,headers,rows,students:safeStudents,printFor:sheetFor,rosterCount:students.length,subjectCount:subjects.length,recordedCount:records.length,nebPrivateGradePreview:true,registrationComplete:false,officialGpa:null,previewOnly:true,writeAuthorized:false,publicationAllowed:false});
}
