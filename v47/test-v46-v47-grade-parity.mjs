import {v46SubjectColumns} from './v46-ledger-layout.mjs';
// Offline V46 ↔ V47 grade parity check (no Firebase, no writes).
// V46 side: the live V46 calculator (root iemis-ledger.js / iemis-entry.js, same
// blob as release/v46-live-marks-edit-loader) called the way V46 index.html calls it.
// V47 side: the V47 Grade Ledger / Grade Sheet projection used for shared Main
// Ledger saves (prepareConfiguredGradeReview), fed the same marks in V47 save format.
import assert from 'node:assert/strict';
import * as v46 from '../iemis-ledger.js';
import {iemisEntrySchema as v46Schema,iemisEntryValues as v46Values} from '../iemis-entry.js';
import {prepareConfiguredGradeReview} from './configured-grade-review.mjs';
import {prepareConfiguredMarksReview} from './configured-marks-review.mjs';

const schoolId='300160003',school={nameEnglish:'Parity Test School'};
const terms={'1st':'first','2nd':'second',final:'annual'};
let seed=20261220;const rnd=()=>((seed=(seed*1103515245+12345)%2147483648)/2147483648);
const pick=a=>a[Math.floor(rnd()*a.length)];
const SUBJECTS={
 low:[['Nepali',5],['English',5],['Mathematics',5],['Science & Technology',5],['Social Studies & Human Value Education',4],['Health Physical & Creative Art',4]],
 mid:[['Nepali',5],['English',5],['Mathematics',5],['Science & Technology',5],['Social Studies & Human Value Education',4],['Health Physical & Creative Art',4],['Computer Science',2]],
 sec:[['Nepali',4],['English',4],['Mathematics',5],['Science & Technology',5],['Social Studies',4],['Computer Science',4]],
};
const text=h=>h.replace(/<[^>]+>/g,'|').replace(/\|+/g,'|');
const rowsOf=body=>body.split('</tr>').filter(Boolean).map(r=>[...r.matchAll(/<td[^>]*>(.*?)<\/td>/g)].map(m=>m[1]));

function makeCase(classNo,term,n,{absent=true,electives=false}={}){
 const c=Number(classNo),primary=c<=5;
 const ELECT=[['Opt. I Mathematics',4],['Opt. I Accountancy',4],['Opt. II Computer Science',4],['Opt. II Environment Science',4]];
 const list=c<=5?SUBJECTS.low:c<=8?SUBJECTS.mid:electives?[...SUBJECTS.sec.filter(([n])=>n!=='Computer Science'),...ELECT]:SUBJECTS.sec;
 const subjects=list.map(([name,creditHour],i)=>({id:'sub'+i,name,creditHour,schoolId,class:classNo,active:true}));
 const students=Array.from({length:n},(_,i)=>({id:'st'+String(i+1).padStart(3,'0'),schoolId,class:classNo,active:true,name:'Student '+(i+1),nameEnglish:'Student '+(i+1),symbolNo:String(1000+i)}));
 if(electives)students.forEach((st,i)=>{st.optionalSubject1=i%3===0?'Opt. I Accountancy':'Opt. I Mathematics';st.optionalSubject2=i%2===0?'Opt. II Computer Science':'Opt. II Environment Science';});
 const enrolled=(st,sub)=>{const slot=/opt\.\s*ii\b/i.test(sub.name)?'optionalSubject2':/opt\.\s*i\b/i.test(sub.name)?'optionalSubject1':null;return !slot||st[slot]===sub.name;};
 const bySubject=new Map(),records=[];
 for(const sub of subjects){
  const schema=v46Schema(classNo,terms[term],sub.name);
  const count=primary?pick([8,10,12,15]):0;
  const editable=schema.filter(x=>!x.readonly);
  const components=editable.map(x=>({key:x.key,name:x.name,fullMarks:primary?(x.key==='count'?count:count*4):x.max}));
  const entries=[];
  for(const st of students){
   if(!enrolled(st,sub))continue;
   if(absent&&!primary&&rnd()<0.04){
    entries.push({studentId:st.id,isAbsent:true,values:null,totalObtained:0});
    records.push({...v46Values(schema,{values:{},isAbsent:true,incompatible:false}),schoolId,class:classNo,term,examId:term,studentId:st.id,subjectId:sub.id,subject:sub.name});
    continue;
   }
   const values={};
   for(const comp of components){
    if(primary&&comp.key==='count'){values.count=count;continue;}
    const max=comp.fullMarks;
    // Spread across all grade bands, with edges (0, exact max, NG boundary).
    const r=rnd();values[comp.key]=r<0.01?0:r<0.08?max:r<0.11?Math.round(max*0.35*2)/2:Math.round((0.4+rnd()*0.6)*max*2)/2;
    if(primary)values[comp.key]=Math.round(values[comp.key]);
   }
   const total=Object.values(values).reduce((a,b)=>a+b,0);
   entries.push({studentId:st.id,isAbsent:false,values,totalObtained:total});
   const v46Input=primary?{count:values.count,obtained:values.obtained}:values;
   records.push({...v46Values(schema,{values:v46Input,isAbsent:false,incompatible:false}),schoolId,class:classNo,term,examId:term,studentId:st.id,subjectId:sub.id,subject:sub.name});
  }
  bySubject.set(sub.id,{components,entries});
 }
 return {classNo,term,subjects,students,bySubject,records,primary,enrolled};
}

function v46Ledger(k,mode){
 // Same call shape as V46 index.html (activeLedgerMode, academicYear 2083, creditFor from settings).
 return v46.iemisLedger({mode,classNo:Number(k.classNo),annual:k.term==='final',academicYear:'2083',term:terms[k.term],
  subjects:k.subjects.map(s=>s.name),students:k.students,records:k.records,examId:k.term,schoolName:school.nameEnglish,schoolCode:schoolId,
  creditFor:name=>k.subjects.find(s=>v46.iemisSubjectKey(s.name)===v46.iemisSubjectKey(name)).creditHour,
  label:s=>v46.iemisDisplaySubject(s),componentsFor:name=>v46Schema(k.classNo,terms[k.term],name),
  // V46 index.html: optional subject applies only to the student's own optionalSubject1/2 choice.
  applicable:(st,name)=>k.enrolled(st,k.subjects.find(s=>v46.iemisSubjectKey(s.name)===v46.iemisSubjectKey(name)))});
}

let checked=0,gpaChecked=0,markChecked=0,nonNullGpa=0;const findings=[];
const cases=[['3','1st'],['5','final'],['6','1st'],['7','2nd'],['8','final'],['9','1st'],['9','2nd'],['10','final'],['10','1st']];
const runs=[...cases.flatMap(([c,t])=>[[c,t,false,false],[c,t,true,false]]),['9','1st',false,true],['9','2nd',true,true],['10','final',false,true],['10','final',true,true]];
for(const [classNo,term,absent,electives] of runs){
 {
  const k=makeCase(classNo,term,40,{absent,electives});
  const label=`Class ${classNo} ${term}${absent?' (with absents)':''}${electives?' (optional subjects)':''}`;
  const g47=prepareConfiguredGradeReview({schoolId,school,classNo,term,students:k.students,subjects:k.subjects,bySubject:k.bySubject});
  const g46=v46Ledger(k,'grade');
  // 1) Per-student subject grades and GPA: V46 ledger cells vs V47 computed rows.
  const rows46=rowsOf(g46.body);
  assert.equal(rows46.length,k.students.length,label+' V46 row count');
  const gpaCol=rows=>rows.map(r=>r[r.length-1]);
  const v46Gpa=gpaCol(rows46);
  const v47Gpa=g47.summary.rows.map(r=>r.gpa===null?'—':r.gpa.toFixed(2));
  v47Gpa.forEach((g,i)=>{gpaChecked++;if(g!==v46Gpa[i])findings.push(`${label}: ${k.students[i].id} GPA V46=${v46Gpa[i]} V47=${g}`)});
  // 2) Rendered Grade Ledger: identical when V47 uses the V46 renderer (complete canonical class).
  const sameRenderer=!g47.ledger.head.startsWith('<tr><th>S.No.</th><th>Student Name</th>');
  // V47 names a student by S.N., name and roll or symbol number; the marks and grades beside them stay V46's.
  const slim=(head,rows)=>text(head).includes('School Name')?rows.map(r=>[r[0],r[3],r[7],...r.slice(8)]):rows,subjectHead=h=>text(h).replace(/^.*?Symbol (?:Number|No\.)\s*/,'');
  if(sameRenderer&&subjectHead(g47.ledger.head).replace(/Opt\.\s*I+:?\s*/g,'')!==subjectHead(g46.head).replace(/Opt(ional)?\.?\s*I+:?\s*/g,''))findings.push(label+': ledger header differs\n V46 '+text(g46.head)+'\n V47 '+text(g47.ledger.head));
  if(sameRenderer){
   const r47=slim(g47.ledger.head,rowsOf(g47.ledger.body)),want46=slim(g46.head,rows46);
   r47.forEach((r,i)=>{if(JSON.stringify(r)!==JSON.stringify(want46[i]))findings.push(`${label}: ledger row ${i+1} differs\n V46 ${want46[i].join(',')}\n V47 ${r.join(',')}`)});
  }else{
   // V47 custom ledger (absents/missing): compare the letter grade per subject and GPA.
   const r47=rowsOf(g47.ledger.body);
   r47.forEach((r,i)=>{
    const st=k.students[i];
    k.subjects.forEach((sub,j)=>{
     const rec=k.records.find(x=>x.studentId===st.id&&x.subjectId===sub.id);
     if(!rec){if(!['Missing','N/A','—',''].includes(r[2+j]))findings.push(`${label}: ${st.id} ${sub.name} not enrolled but shows ${r[2+j]}`);return;}
     const s=v46.iemisSummary(rec,{annual:term==='final',primary:k.primary});
     const want=rec.isAbsent?'Abs':(s.totalGrade?.grade??'Missing');
     if(r[2+j]!==want)findings.push(`${label}: ${st.id} ${sub.name} grade V46=${want} V47=${r[2+j]}`);
    });
   });
  }
  // 3) Grade Sheet uses the same per-row summary/GPA as the ledger.
  for(const st of k.students.slice(0,5)){
   const sheet=g47.printFor(st.id);
   if(sheet.ready===false)continue;
   const row=g47.summary.rows.find(r=>r.studentId===st.id);
   if(row.gpa!==null&&!text(sheet.html).includes(row.gpa.toFixed(2)))findings.push(`${label}: ${st.id} Grade Sheet does not show ledger GPA ${row.gpa.toFixed(2)}`);
  }
  // 4) Mark Ledger obtained totals.
  const m47=prepareConfiguredMarksReview({schoolId,classNo,term,students:k.students,subjects:k.subjects,bySubject:k.bySubject});
  const t47=m47.ledgerTableFor('number');
  k.students.forEach((st,i)=>{
   k.subjects.forEach((sub,j)=>{
    const rec=k.records.find(x=>x.studentId===st.id&&x.subjectId===sub.id);
    const s=rec?v46.iemisSummary(rec,{annual:term==='final',primary:k.primary}):null;
    // V46 IEMIS Markwise layout: 3 identity columns (S.N., name, roll or symbol), then one column per subject (Classes 1–5 and
    // Classes 6–10 First/Second Term) or IN (+TH in Final Term).
    const cols=v46SubjectColumns('number',classNo,term);
    cols.forEach((c,ci)=>{
     const at=t47.headers.indexOf(sub.name+' — '+c);assert.ok(at>=3,label+' Mark Ledger column '+sub.name+' '+c);
     const want=!rec?'N/A':rec.isAbsent?'Abs':c===''?s.obtained:c==='TH'?(s.theoryObtained??'—'):s.inObtained;
     const got=t47.rows[i][at];
     markChecked++;
     if(typeof want==='number'?Math.abs(got-want)>1e-9:got!==want)findings.push(`${label}: ${st.id} ${sub.name} Mark Ledger ${c||'obtained'} V46=${want} V47=${got}`);
    });
   });
  });
  nonNullGpa+=g47.summary.rows.filter(r=>r.gpa!==null).length;
  checked++;
  console.log(`${label}: V47 renderer ${sameRenderer?'= V46 renderer':'custom'}; ${k.students.length} students × ${k.subjects.length} subjects checked`);
 }
}
console.log(`Checked ${checked} class/term cases, ${gpaChecked} student GPAs (${nonNullGpa} with a GPA), ${markChecked} Mark Ledger subject totals.`);
assert.ok(nonNullGpa>200,'too few GPAs computed for a meaningful check');
if(findings.length){console.log('FINDINGS ('+findings.length+'):\n'+findings.slice(0,40).join('\n'));process.exitCode=1}
else console.log('PASS V46 ↔ V47 Grade Ledger, GPA and Grade Sheet parity');
