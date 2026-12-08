// Private upper secondary component-grade review. No guessed subject codes,
// enrollment completeness, credit splits, final grades, GPA or official sheet.
import {iemisGrade} from './iemis-ledger.js';
import {renderNebPrivateComponentSheet} from './neb-grade-sheet-review.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {compareNebCreditRegistration} from './neb-credit-registration-review.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
const eq=(a,b)=>JSON.stringify([...a].sort())===JSON.stringify([...b].sort());
const component=(c,key)=>c.key===key&&c.name.trim().toLowerCase()===key;
export function prepareNebPrivateGradeLedger({schoolId,classNo,term,school,students,subjects,registeredSubjects=subjects,bySubject,inventory}){
 if(!['11','12'].includes(classNo)||!['1st','2nd','3rd','final'].includes(term)||inventory?.schoolId!==schoolId||inventory.classId!==classNo||inventory.registrationComplete!==false||inventory.gradeAuthorized!==false)throw Error('Upper secondary private Term assignment inventory required');
 if(!Array.isArray(subjects)||!(bySubject instanceof Map)||subjects.length!==bySubject.size||!Array.isArray(students)||!students.length||students.some(s=>s.schoolId!==schoolId||s.class!==classNo||s.active!==true)||new Set(students.map(s=>s.id)).size!==students.length)throw Error('Invalid private Draft inventory');

 const byId=new Map(subjects.map(s=>[s.id,s])),studentIds=students.map(s=>s.id);
 if(!Array.isArray(inventory.studentRows)||!eq(inventory.studentRows.map(r=>r.studentId),studentIds))throw Error('Assignment and Draft roster mismatch');
 const assigned=new Map(inventory.studentRows.map(r=>[r.studentId,r.subjectIds]));
 const allowed=new Set(registeredSubjects.filter(s=>s.active===true).map(s=>s.id));
 if(assigned.size!==students.length||[...assigned.values()].some(ids=>!Array.isArray(ids)||new Set(ids).size!==ids.length||ids.some(id=>!allowed.has(id))))throw Error('Invalid observed assignment list');
 // Validate every stored record against either the independent explicit
 // subject roster or the historical complete-class roster. Never infer the
 // enrolled roster from a saved marks document. Missing drafts stay missing.
 if(!Array.isArray(registeredSubjects)||new Set(registeredSubjects.map(s=>s.id)).size!==registeredSubjects.length||registeredSubjects.some(s=>s.schoolId!==schoolId||s.class!==classNo||typeof s.active!=='boolean'||typeof s.name!=='string'||!s.name.trim())||new Set(subjects.map(s=>s.id)).size!==subjects.length)throw Error('Invalid NEB subject catalogue');
 for(const s of subjects){
  if(s.schoolId!==schoolId||s.class!==classNo||s.active!==true||!allowed.has(s.id))throw Error('Foreign or inactive NEB subject');
  const p=bySubject.get(s.id);if(!p||!Array.isArray(p.entries))throw Error('Missing subject Draft');
  const explicit=students.filter(st=>assigned.get(st.id).includes(s.id)).map(st=>st.id);
  const ids=p.entries.map(r=>r.studentId),expected=explicit.length&&eq(ids,explicit)?explicit:studentIds;
  if(!eq(ids,expected))throw Error('NEB Draft roster mismatch');
  const settings={schoolId,classId:classNo,subjectId:s.id,examId:term,active:true,components:p.components};
  const checked=inspectConfiguredClassMarks({...settings,settings,expectedStudentIds:expected,drafts:p.entries.map(r=>({studentId:r.studentId,isAbsent:r.isAbsent,values:r.isAbsent?undefined:r.values}))});
  if(!checked.complete)throw Error('Incomplete NEB subject Draft');
  const rows=new Map(checked.ready.map(r=>[r.studentId,r]));
  for(const r of p.entries){const v=rows.get(r.studentId);if(!v||typeof r.totalObtained!=='number'||!Number.isFinite(r.totalObtained)||Math.abs(r.totalObtained-v.totalObtained)>1e-7||r.isAbsent===true&&r.values!==null)throw Error('NEB Draft total mismatch');}
 }
 const annual=term==='final';
 const index=new Map();
 for(const sub of subjects){
  const snapshot=bySubject.get(sub.id),parts=snapshot.components;
  if(!annual){index.set(sub.id,{parts,entries:new Map(snapshot.entries.map(r=>[r.studentId,r]))});continue;}
  if(!Array.isArray(parts)||parts.length!==2)continue;
  const th=parts.find(c=>component(c,'theory')),int=parts.find(c=>component(c,'internal'));
  if(!th||!int||th.fullMarks<=0||int.fullMarks<=0)continue;
  index.set(sub.id,{th,int,entries:new Map(snapshot.entries.map(r=>[r.studentId,r]))});
 }
 const headers=annual?['Student ID','Student Name','Subject','TH Marks','TH Full Marks','TH Grade','IN Marks','IN Full Marks','IN Grade','Minimum Review']:['Student ID','Student Name','Subject','Assessment Components','Obtained','Full Marks','Percentage','Indicative Grade','Review Status'];
 const unavailable=(st,name,subject,status)=>[st.id,name,subject,...Array(annual?6:5).fill('—'),status];
 const rows=[];
 const records=[];
 for(const st of students){
  const name=String(st.nameEnglish??st.name??st.id);
  const ids=assigned.get(st.id);
  if(!ids.length){rows.push(unavailable(st,name,'No assigned subjects','Registration incomplete'));continue;}
  for(const id of ids){
   const sub=byId.get(id)??registeredSubjects.find(s=>s.id===id),p=index.get(id),r=p?.entries.get(st.id);
   if(!p||!r){rows.push(unavailable(st,name,sub.name,'Settings or Draft requires review'));continue;}
   if(!annual){
    const full=p.parts.reduce((sum,c)=>sum+c.fullMarks,0);
    if(!Number.isFinite(full)||full<=0)throw Error('Invalid terminal component total');
    const details=p.parts.map(c=>c.name+': '+(r.isAbsent?'Abs':r.values[c.key])+' / '+c.fullMarks).join('; ');
    if(r.isAbsent){rows.push([st.id,name,sub.name,details,'Abs',full,'—','—','Absent']);continue;}
    const pct=r.totalObtained/full*100,grade=iemisGrade(pct);
    if(!grade)throw Error('Invalid terminal percentage');
    rows.push([st.id,name,sub.name,details,r.totalObtained,full,Number(pct.toFixed(2)),grade.grade,'School term review only']);
    records.push({studentId:st.id,subjectId:id});continue;
   }
   if(r.isAbsent){rows.push([st.id,name,sub.name,'Abs',p.th.fullMarks,'—','Abs',p.int.fullMarks,'—','Absent']);continue;}
   const th=r.values[p.th.key],int=r.values[p.int.key],tg=iemisGrade(th/p.th.fullMarks*100),ig=iemisGrade(int/p.int.fullMarks*100);
   const minimum=tg.point!==null&&tg.point>=1.6&&ig.point!==null&&ig.point>=2;
   rows.push([st.id,name,sub.name,th,p.th.fullMarks,tg.grade,int,p.int.fullMarks,ig.grade,minimum?'D/C minimum met':'D/C minimum not met']);
   records.push({studentId:st.id,subjectId:id,minimum});
  }
 }
 const reviewCredits=annual?(registrationText,creditText)=>compareNebCreditRegistration({schoolId,classId:classNo,inventory,subjects:registeredSubjects,bySubject,registrationText,creditText}):null;
 const safeStudents=students.map(s=>Object.freeze({id:s.id,nameEnglish:String(s.nameEnglish??s.name??s.id)}));
 const sheetFor=studentId=>{const student=safeStudents.find(s=>s.id===studentId);if(!student)throw Error('Student outside private review');return renderNebPrivateComponentSheet({school,classNo,term,student,rows:rows.filter(r=>r[0]===studentId)});};
 // Marks-only projections use the very same verified assignments and Draft rows.
 // Missing and absent marks must never become zero in a total.
 const tableFor=(mode='grade')=>{
  if(mode==='grade')return {headers,rows};
  if(!['number','entry'].includes(mode))throw Error('Invalid NEB report mode');
  const base=['Student ID','Student Name','Subject'];
  if(mode==='entry')return annual?{headers:[...base,'TH Marks','TH Full Marks','IN Marks','IN Full Marks','Review Status'],rows:rows.map(r=>[...r.slice(0,5),r[6],r[7],r[9]])}:{headers:[...base,'Assessment Components','Obtained','Full Marks','Review Status'],rows:rows.map(r=>[...r.slice(0,6),r[8]])};
  return {headers:[...base,'Obtained','Full Marks','Review Status'],rows:rows.map(r=>{
   if(!annual)return [...r.slice(0,3),r[4],r[5],r[8]];
   const sum=(a,b)=>typeof a==='number'&&typeof b==='number'?a+b:'—';
   return [...r.slice(0,3),r[3]==='Abs'?'Abs':sum(r[3],r[6]),sum(r[4],r[7]),r[9]];
  })};
 };
 const reviewExcel=(mode='grade')=>{const table=tableFor(mode);return excelWorkbook(['Notice','School ID','Class','Term',...table.headers],table.rows.map(row=>['PRIVATE NEB REVIEW — NOT OFFICIAL',schoolId,classNo,term,...row]),{sheetName:'NEB private component review'});};
 return Object.freeze({schoolId,classNo,term,headers,rows,students:safeStudents,printFor:sheetFor,reviewCredits,reviewExcel,tableFor,rosterCount:students.length,subjectCount:subjects.length,recordedCount:records.length,nebPrivateGradePreview:true,registrationComplete:false,officialGpa:null,previewOnly:true,writeAuthorized:false,publicationAllowed:false});
}
