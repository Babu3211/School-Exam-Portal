// CDC forms of Classes 1–5: columns per subject, newest record per stage, effective mark, totals.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildAssessmentWorksheet} from './primary-assessment-teacher-worksheet.mjs';
import {assessmentThemeReference,subjectsForGrade} from './primary-assessment-reference.mjs';
import {assessmentForm,subjectSummaryPage,annualProgressPage,themeSlots,themeResult,neDigits} from './primary-assessment-cdc-form.mjs';
import {indexSubjectRecords,assessmentRecord,savedRecord} from './primary-assessment-records.mjs';
import {saveCanonicalCdcAssessment} from './primary-assessment-canonical-save.mjs';
const catalogue=JSON.parse(readFileSync(new URL('./primary-assessment-reference-2083.json',import.meta.url),'utf8'));
const sid='33333333',student={id:'s1',name:'A <b>',roll:'7',section:''};
const make=(grade,key)=>buildAssessmentWorksheet({schoolId:sid,grade,subjectId:key,subjectName:key,key,roster:{students:[]},ref:assessmentThemeReference({catalogue,grade,subject:key})});
const columns={'1:nepali':8,'1:english':8,'1:mathematics':8,'2:mathematics':8,'3:serophero':10,'4:nepali':8,'4:english':8,'5:mathematics':8,'4:science':6,'4:socialstudies':8,'5:healthphysicalcreativeart':7};
let forms=0;
for(const grade of '12345')for(const [key] of subjectsForGrade(grade)){
 if(key==='hamrodhunibeshi')continue;
 const model=make(grade,key);
 model.themes.forEach((_,t)=>{
  const html=assessmentForm({school:{nameNepali:'श्री'},model,themeIndex:t,student,cell:()=>null});forms++;
  assert.ok(!/undefined|null|NaN|<b>/.test(html),grade+key+t);
  assert.equal(html.match(/<col style/g).length,columns[grade+':'+key]??html.match(/<col style/g).length);
  // Each printed row fills the table exactly, merged cells included.
  const width=html.match(/<col style/g).length,rows=[...html.split('<tbody>')[1].split('</tbody>')[0].matchAll(/<tr>(.*?)<\/tr>/g)];let open=[];
  for(const [,tr] of rows){const cells=[...tr.matchAll(/<td(?: rowspan="(\d+)")?/g)].map(m=>Number(m[1]??1));assert.equal(open.length+cells.length,width,grade+key+t);open=[...open,...cells].map(n=>n-1).filter(n=>n>0)}
  assert.equal(open.length,0);
 });
}
const math=make('1','mathematics'),doc=(value,stage,date,at,i=0,extra={})=>({...savedRecord({model:math,student,record:assessmentRecord({model:math,themeIndex:0,slotIndex:i,stage,value,date}),id:'r'+at,now:at}),...extra});
{
 const old=doc(2,'regular','2083-01-05',50);delete old.stage;
 const index=indexSubjectRecords(math,[old,doc(1,'regular','2083-01-02',10),doc(3,'regular','2083-01-01',20),doc(4,'support','2083-02-01',30),doc(1,'regular','2083-02-01',99,1,{level:9})]);
 assert.equal(index.cell('s1',0,0,'regular').v,3,'newest regular mark; one saved without a stage never replaces it');
 assert.equal(index.cell('s1',0,0,'support').v,4);assert.equal(index.cell('s1',0,1,'regular'),null);assert.equal(index.count('s1',0,0,'regular'),3);
 assert.equal(indexSubjectRecords(math,[old]).cell('s1',0,0,'regular').v,2,'a mark saved without a stage shows as regular');
 assert.equal(indexSubjectRecords(math,[{...doc(3,'regular','2083-01-01',1),subjectId:'v46-maths',subject:'गणित'}],new Set(['mathematics'])).cell('s1',0,0,'regular').v,3,'moved V46 record is matched by subject name');
 assert.deepEqual(themeResult(math,0,(i,s)=>index.cell('s1',0,i,s)),{sum:4,count:1,expected:themeSlots(math,0).length,complete:false,percentage:100});
}
{
 const full=v=>()=>(i,s)=>s==='regular'?{v}:null,html=subjectSummaryPage({school:{},model:math,student,cellOf:full(3)});
 assert.ok(html.includes(neDigits('75.00%'))&&html.includes('>A<'));
 assert.ok(!subjectSummaryPage({school:{},model:math,student,cellOf:()=>i=>i?null:{v:4}}).includes('>A*<'),'no grade before every outcome is marked');
 const annual=annualProgressPage({school:{},grade:'4',student,rows:[{label:'x',hours:5,sum:30,count:10,expected:10}],attendance:{present:10},operatingDays:40});
 assert.ok(annual.includes('B+ (3.2)')&&annual.includes(neDigits('25.00%')));
}
{
 // 3, then 4, then 3 again on one date: the third entry must be stored as its own record.
 const store=new Map(),api={doc:(_,...p)=>p.join('/'),serverTimestamp:()=>0,setDoc:async(ref,d)=>{if(store.has(ref))throw Error('exists');store.set(ref,d)},getDocFromServer:async ref=>({exists:()=>store.has(ref),data:()=>store.get(ref)})};
 const actor={uid:'u1',schoolId:sid,role:'teacher',active:true},save=(value,revision)=>saveCanonicalCdcAssessment({db:{},api,auth:{currentUser:{uid:'u1'}},actor,model:math,student:{...student,schoolId:sid,class:'1',active:true},records:[assessmentRecord({model:math,themeIndex:0,slotIndex:0,stage:'regular',value,date:'2083-01-01',revision})],assertCurrent(){}});
 await save(3,0);await save(4,1);assert.equal((await save(3,2)).saved[0].alreadySaved,false);assert.equal(store.size,3);assert.equal((await save(3,2)).saved[0].alreadySaved,true);
 assert.ok([...store.values()].every(d=>!('revision' in d)));
}
console.log('PASS CDC forms: '+forms+' theme forms, stages, totals, summary, annual and corrections');
