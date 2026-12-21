// Session-local comparison of independent school registration and credit evidence.
// Excel tab-separated paste only. Never treated as authenticated NEB registration.
import {compareNebRegistration} from './neb-enrollment-review.mjs';
import {reviewNebAnnualStudent} from './neb-upper-secondary-review.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
const safeId=s=>typeof s==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(s);
const parse=(text,header,max)=>{
 if(typeof text!=='string'||text.length>2000000)throw Error('Invalid Excel paste size');
 const lines=text.replace(/^\uFEFF/,'').trim().split(/\r?\n/);
 if(lines.length<2||lines.length>max+1||lines[0].split('\t').map(s=>s.trim()).join('\t')!==header.join('\t'))throw Error('Exact Excel header and row limit required: '+header.join(' / '));
 return lines.slice(1).map(line=>{const row=line.split('\t').map(s=>s.trim());if(row.length!==header.length||row.some(s=>!s))throw Error('Incomplete Excel row');return row;});
};
export const NEB_REGISTRATION_HEADER=['School ID','Class','Student ID','Subject ID','Credit Type'];
export const NEB_CREDIT_HEADER=['School ID','Class','Subject ID','TH Credit','IN Credit'];
export function compareNebCreditRegistration({schoolId,classId,inventory,subjects,bySubject,registrationText,creditText}){
 if(!['11','12'].includes(classId)||inventory?.schoolId!==schoolId||inventory.classId!==classId||inventory.gradeAuthorized!==false||!(bySubject instanceof Map))throw Error('Private annual review scope required');
 const catalog=new Map(subjects.filter(s=>s.active===true&&s.schoolId===schoolId&&s.class===classId).map(s=>[s.id,s]));
 const students=new Map(inventory.studentRows.map(r=>[r.studentId,[]])),extra=new Set(),seen=new Set();
 for(const [sid,cls,student,subject,type] of parse(registrationText,NEB_REGISTRATION_HEADER,15000)){
  const key=student+':'+subject;
  if(sid!==schoolId||cls!==classId||!safeId(student)||!safeId(subject)||!students.has(student)||!catalog.has(subject)||seen.has(key)||!['regular','extra'].includes(type))throw Error('Foreign, duplicate or invalid registration row');
  seen.add(key);students.get(student).push(subject);if(type==='extra')extra.add(student);
 }
 const registration={schoolId,classId,studentRows:[...students].map(([studentId,subjectIds])=>({studentId,subjectIds}))};
 // Missing enrollment blocks comparison and is not a passing/zero-grade student.
 if(registration.studentRows.some(r=>!r.subjectIds.length))throw Error('Independent registration missing one or more students');
 const match=compareNebRegistration(inventory,registration);
 if(!match.matches)return {...match,students:[],status:'Registration mismatch — candidate GPA blocked'};
 const credits=new Map();
 const decimal=s=>{if(!/^\d+(?:\.\d+)?$/.test(s))throw Error('Invalid numeric credit');const n=Number(s);if(!Number.isFinite(n)||n<=0||n>100)throw Error('Credit must be positive');return n;};
 for(const [sid,cls,id,th,inPart] of parse(creditText,NEB_CREDIT_HEADER,100)){
  if(sid!==schoolId||cls!==classId||!catalog.has(id)||credits.has(id))throw Error('Foreign or duplicate subject credit');
  const a=decimal(th),b=decimal(inPart),total=catalog.get(id).creditHour;
  if(typeof total!=='number'||!Number.isFinite(total)||Math.abs(a+b-total)>1e-8)throw Error('TH/IN credits must equal saved subject credit: '+id);
  credits.set(id,{a,b,total});
 }
 const assigned=new Set(registration.studentRows.flatMap(r=>r.subjectIds));
 if([...credits.keys()].some(id=>!assigned.has(id)))throw Error('Credit outside registered subjects');
 const detailRows=[];
 const draftEntries=new Map([...bySubject].map(([id,draft])=>[id,new Map(draft.entries.map(row=>[row.studentId,row]))]));
 const results=registration.studentRows.map(({studentId,subjectIds})=>{
  const unavailable=reason=>({studentId,creditHours:null,candidateGpa:null,reason});
  if(extra.has(studentId))return unavailable('Extra credit treatment requires separate review');
  const inputs=[];
  for(const id of subjectIds){
   const p=bySubject.get(id),c=credits.get(id);
   if(!p||!c)return unavailable('Missing verified Draft or explicit credit split');
   const th=p.components.find(x=>x.key==='theory'&&x.name.trim().toLowerCase()==='theory'),ip=p.components.find(x=>x.key==='internal'&&x.name.trim().toLowerCase()==='internal');
   if(p.components.length!==2||!th||!ip||th.fullMarks<=0||ip.fullMarks<=0)return unavailable('Theory/Internal settings require review');
   const row=draftEntries.get(id)?.get(studentId);
   if(!row||row.isAbsent)return unavailable('Absent or missing marks');
   inputs.push({classId,subjectId:id,creditHour:c.total,theory:{fullMarks:th.fullMarks,creditHour:c.a,obtained:row.values.theory},internal:{fullMarks:ip.fullMarks,creditHour:c.b,obtained:row.values.internal}});
  }
  const r=reviewNebAnnualStudent({classId,expectedSubjectIds:subjectIds,subjects:inputs});
  for(const subject of r.subjects){
   const th=subject.theory,ip=subject.internal;
   detailRows.push([studentId,subject.subjectId,catalog.get(subject.subjectId).name,th.creditHour,th.grade,th.point??'—',ip.creditHour,ip.grade,ip.point??'—',subject.creditHour,subject.weightedPoint??'—',subject.meetsMinimum?'D/C minimum met':'D/C minimum not met']);
  }
  return {studentId,creditHours:r.creditHours,candidateGpa:r.candidateGpa,reason:r.meetsMinimum?'Unapproved weighted candidate — registration not authenticated':'Annual D/C minimum not met'};
 });
 const detailHeaders=['Student ID','Subject ID','Subject','TH Credit','TH Grade','TH Point','IN Credit','IN Grade','IN Point','Total Credit','Weighted Point (unrounded candidate)','Review'];
 const reviewExcel=()=>{
  const rows=results.map(r=>['PRIVATE NEB GPA REVIEW — NOT OFFICIAL',schoolId,classId,r.studentId,r.creditHours??'—',r.candidateGpa??'—',r.reason]);
  return excelWorkbook(['Notice','School ID','Class','Student ID','Credit Hours','Candidate GPA (unrounded)','Review'],rows,{sheetName:'NEB GPA private review'});
 };
 const detailExcel=()=>excelWorkbook(['Notice','School ID','Class',...detailHeaders],detailRows.map(r=>['PRIVATE NEB GPA REVIEW — NOT OFFICIAL',schoolId,classId,...r]),{sheetName:'NEB component credit review'});
 return {...match,students:results,detailHeaders,detailRows,reviewExcel,detailExcel,status:'Registration lists match; independent authenticity not established. Candidate only.',officialGpa:null,publicationAllowed:false};
}
