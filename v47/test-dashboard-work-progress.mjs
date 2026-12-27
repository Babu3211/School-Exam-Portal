import assert from 'node:assert/strict';
import {readLedgerProgress,summarizeDashboardWork} from './dashboard-work-progress.mjs';
const schoolId='12345678',date='2026-11-29',base={schoolId,classId:'6',term:'1st',date,manifests:[{schoolId,classId:'6',ids:['p1','p2']}],subjects:[{schoolId,id:'math',class:'6',name:'Math',active:true}],marks:[],drafts:[],settings:[],attendance:[]};
let r=summarizeDashboardWork(base);
assert.equal(r.markRows[0].state,'pending');assert.equal(r.attendanceRows.find(x=>x.label==='Class 6').state,'pending');
const attendance=['p1','p2'].map(studentId=>({schoolId,studentId,class:'6',date,present:true}));
r=summarizeDashboardWork({...base,attendance});assert.equal(r.attendanceRows.find(x=>x.label==='Class 6').state,'complete');
r=summarizeDashboardWork({...base,attendance:[attendance[0]]});assert.equal(r.attendanceRows.find(x=>x.label==='Class 6').state,'pending');
r=summarizeDashboardWork({...base,attendance:[attendance[0],attendance[0]]});assert.equal(r.attendanceRows.find(x=>x.label==='Class 6').state,'unknown');
assert.throws(()=>summarizeDashboardWork({...base,attendance:[{...attendance[0],schoolId:'99999999'}]}),/scope/);
r=summarizeDashboardWork({...base,marks:[{schoolId,class:'6',subjectId:'math',term:'1st',academicYear:'2083',studentId:'p1',examId:'old'}]});assert.equal(r.markRows[0].state,'unknown');
console.log('PASS dashboard progress: no marks publication claim, attendance roster completeness, cross-school refusal');

const cfg={id:'6_math_1st',settingsId:'6_math_1st',schoolId,classId:'6',subjectId:'math',examId:'1st',active:true,components:[{key:'th',name:'Theory',fullMarks:50}]};
const ledgerDoc={schoolId,classId:'6',subjectId:'math',examId:'1st',draft:{entries:{p1:{total:20}}}},paths=[];
const args={...base,settings:[cfg],assertSession:()=>{},readDocument:async path=>{paths.push(path);return ledgerDoc}};
const evidence=await readLedgerProgress(args);
assert.deepEqual(paths,['schools/'+schoolId+'/spark_reviewed_class_saves/6_math_1st'],'one read per configured subject, no teacher drafts');
r=summarizeDashboardWork({...base,settings:[cfg],ledgerEvidence:evidence});
assert.deepEqual(r.markRows[0],{label:'Math',state:'complete',message:'Mark Ledger मा Save भयो'});
assert.doesNotMatch(JSON.stringify(evidence),/p1|20/);
assert.deepEqual(await readLedgerProgress({...args,readDocument:async()=>null}),{});
assert.deepEqual(await readLedgerProgress({...args,readDocument:async()=>({...ledgerDoc,schoolId:'99999999'})}),{});
console.log('PASS dashboard progress shows subjects saved in the Main Ledger; no marks returned, other school ignored');

{
 const {SCHOOL_CLASSES}=await import('./class-catalog.mjs');
 const manifests=SCHOOL_CLASSES.map(classId=>({schoolId,classId,ids:classId==='6'?['p1','p2','p3']:classId==='7'?['p4']:[]}));
 const records=[{...attendance[0],present:true},{...attendance[1],present:false},{schoolId,studentId:'p4',class:'7',date,present:true}];
 const result=summarizeDashboardWork({...base,manifests,attendance:records});
 assert.deepEqual(result.attendanceSummary,{students:4,present:2,absent:1,leave:0,pending:1,date,readOnly:true});
 assert.equal(summarizeDashboardWork({...base,manifests,attendance:[]}).attendanceSummary.pending,4);
 assert.equal(summarizeDashboardWork({...base,manifests,attendance:[...records,records[0]]}).attendanceSummary,null);
 assert.equal(summarizeDashboardWork({...base,manifests:manifests.slice(1),attendance:records}).attendanceSummary,null);
 assert.equal(summarizeDashboardWork({...base,manifests,attendance:[...records,{...records[0],class:'8'}]}).attendanceSummary,null);
 assert.equal(summarizeDashboardWork({...base,manifests,attendance:[...records,{...records[0],date:'2026-11-28'}]}).attendanceSummary,null);
 assert.equal(summarizeDashboardWork({...base,manifests:manifests.map(m=>m.classId==='8'?{...m,ids:['p1']}:m),attendance:records}).attendanceSummary,null);
 assert.doesNotMatch(JSON.stringify(result.attendanceSummary),/p1|p2|p3|p4/);
 console.log('PASS daily attendance summary: present, absent and not-entered distinct; incomplete or inconsistent inventory rejected; no additional reads');
}

{
 const {summarizeSavedResult}=await import('./dashboard-work-progress.mjs');
 const settings=[{...cfg,components:[{key:'th',name:'Theory',fullMarks:40},{key:'in',name:'Internal',fullMarks:10}]}];
 const entry=(studentId,th,inn,isAbsent=false)=>({studentId,isAbsent,values:{th,in:inn}});
 const run=(entries,classId='6')=>summarizeSavedResult({classId,term:'1st',subjects:base.subjects,settings,ids:['p1','p2'],saves:entries?{math:{draft:{entries}}}:{}});
 const result=run([entry('p1',30,5),{studentId:'p2',isAbsent:true,values:{}}]);
 assert.deepEqual(result,{records:2,included:1,excluded:1,obtained:35,full:50,percent:70,subjects:[{label:'Math',percent:70}],official:false});
 assert.deepEqual(run({p1:{isAbsent:false,values:{th:30,in:5}},p2:{isAbsent:true,values:{}}}),result,'a Teacher Save is a map by student');
 assert.equal(run([entry('p1',30,5),entry('left',40,10)]).percent,70,'a student who left is not counted');
 assert.equal(run(null),null,'nothing saved, no summary');
 assert.equal(run([entry('p1',99,5)]).percent,null,'marks above the full marks are not counted');
 assert.equal(summarizeSavedResult({classId:'5',term:'1st',subjects:base.subjects,settings:[{...settings[0],id:'5_math_1st'}],ids:['p1'],saves:{math:{draft:{entries:[entry('p1',30,5)]}}}}).included,0);
 console.log('PASS result totals from the Main Ledger only: absent, invalid and achievement entries excluded');
}

{
 const {SCHOOL_CLASSES}=await import('./class-catalog.mjs');
 const manifests=SCHOOL_CLASSES.map(classId=>({schoolId,classId,ids:classId==='6'?['p1','p2']:classId==='7'?['p4']:[]}));
 const batch={id:'legacy1',schoolId,date,className:'कक्षा ६',academicYear:'2083',attendanceType:'daily',students:[{studentId:'p1',studentName:'One',status:'present',remark:''},{studentId:'p2',studentName:'Two',status:'leave',remark:''}],totalStudents:2,presentCount:1,absentCount:0,leaveCount:1};
 const subject={...batch,id:'subject1',attendanceType:'subject',subject:'Math'};
 const single={schoolId,date,class:'7',studentId:'p4',present:false};
 const run=attendance=>summarizeDashboardWork({...base,manifests,attendance});
 assert.deepEqual(run([batch,subject,single]).attendanceSummary,{students:3,present:1,absent:1,leave:1,pending:0,date,readOnly:true});
 assert.equal(run([subject]).attendanceSummary.pending,3);
 assert.equal(run([batch,{...attendance[0]}]).attendanceSummary,null);
 assert.equal(run([{...batch,leaveCount:0}]).attendanceSummary,null);
 assert.equal(run([{...batch,academicYear:'2082'}]).attendanceSummary,null);
 assert.equal(run([{...batch,className:'unknown'}]).attendanceSummary,null);
 assert.equal(run([{...batch,students:[batch.students[0],{...batch.students[1],studentId:'foreign'}]}]).attendanceSummary,null);
 assert.equal(run([batch]).attendanceRows.find(r=>r.label==='Class 6').state,'complete');
 assert.doesNotMatch(JSON.stringify(run([batch]).attendanceSummary),/p1|p2|One|Two/);
 console.log('PASS mixed legacy and V47 daily attendance, subject exclusion, separate leave, overlap and malformed batches rejected');
}

// Third Term is an optional school term; First, Second and Final remain available.
import {readFileSync} from 'node:fs';
const dashboardHtml=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const progressTerm=dashboardHtml.split('<select id="progressTerm">')[1]?.split('</select>')[0]??'';
const progressOptions=[...progressTerm.matchAll(/<option value="([^"]+)">([^<]+)<\/option>/g)].map(m=>m[1]);
assert.match(progressTerm,/^<option value="" selected disabled hidden>Select Exam Type</,'no exam is chosen beforehand');
assert.deepEqual(progressOptions,['1st','2nd','3rd','final']);
for(const term of ['1st','2nd','3rd','final']) assert.doesNotThrow(()=>summarizeDashboardWork({...base,term}));
assert.throws(()=>summarizeDashboardWork({...base,term:'midterm'}),/Invalid scope/);
await assert.rejects(readLedgerProgress({schoolId,classId:'6',term:'midterm',subjects:[],settings:[],readDocument:async()=>null,assertSession:()=>{} }),/Invalid scope/);
console.log('PASS dashboard progress supports First, Second, optional Third and Final terms; invalid scopes refused');

{
 // The automatic Home load reads old marks only for subjects not yet in the Main Ledger.
 const {loadDashboardWork}=await import('./dashboard-work-progress.mjs');
 const subjects=[...base.subjects,{schoolId,id:'eng',class:'6',name:'English',active:true}],settings=[cfg,{...cfg,id:'6_eng_1st',settingsId:'6_eng_1st',subjectId:'eng'}];
 const old=['math','eng'].map(subjectId=>({id:'p1_'+subjectId,schoolId,class:'6',subjectId,term:'1st',academicYear:'2083',studentId:'p1',examId:'old'}));
 const load=async withResults=>{
  const reads=[];
  const result=await loadDashboardWork({schoolId,uid:'a',role:'school_admin',classId:'6',term:'1st',date,assertSession:()=>{},withResults,
   readDocument:async path=>path==='schools/'+schoolId?{id:schoolId,active:true,rosterManifestMode:'ready'}:path.includes('/members/')?{uid:'a',schoolId,role:'school_admin',active:true}:path.endsWith('/class_roster_manifests/6')?{schoolId,classId:'6',ids:['p1','p2']}:path.endsWith('/6_math_1st')?ledgerDoc:null,
   list:async(name,filters)=>{const rows=({subjects,settings,mark_settings:settings,marks:old}[name]??[]).filter(r=>filters.every(([k,v])=>r[k]===v));if(name==='marks')reads.push(rows.length);return rows}});
  return {result,reads};
 };
 const full=await load(true),auto=await load(false);
 assert.deepEqual(full.reads,[1]);assert.deepEqual(auto.reads,[1],'Main Ledger subject needs no old marks');
 assert.deepEqual(auto.result.markRows,full.result.markRows);assert.deepEqual(auto.result.attendanceRows,full.result.attendanceRows);
 assert.equal(auto.result.resultSummary,null);
 console.log('PASS Home load: same progress rows, old marks read only for subjects outside the Main Ledger');
}

{
 const html=(await import('node:fs')).readFileSync(new URL('./index.html',import.meta.url),'utf8');
 const picker=html.match(/<select id="progressClass">.*?<\/select>/s)[0];
 assert.deepEqual([...picker.matchAll(/value="(\d+)"/g)].map(m=>m[1]),Array.from({length:12},(_,i)=>String(i+1)));
 const upper=summarizeDashboardWork({...base,classId:'12',manifests:[{schoolId,classId:'12',ids:['p1']}],subjects:[{schoolId,id:'phy',class:'12',name:'Physics',active:true}],ledgerEvidence:{phy:{saved:true}}});
 assert.equal(upper.markRows[0].state,'complete');
 console.log('PASS Home progress offers Classes 1 to 12');
}
