import assert from 'node:assert/strict';
import {loadSparkDraftReport} from './spark-draft-report.mjs';
const schoolId='12345678',uid='admin1',classNo='1',term='final',subjectId='math',id='1_math_final',base='schools/'+schoolId;
const actor={schoolId,uid,role:'school_admin',active:true};
const docs=new Map([
 [base,{id:schoolId,name:'Synthetic School',active:true}],
 [base+'/members/'+uid,actor],
 [base+'/students/s1',{schoolId,class:'1',name:'Test Student',active:true}],
 [base+'/subjects/math',{schoolId,class:'1',name:'Mathematics',active:true,creditHour:4,theoryFullMarks:0,practicalFullMarks:100}],
 [base+'/mark_settings/'+id,{id,schoolId,classId:classNo,subjectId,examId:term,active:true,components:[{key:'count',name:'No. of Learning Achievement',fullMarks:25},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:100}]}],
 [base+'/class_mark_drafts/'+id,{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:classNo,subjectId,examId:term,settingsId:id,rosterCount:1,revision:1,updatedBy:uid,updatedAt:'test',entries:[{studentId:'s1',isAbsent:false,values:{count:25,obtained:80},totalObtained:105}]}]
]);
const snap=p=>({id:p.split('/').at(-1),ref:{path:p},exists:()=>docs.has(p),data:()=>structuredClone(docs.get(p))});
const api={doc:(_db,...p)=>p.join('/'),collection:(_db,...p)=>p.join('/'),where:(...p)=>p,orderBy:(...p)=>p,limit:n=>n,startAfter:v=>v,query:(path,...conditions)=>({path,conditions}),
 getDocFromServer:async p=>snap(p),getDocsFromServer:async({path})=>({docs:[...docs.keys()].filter(p=>p.startsWith(path+'/')&&!p.slice(path.length+1).includes('/')).map(snap)}),
 runTransaction:async(_db,fn)=>fn({get:async p=>snap(p),set:()=>{throw Error('No writes')}})};
const args={db:{},api,auth:{currentUser:{uid}},actor,schoolId,classNo,term,assertCurrent:()=>{}};
await assert.rejects(loadSparkDraftReport({...args,actor:{...actor,role:'viewer'}}),/School Admin/);
await assert.rejects(loadSparkDraftReport({...args,term:'weekly',configuredGrade:true}),/IEMIS Grade preview/);
const original=docs.get(base+'/class_mark_drafts/'+id);docs.delete(base+'/class_mark_drafts/'+id);
await assert.rejects(loadSparkDraftReport(args),{code:'smss/report-draft-missing',message:/Missing settings or saved Draft/});
const configured=docs.get(base+'/mark_settings/'+id);docs.delete(base+'/mark_settings/'+id);
await assert.rejects(loadSparkDraftReport(args),{code:'smss/report-settings-missing'});
docs.set(base+'/mark_settings/'+id,configured);
docs.set(base+'/class_mark_drafts/'+id,{...original,rosterCount:2});
await assert.rejects(loadSparkDraftReport(args),/full class roster/);
docs.set(base+'/class_mark_drafts/'+id,original);
await assert.rejects(loadSparkDraftReport({...args,assertCurrent:()=>{throw Error('session changed')}}),/session changed/);
console.log('PASS Spark private Draft report denies Viewer, missing/incomplete Draft and stale session');

// Positive fixture and all grade groups / terms using actual V46 schema.
import {iemisEntrySchema} from './iemis-entry.js';
import {legacyGradePreviewExcel} from './legacy-grade-report-preview.mjs';
const first=await loadSparkDraftReport(args);
const reviewPath=base+'/class_mark_draft_reviews/'+id+'/revisions/r1';
await assert.rejects(loadSparkDraftReport({...args,requireReviewed:true}),/Missing or outdated private review/);
const sourceDraft=docs.get(base+'/class_mark_drafts/'+id);
const reviewRecord={format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:structuredClone(sourceDraft),components:docs.get(base+'/mark_settings/'+id).components,reviewedBy:uid,reviewedAt:'test'};
docs.set(reviewPath,reviewRecord);
const reviewed=await loadSparkDraftReport({...args,requireReviewed:true});
assert.equal(reviewed.privateReviewedPreview,true);assert.equal(reviewed.publicationAllowed,false);
assert.equal(reviewed.summary.rows[0].gpa,first.summary.rows[0].gpa);
assert.match(reviewed.printFor('s1').html,/NOT VALID FOR OFFICIAL USE/);
await assert.rejects(loadSparkDraftReport({...args,requireReviewed:true,actor:{...actor,role:'viewer'}}),/School Admin/);
const wrong=structuredClone(reviewRecord);wrong.draft.entries[0].totalObtained=999;docs.set(reviewPath,wrong);
await assert.rejects(loadSparkDraftReport({...args,requireReviewed:true}),/Missing or outdated private review/);
docs.set(reviewPath,reviewRecord);docs.set(base+'/class_mark_drafts/'+id,{...sourceDraft,revision:2});
await assert.rejects(loadSparkDraftReport({...args,requireReviewed:true}),/Missing or outdated private review/);

 // SDK-like Timestamp values differing by one nanosecond may round to the
 // same JS millisecond. Preserve the original objects in mocked snapshots.
 class ReportTimestamp {
  constructor(seconds,nanoseconds){this.seconds=seconds;this.nanoseconds=nanoseconds}
  toMillis(){return this.seconds*1000+this.nanoseconds/1e6}
 }
 const stampA=new ReportTimestamp(1800000000,1001),stampB=new ReportTimestamp(1800000000,1002);
 assert.equal(stampA.toMillis(),stampB.toMillis());
 const stampPath=base+'/class_mark_drafts/'+id,subjectPath=base+'/subjects/math';
 const originalSubject=docs.get(subjectPath);
 const timestampSnap=(p,stamp)=>{const s=snap(p);return {...s,data:()=>{const f=s.data();if(!f)return f;if(p===stampPath)f.updatedAt=stampA;if(p===reviewPath)f.draft.updatedAt=stamp;if(p===subjectPath)f.updatedAt=stampA;return f}}};
 const timestampApi=stamp=>({...api,
  getDocsFromServer:async q=>{const r=await api.getDocsFromServer(q);return {docs:r.docs.map(d=>timestampSnap(d.ref.path,stamp))}},
  runTransaction:async(_db,fn)=>fn({get:async p=>timestampSnap(p,stamp),set:()=>{throw Error('No writes')}})});
 docs.set(stampPath,sourceDraft);docs.set(reviewPath,reviewRecord);
 const exact=await loadSparkDraftReport({...args,api:timestampApi(stampA),requireReviewed:true});
 assert.equal(exact.privateReviewedPreview,true);
 await assert.rejects(loadSparkDraftReport({...args,api:timestampApi(stampB),requireReviewed:true}),/Missing or outdated private review/);
 // Same-millisecond changes in the authoritative subject catalogue must also
 // invalidate the report even when the verified marks themselves are unchanged.
 const race=timestampApi(stampA);
 race.runTransaction=async(_db,fn)=>fn({get:async p=>{
  const s=timestampSnap(p,stampA);
  return p===subjectPath?{...s,data:()=>({...s.data(),updatedAt:stampB})}:s;
 },set:()=>{throw Error('No writes')}});
 await assert.rejects(loadSparkDraftReport({...args,api:race,requireReviewed:true}),/Subject changed during report/);
 docs.set(subjectPath,originalSubject);
 console.log('PASS exact Firestore Timestamp comparison in actual private review and subject snapshot; no writes');

docs.set(base+'/class_mark_drafts/'+id,sourceDraft);docs.delete(reviewPath);
console.log('PASS reviewed Draft report: exact current snapshot required, old revision refused, identical IEMIS result and preview watermark');
assert.equal(first.draftPreview,true);assert.equal(first.summary.rows[0].gpa,3.6);
assert.equal(first.summary.rows[0].subjects[0].summary.obtained,80);
assert.equal(first.publicationAllowed,false);
for(const klass of ['1','2','3','4','5','6','7','8','9','10'])for(const exam of ['1st','2nd','final']){
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts)\//.test(k))docs.delete(k);
 for(const st of ['s1','s2'])docs.set(base+'/students/'+st,{schoolId,class:klass,name:'Student '+st,active:true});
 const subjects=Number(klass)<=5?[['math','Mathematics'],['english','English']]:[['math','Mathematics'],['computer','Computer Science']];
 for(const [sid,name] of subjects){
  docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name,active:true,creditHour:4});
  const key=klass+'_'+sid+'_'+exam;
  const components=Number(klass)<=5?[{key:'count',name:'No. of Learning Achievement',fullMarks:10},{key:'got',name:'Obtained Learning Achievement',fullMarks:40}]:
   iemisEntrySchema(klass,exam==='final'?'annual':exam==='1st'?'first':'second',name).filter(c=>!c.readonly).map((c,i)=>({key:'f'+i,name:c.name,fullMarks:c.max}));
  docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
  const values=Object.fromEntries(components.map(c=>[c.key,c.fullMarks]));
  docs.set(base+'/class_mark_drafts/'+key,{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:2,revision:1,updatedBy:uid,updatedAt:'test',
   entries:['s1','s2'].map(studentId=>({studentId,isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}))});
 }
 const result=await loadSparkDraftReport({...args,classNo:klass,term:exam});
 assert.equal(result.rosterCount,2);assert.equal(result.subjectCount,2);assert.equal(result.summary.complete,true);
 assert.equal(result.summary.rows[0].gpa,4);assert.match(result.ledger.body,/<td>4\.00<\/td><\/tr>/);
 assert.equal(result.previewOnly,true);assert.equal(result.publicationAllowed,false);
 for(const mode of ['grade','number','entry']){
  assert.match(result.ledgers[mode].body,/Student s1/);
  const bytes=new Uint8Array(await legacyGradePreviewExcel(result,mode).arrayBuffer());
  assert.deepEqual([...bytes.slice(0,2)],[80,75]);assert.match(new TextDecoder().decode(bytes),/NOT FOR OFFICIAL USE/);
 }
 const sheet=result.printFor('s1');
 assert.equal(sheet.ready,true);
 assert.match(sheet.html,/NOT VALID FOR OFFICIAL USE/);
 assert.ok(sheet.html.includes((klass==='9'&&exam==='1st'?'Grade Point Average = ':'GPA: ')+result.summary.rows[0].gpa.toFixed(2)));
 assert.ok(sheet.html.includes(exam==='final'?'@page{size:A4 portrait':'@page{size:A5 portrait'));
 assert.match(sheet.html,/background-repeat:repeat/);
}
console.log('PASS Spark Draft reports: 30 class/term combinations, two subjects, all ledgers and preview XLSX, GPA and watermark');

// A verified secondary Draft has an explicit absence row, unlike a missing row.
// The original V46 renderer must show Abs without awarding GPA to that student.
{
 const klass='9',exam='final',sid='computer',name='Computer Science',key=klass+'_'+sid+'_'+exam;
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts)\//.test(k))docs.delete(k);
 for(const st of ['s1','s2'])docs.set(base+'/students/'+st,{schoolId,class:klass,name:'Student '+st,active:true});
 docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name,active:true,creditHour:4});
 const components=iemisEntrySchema(klass,'annual',name).filter(c=>!c.readonly).map((c,i)=>({key:'f'+i,name:c.name,fullMarks:c.max}));
 const values=Object.fromEntries(components.map(c=>[c.key,c.fullMarks]));
 docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
 const original={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:2,revision:1,updatedBy:uid,updatedAt:'test',entries:[{studentId:'s1',isAbsent:true,values:null,totalObtained:0},{studentId:'s2',isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}]};
 const path=base+'/class_mark_drafts/'+key;docs.set(path,original);
 const r=await loadSparkDraftReport({...args,classNo:klass,term:exam});
 assert.equal(r.summary.rows[0].gpa,null);assert.equal(r.summary.rows[1].gpa,4);assert.match(r.ledger.body,/>Abs<\/td>/);
 assert.equal(r.printFor('s1').ready,false);assert.equal(r.printFor('s2').ready,true);
 const invalid=structuredClone(original);invalid.entries[0].values={f0:0};docs.set(path,invalid);
 await assert.rejects(loadSparkDraftReport({...args,classNo:klass,term:exam}));
}
console.log('PASS saved secondary Draft absence through school-scoped read-only report loader');

{
 const klass='12',exam='monthly',sid='custom',key=klass+'_'+sid+'_'+exam;
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts)\//.test(k))docs.delete(k);
 for(const st of ['s1','s2'])docs.set(base+'/students/'+st,{schoolId,class:klass,name:'Student '+st,active:true});
 docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name:'Custom Assessment',active:true});
 const components=[{key:'a',name:'Assessment',fullMarks:137.5},{key:'b',name:'Project',fullMarks:62.5}];
 docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
 const path=base+'/class_mark_drafts/'+key;
 const fixture={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:2,revision:1,updatedBy:uid,updatedAt:'test',entries:[{studentId:'s1',isAbsent:false,values:{a:100,b:50},totalObtained:150},{studentId:'s2',isAbsent:true,values:null,totalObtained:0}]};
 docs.set(path,fixture);
 const q={...args,classNo:klass,term:exam,configuredMarks:true};
 const report=await loadSparkDraftReport(q);
 assert.equal(report.configuredMarksPreview,true);assert.equal(report.publicationAllowed,false);
 assert.deepEqual(report.tableFor('number').rows[0],['s1','Student s1','Custom Assessment','Recorded',150,200,75]);
 assert.deepEqual(report.tableFor('number').rows[1].slice(-4),['Absent','—',200,'—']);
 assert.match(report.tableFor('entry').rows[0][7],/137.5/);
 assert.throws(()=>report.tableFor('grade'),/marks only/);
 assert.match(new TextDecoder().decode(await report.excelFor('entry').arrayBuffer()),/PRIVATE DRAFT — NOT FOR OFFICIAL USE/);
 await assert.rejects(loadSparkDraftReport({...q,actor:{...actor,role:'viewer'}}),/School Admin/);
 await assert.rejects(loadSparkDraftReport({...q,configuredMarks:false}),/IEMIS/);
 const bad=structuredClone(fixture);bad.entries[0].values.a=138;docs.set(path,bad);
 await assert.rejects(loadSparkDraftReport(q));docs.set(path,fixture);
}
console.log('PASS configured class Draft review custom maxima, Class 12 monthly, absence, Excel, invalid marks and role denial');

{
 const klass='9',exam='1st',sid='math',key=klass+'_'+sid+'_'+exam;
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts)\//.test(k))docs.delete(k);
 docs.set(base+'/students/s1',{schoolId,class:klass,name:'Student s1',active:true});
 docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name:'Mathematics',active:true,creditHour:5});
 const components=[{key:'a',name:'Participation',fullMarks:5},{key:'b',name:'Practical/Project',fullMarks:30},{key:'c',name:'First Term Examination',fullMarks:15}];
 docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
 docs.set(base+'/class_mark_drafts/'+key,{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:1,revision:1,updatedBy:uid,updatedAt:'test',entries:[{studentId:'s1',isAbsent:false,values:{a:4,b:24,c:12},totalObtained:40}]});
 const input={...args,classNo:klass,term:exam,configuredGrade:true};
 const result=await loadSparkDraftReport(input);
 assert.equal(result.configuredGradePreview,true);assert.equal(result.summary.rows[0].gpa,3.6);assert.match(result.printFor('s1').html,/40 \/ 50/);
 assert.equal(result.publicationAllowed,false);assert.equal(result.writeAuthorized,false);
 assert.match(await legacyGradePreviewExcel(result).text(),/NOT FOR OFFICIAL USE/);
 await assert.rejects(loadSparkDraftReport({...input,actor:{...actor,role:'viewer'}}),/School Admin/);
 await assert.rejects(loadSparkDraftReport({...input,configuredGrade:false}),/full marks/);
 console.log('PASS configured Grade source reads verified custom Settings and protects private Draft');
}


 // Regression matrix: read the school's actual saved component maxima,
 // not the fixed reference schema's numbers, across all verified secondary
 // grade groups. All fixtures synthetic; preserve V46 GPA weighting.
for(const klass of ['6','7','8','9','10'])for(const exam of ['1st','2nd','final','3rd']){
 for(const full of [5,25,50,75,100,125,200,250,500,1000,10000]){
  for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts)\//.test(k))docs.delete(k);
  docs.set(base+'/students/s1',{schoolId,class:klass,name:'Student s1',active:true});
  const examTerm={ '1st':'first','2nd':'second','3rd':'third',final:'annual'}[exam];
  const subjectSpecs=[['math','Mathematics',full],['computer','Computer Science',full*2]];
  for(const [sid,name,maximum] of subjectSpecs){
   docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name,active:true,creditHour:sid==='math'?4:5});
   const key=klass+'_'+sid+'_'+exam;
   const weights=exam==='final'?[1,1,1,2]:[1,2,2];
   const components=iemisEntrySchema(klass,examTerm,name).map((c,i)=>({key:'part'+i,name:c.name,fullMarks:maximum*weights[i]/5}));
   const values=Object.fromEntries(components.map(c=>[c.key,c.fullMarks*4/5]));
   docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
   docs.set(base+'/class_mark_drafts/'+key,{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:1,revision:1,updatedBy:uid,updatedAt:'test',entries:[{studentId:'s1',isAbsent:false,values,totalObtained:maximum*4/5}]});
  }
  const input={...args,classNo:klass,term:exam};
  const marks=await loadSparkDraftReport({...input,configuredMarks:true});
  for(const [sid,name,maximum] of subjectSpecs){
   const row=marks.tableFor('number').rows.find(r=>r[2]===name);
   assert.deepEqual(row.slice(-3),[maximum*4/5,maximum,80]);
  }
  // Third-term GPA is not certified by the existing V46 reference.
  // Check its dynamic marks only; never invent a new grade policy.
  if(exam!=='3rd'){
   const grade=await loadSparkDraftReport({...input,configuredGrade:true});
   assert.ok(Math.abs(grade.summary.rows[0].gpa-3.6)<1e-9);
   assert.match(grade.ledger.body,/<td>3\.60<\/td><\/tr>/);
   for(const [sid,name,maximum] of subjectSpecs){
    const summary=grade.summary.rows[0].subjects.find(r=>r.subjectId===sid).summary;
    assert.equal(summary.full,maximum);assert.equal(summary.obtained,maximum*4/5);assert.equal(summary.totalGrade.grade,'A');
    assert.ok(grade.printFor('s1').html.includes(String(maximum*4/5)+' / '+maximum));
   }
   assert.equal(grade.publicationAllowed,false);
  }
 }
}
console.log('PASS settings-driven marks matrix: 220 class/term/scale combinations, two subjects, 165 verified GPA/Grade Sheet combinations, no hard-coded full marks');

{
 const {selectConfiguredSubjects}=await import('./configured-subject-scope.mjs');
 const subjects=[{id:'math',schoolId,class:'7',name:'गणित',active:true},{id:'local',schoolId,class:'7',name:'Local custom subject',active:true},{id:'extra',schoolId,class:'7',name:'Extra registered subject',active:true}];
 const settings=['math','local'].map(subjectId=>({id:'7_'+subjectId+'_1st',schoolId,classId:'7',subjectId,examId:'1st',active:true,components:[{key:'one',name:'Project',fullMarks:125}]}));
 const input={schoolId,classId:'7',examId:'1st',subjects,settings};
 const result=selectConfiguredSubjects(input);assert.deepEqual(result.subjects.map(s=>s.id),['local','math']);assert.equal(result.unconfiguredCount,1);
 assert.deepEqual(result.registeredSubjects.map(s=>s.id),['extra','local','math']);
 assert.deepEqual(result.unconfiguredSubjects.map(s=>s.name),['Extra registered subject']);
 const empty=selectConfiguredSubjects({...input,settings:[]});assert.equal(empty.subjects.length,0);assert.equal(empty.registeredSubjects.length,3);assert.equal(empty.unconfiguredCount,3);
 const custom=selectConfiguredSubjects({...input,subjects:[...subjects,{id:'science',schoolId,class:'7',name:'Science',active:true},{id:'retired',schoolId,class:'7',name:'Environment Science',active:false}]});assert.ok(custom.registeredSubjects.some(s=>s.name==='Science'));assert.ok(!custom.registeredSubjects.some(s=>s.name==='Environment Science'));assert.equal(custom.subjects.some(s=>s.id==='science'),false);
 assert.deepEqual(selectConfiguredSubjects({...input,subjects:subjects.map(s=>s.id==='math'?{...s,name:'Mathematics'}:s)}).subjects.map(s=>s.id),['local','math']);
 assert.throws(()=>selectConfiguredSubjects({...input,settings:[...settings,settings[0]]}),/duplicate/);
 assert.throws(()=>selectConfiguredSubjects({...input,settings:[{...settings[0],schoolId:'99999999'}]}),/Foreign/);
 assert.throws(()=>selectConfiguredSubjects({...input,settings:[{...settings[0],examId:'2nd'}]}),/Foreign/);
 assert.throws(()=>selectConfiguredSubjects({...input,settings:[{...settings[0],subjectId:'unknown'}]}),/identity/);
 console.log('PASS settings-driven subject inventory: bilingual label changes preserve ID, custom subjects, no extra catalogue subject or cross-tenant/term settings');
}

{
 // Exercise actual shared report loaders, not only the inventory helper.
 const klass='7',exam='1st',sid='school_specific',key=klass+'_'+sid+'_'+exam;
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts)\//.test(k))docs.delete(k);
 docs.set(base+'/students/s1',{schoolId,class:klass,name:'Student s1',active:true});
 const subjectPath=base+'/subjects/'+sid;
 docs.set(subjectPath,{schoolId,class:klass,name:'स्थानीय विशेष विषय',active:true,creditHour:4});
 docs.set(base+'/subjects/unconfigured',{schoolId,class:klass,name:'Registered but not configured',active:true,creditHour:4});
 docs.set(base+'/subjects/inactive',{schoolId,class:klass,name:'Inactive subject',active:false,creditHour:4});
 const components=[{key:'a',name:'Participation',fullMarks:8},{key:'b',name:'Practical/Project',fullMarks:32},{key:'c',name:'First Term Examination',fullMarks:10}];
 const config={id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components};
 docs.set(base+'/mark_settings/'+key,config);
 docs.set(base+'/class_mark_drafts/'+key,{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:1,revision:1,updatedBy:uid,updatedAt:'test',entries:[{studentId:'s1',isAbsent:false,values:{a:6,b:26,c:8},totalObtained:40}]});
 const input={...args,classNo:klass,term:exam};
 for(const name of ['स्थानीय विशेष विषय','School-specific local subject']){
  docs.set(subjectPath,{...docs.get(subjectPath),name});
  const marks=await loadSparkDraftReport({...input,configuredMarks:true});
  assert.equal(marks.subjectCount,1);assert.equal(marks.unconfiguredSubjectCount,1);assert.equal(marks.settingsSubjectScope,true);
  assert.deepEqual(marks.tableFor('number').rows[0].slice(2),[name,'Recorded',40,50,80]);
  assert.match(marks.tableFor('entry').rows[0][7],/Participation \/ 8/);
  const selectedGrade=await loadSparkDraftReport({...input,configuredGrade:true});assert.equal(selectedGrade.subjectCount,1);assert.equal(selectedGrade.summary.rows[0].gpa,3.6);assert.doesNotMatch(selectedGrade.printFor('s1').html,/Registered but not configured/);
  await assert.rejects(loadSparkDraftReport(input),{code:'smss/report-settings-missing',missingSubjectCount:1});
  const extraPath=base+'/subjects/unconfigured',extra=docs.get(extraPath);
  docs.set(extraPath,{...extra,active:false});
  const grade=await loadSparkDraftReport({...input,configuredGrade:true});
  assert.equal(grade.subjectCount,1);assert.equal(grade.unconfiguredSubjectCount,0);assert.equal(grade.summary.rows[0].gpa,3.6);
  docs.set(extraPath,extra);
  assert.ok(grade.ledger.head.includes(name)||grade.ledger.body.includes(name));
  assert.ok(grade.printFor('s1').html.includes(name));
  assert.doesNotMatch(grade.printFor('s1').html,/Registered but not configured|Inactive subject/);
 }
 const baseApi={...api};let calls=0;
 const racingApi={...baseApi,getDocsFromServer:async q=>{
  const result=await baseApi.getDocsFromServer(q);
  if(q.path===base+'/mark_settings'&&++calls===1){
   // Firestore QueryDocumentSnapshot data is captured at query time. The
   // in-memory fixture's snap().data() otherwise reads the mutable Map.
   const frozen=result.docs.map(d=>{const captured=d.data();return {...d,data:()=>structuredClone(captured)}});
   docs.set(base+'/mark_settings/'+key,{...config,components:components.map((c,i)=>i===0?{...c,fullMarks:9}:c)});
   return {docs:frozen};
  }
  return result;
 }};
 await assert.rejects(loadSparkDraftReport({...input,configuredMarks:true,api:racingApi}),/Settings changed during report/);
 docs.set(base+'/mark_settings/'+key,config);
 console.log('PASS actual report loaders: bilingual custom subject, configured marks subset, unselected subjects excluded from configured GPA/Grade Sheet, inactive exclusion, settings mutation blocked');
}

 // The main configured ledger uses the V46-like horizontal student layout,
 // while the existing detailed audit remains available to existing callers.
 {
  const {prepareConfiguredMarksReview}=await import('./configured-marks-review.mjs');
  const klass='7',exam='1st';
  const roster=[{id:'a',schoolId,class:klass,active:true,nameEnglish:'Alpha'},{id:'b',schoolId,class:klass,active:true,nameEnglish:'Beta'}];
  const catalog=[{id:'math',schoolId,class:klass,active:true,name:'गणित'},{id:'local',schoolId,class:klass,active:true,name:'Local subject'}];
  const data=new Map(catalog.map((sub,i)=>[sub.id,{components:[{key:'x',name:'Project',fullMarks:50+i*25},{key:'y',name:'Test',fullMarks:25}],entries:[{studentId:'a',isAbsent:false,values:{x:40,y:20},totalObtained:60},{studentId:'b',isAbsent:true,values:null,totalObtained:0}]}]));
  const report=prepareConfiguredMarksReview({schoolId,classNo:klass,term:exam,students:roster,subjects:catalog,bySubject:data});
  const number=report.ledgerTableFor('number'),entry=report.ledgerTableFor('entry');
  assert.deepEqual(number.groups,[{label:'Student Details',span:3},{label:'गणित',span:2},{label:'Local subject',span:2}]);
  assert.deepEqual(number.rows,[[1,'a','Alpha',60,75,60,100],[2,'b','Beta','Abs',75,'Abs',100]]);
  assert.deepEqual(entry.rows,[[1,'Alpha','','','No',40,20,'No',40,20],[2,'Beta','','','Yes','—','—','Yes','—','—']]);
  assert.deepEqual(entry.headers.slice(0,4),['S.N','Student Name','Regd. No.','Symbol No.']);
  assert.ok(entry.headers.includes('गणित — Project (50)'));
  assert.ok(entry.headers.includes('Local subject — Project (75)'));
  assert.equal(report.tableFor('number').rows.length,4);
  assert.throws(()=>report.ledgerTableFor('grade'),/marks only/);
  assert.equal(report.publicationAllowed,false);
  const bytes=new Uint8Array(await report.ledgerExcelFor('entry').arrayBuffer());
  assert.deepEqual([...bytes.slice(0,2)],[80,75]);
  const content=new TextDecoder().decode(bytes);
  assert.match(content,/NOT FOR OFFICIAL USE/);
  assert.match(content,/गणित — Project \(50\)/);
  // A 30-subject, six-component class must not hit the old 100-column export cap.
  const wide=Array.from({length:30},(_,i)=>({id:'sub'+i,schoolId,class:klass,active:true,name:'Subject '+i}));
  const bySubject=new Map(wide.map(sub=>[sub.id,{components:Array.from({length:6},(_,i)=>({key:'part'+i,name:'Part '+i,fullMarks:10})),entries:roster.map(st=>({studentId:st.id,isAbsent:false,values:Object.fromEntries(Array.from({length:6},(_,i)=>['part'+i,5])),totalObtained:30}))}]));
  const wideReport=prepareConfiguredMarksReview({schoolId,classNo:klass,term:exam,students:roster,subjects:wide,bySubject});
  assert.equal(wideReport.ledgerTableFor('entry').headers.length,214);
  assert.equal(wideReport.ledgerTableFor('entry').rows.length,2);
  assert.ok((await wideReport.ledgerExcelFor('entry').arrayBuffer()).byteLength>0);
  console.log('PASS configured horizontal ledger and XLSX: bilingual subjects, configured maxima, absence, 30 subjects and six components');
 }

{
 const {prepareConfiguredMarksReview}=await import('./configured-marks-review.mjs');
 const klass='4',exam='1st';
 const students=[{id:'a',schoolId,class:klass,active:true,nameEnglish:'Alpha'},{id:'b',schoolId,class:klass,active:true,nameEnglish:'Beta'}];
 const subjects=[{id:'math',schoolId,class:klass,active:true,name:'गणित'}];
 const bySubject=new Map([['math',{components:[{key:'score',name:'Obtained Learning Achievement',fullMarks:100},{key:'count',name:'No. of Learning Achievement',fullMarks:25}],entries:[{studentId:'a',isAbsent:false,values:{count:10,score:32},totalObtained:42},{studentId:'b',isAbsent:true,values:null,totalObtained:0}]}]]);
 const r=prepareConfiguredMarksReview({schoolId,classNo:klass,term:exam,students,subjects,bySubject});
 assert.deepEqual(r.ledgerTableFor('entry').rows,[[1,'Alpha','','','No',10,40,32],[2,'Beta','','','Yes','—','—','—']]);
 assert.deepEqual(r.ledgerTableFor('number').rows,[[1,'a','Alpha',32,40],[2,'b','Beta','Abs','—']]);
 assert.ok(r.ledgerTableFor('entry').headers.includes('गणित — Full Marks (derived)'));
 console.log('PASS primary horizontal ledger preserves achievement count × 4 and does not invent absent scores');
}

 // Primary custom subject names and maxima are taken from school catalogue
 // and selected-term Settings; never restrict them to the V46 subject list.
 for(const klass of ['1','2','3','4','5'])for(const exam of ['1st','2nd','final']){
  for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts)\//.test(k))docs.delete(k);
  docs.set(base+'/students/s1',{schoolId,class:klass,name:'Student s1',active:true});
  const specs=[['custom_local','स्थानीय विशेष विषय',35],['custom_other','School Specific Subject',125]];
  for(const [sid,name,count] of specs){
   const key=klass+'_'+sid+'_'+exam;
   docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name,active:true,creditHour:4});
   const components=[{key:'la',name:'No. of Learning Achievement',fullMarks:count},{key:'score',name:'Obtained Learning Achievement',fullMarks:count*4}];
   docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
   docs.set(base+'/class_mark_drafts/'+key,{format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:1,revision:1,updatedBy:uid,updatedAt:'test',entries:[{studentId:'s1',isAbsent:false,values:{la:count,score:count*4},totalObtained:count*5}]});
  }
  docs.set(base+'/subjects/extra',{schoolId,class:klass,name:'Not configured',active:true,creditHour:4});
  const input={...args,classNo:klass,term:exam};
  for(const name of ['स्थानीय विशेष विषय','Custom Local Subject']){
   docs.set(base+'/subjects/custom_local',{...docs.get(base+'/subjects/custom_local'),name});
   const marks=await loadSparkDraftReport({...input,configuredMarks:true});
   assert.equal(marks.subjectCount,2);assert.equal(marks.unconfiguredSubjectCount,1);
   await assert.rejects(loadSparkDraftReport(input),{code:'smss/report-settings-missing',missingSubjectCount:1});
   const extraPath=base+'/subjects/extra',extra=docs.get(extraPath);
   docs.set(extraPath,{...extra,active:false});
   const legacyGrade=await loadSparkDraftReport(input);
   const grade=await loadSparkDraftReport({...input,configuredGrade:true});
   assert.equal(grade.configuredGradePreview,true);
   assert.equal(grade.summary.rows[0].gpa,legacyGrade.summary.rows[0].gpa);
   assert.equal(grade.subjectCount,2);assert.equal(grade.unconfiguredSubjectCount,0);assert.equal(grade.summary.rows[0].gpa,4);
   docs.set(extraPath,extra);
   for(const [sid,original,count] of specs){
    const title=sid==='custom_local'?name:original;
    assert.ok(marks.ledgerTableFor('entry').groups.some(g=>g.label===title));
    assert.ok(marks.ledgerTableFor('number').headers.includes(title+' — Full Marks'));
    const summary=grade.summary.rows[0].subjects.find(x=>x.subjectId===sid).summary;
    assert.equal(summary.full,count*4);assert.equal(summary.obtained,count*4);
    assert.ok(grade.ledger.head.includes(title));assert.ok(grade.printFor('s1').html.includes(title));
    assert.ok((await legacyGradePreviewExcel(grade).text()).includes(title));
   }
   assert.doesNotMatch(grade.printFor('s1').html,/Not configured/);
   assert.equal(grade.publicationAllowed,false);
  }
 }
 console.log('PASS primary custom bilingual subjects, 30 class/term/language cases: configured marks subset, unselected subjects excluded from configured grade, complete grade coverage, achievement maxima and XLSX');

// Primary configured Grade Sheet handles a verified explicit absence without inventing a grade.
{
 const {prepareConfiguredGradeReview}=await import('./configured-grade-review.mjs');
 const students=[{id:'a',schoolId,class:'4',active:true,nameEnglish:'Alpha'},{id:'b',schoolId,class:'4',active:true,nameEnglish:'Beta'}];
 const subjects=[{id:'custom',schoolId,class:'4',active:true,name:'विद्यालयको विशेष विषय',creditHour:4}];
 const bySubject=new Map([['custom',{components:[{key:'score',name:'Obtained Learning Achievement',fullMarks:548},{key:'count',name:'No. of Learning Achievement',fullMarks:137}],entries:[{studentId:'a',isAbsent:false,values:{count:125,score:400},totalObtained:525},{studentId:'b',isAbsent:true,values:null,totalObtained:0}]}]]);
 const result=prepareConfiguredGradeReview({schoolId,school:{nameEnglish:'Synthetic School'},classNo:'4',term:'1st',students,subjects,bySubject});
 assert.equal(result.summary.rows[0].subjects[0].summary.full,500);
 assert.equal(result.summary.rows[0].subjects[0].summary.obtained,400);
 assert.equal(result.summary.rows[0].gpa,3.6);assert.equal(result.summary.rows[1].gpa,null);
 assert.ok(result.ledger.body.includes('>Abs</td>'));assert.equal(result.printFor('b').ready,false);
 assert.ok(result.printFor('a').html.includes('400 / 500'));assert.equal(result.publicationAllowed,false);
 assert.ok(result.printFor('a').html.includes('<td>विद्यालयको विशेष विषय</td><td>2</td>'));
 assert.equal(subjects[0].creditHour,4);
 console.log('PASS primary configured grade and print: arbitrary saved maxima, derived denominator, bilingual subject, absent row without fabricated GPA');
}

{
 const {prepareConfiguredMarksReview}=await import('./configured-marks-review.mjs');
 const {prepareConfiguredGradeReview}=await import('./configured-grade-review.mjs');
 const klass='10',exam='1st';
 const students=[{id:'a',schoolId,class:klass,active:true,nameEnglish:'Alpha',optionalSubject1:'Optional I Economics'},{id:'b',schoolId,class:klass,active:true,nameEnglish:'Beta',optionalSubject1:'Optional I Mathematics'}];
 const subjects=[{id:'english',name:'English'},{id:'econ',name:'Optional I Economics'},{id:'math',name:'Optional I Mathematics'}].map(s=>({...s,schoolId,class:klass,active:true,creditHour:4}));
 const components=[{key:'p',name:'Participation',fullMarks:10},{key:'q',name:'Practical/Project',fullMarks:40},{key:'r',name:'First Term Examination',fullMarks:50}];
 const rows=ids=>ids.map(studentId=>({studentId,isAbsent:false,values:{p:10,q:40,r:50},totalObtained:100}));
 const bySubject=new Map([['english',{components,entries:rows(['a','b'])}],['econ',{components,entries:rows(['a'])}],['math',{components,entries:rows(['b'])}]]);
 const input={schoolId,classNo:klass,term:exam,students,subjects,bySubject,school:{nameEnglish:'Synthetic School'}};
 const marks=prepareConfiguredMarksReview(input);
 assert.equal(marks.electiveRosterPreview,true);
 assert.deepEqual(marks.ledgerTableFor('number').rows[0].slice(3),[100,100,100,100,'N/A','N/A']);
 assert.equal(typeof marks.iemisTransferExcelFor,'undefined');
 assert.ok((await marks.ledgerExcelFor('entry').text()).includes('N/A'));
 const grade=prepareConfiguredGradeReview(input);
 assert.deepEqual(grade.summary.rows.map(r=>r.subjects.map(s=>s.subjectId)),[['english','econ'],['english','math']]);
 assert.deepEqual(grade.summary.rows.map(r=>r.gpa),[4,4]);
 assert.match(grade.ledger.body,/>N\/A<\/td>/);
 assert.doesNotMatch(grade.printFor('a').html,/Optional I Mathematics/);
 assert.ok((await legacyGradePreviewExcel(grade).text()).includes('N/A'));
 assert.throws(()=>prepareConfiguredMarksReview({...input,bySubject:new Map([...bySubject,['econ',{components,entries:rows(['a','b'])}]])}),/out-of-roster/);
 assert.throws(()=>prepareConfiguredMarksReview({...input,students:[students[0],{...students[1],optionalSubject1:''}]}),{code:'smss/elective-roster-required'});
 console.log('PASS configured elective marks, GPA, Grade Sheet, N/A and ledger export; direct IEMIS transfer held');
}

{
 // Exercise the actual private report reader with complete subject-specific
 // saved Drafts and immutable reviews. This is synthetic, no live writes.
 const klass='10',exam='1st';
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts|class_mark_draft_reviews)\//.test(k))docs.delete(k);
 const catalog=[['english','English',['s1','s2']],['econ','Optional I Economics',['s1']],['math','Optional I Mathematics',['s2']]];
 for(const [studentId,choice] of [['s1','Optional I Economics'],['s2','Optional I Mathematics']])docs.set(base+'/students/'+studentId,{schoolId,class:klass,active:true,name:studentId,optionalSubject1:choice});
 const components=[{key:'p',name:'Participation',fullMarks:10},{key:'q',name:'Practical/Project',fullMarks:40},{key:'r',name:'First Term Examination',fullMarks:50}];
 for(const [sid,name,ids] of catalog){
  const key=klass+'_'+sid+'_'+exam;
  docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name,active:true,creditHour:4});
  docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
  const stored={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:ids.length,revision:1,updatedBy:uid,updatedAt:'test',entries:ids.map(studentId=>({studentId,isAbsent:false,values:{p:10,q:40,r:50},totalObtained:100}))};
  docs.set(base+'/class_mark_drafts/'+key,stored);
  docs.set(base+'/class_mark_draft_reviews/'+key+'/revisions/r1',{format:'smss-v47-private-class-review-v1',schoolId,draftId:key,draft:structuredClone(stored),components,reviewedBy:uid,reviewedAt:'test'});
 }
 const input={...args,classNo:klass,term:exam,requireReviewed:true};
 const marks=await loadSparkDraftReport({...input,configuredMarks:true});
 const grade=await loadSparkDraftReport({...input,configuredGrade:true});
 assert.equal(marks.electiveRosterPreview,true);
 assert.equal(marks.privateReviewedPreview,true);
 assert.deepEqual(grade.summary.rows.map(r=>r.gpa),[4,4]);
 assert.equal(grade.publicationAllowed,false);
 const p=base+'/class_mark_drafts/10_econ_1st',original=structuredClone(docs.get(p));
 docs.set(p,{...original,entries:[{...original.entries[0],studentId:'s2'}]});
 await assert.rejects(loadSparkDraftReport({...input,configuredMarks:true}),/roster/i);
 docs.set(p,original);
 docs.delete(base+'/class_mark_draft_reviews/10_econ_1st/revisions/r1');
 await assert.rejects(loadSparkDraftReport({...input,configuredGrade:true}),/Missing or outdated private review/);
 console.log('PASS actual reviewed elective Draft reader: exact subjects and student IDs, immutable review and no official publication');
}

{
 // Actual committed-reader service with synthetic official read views only.
 // No school data, Firebase writes, or publication are used.
 const {loadSparkCommittedReport}=await import('./spark-committed-report.mjs');
 const {createHash}=await import('node:crypto');
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const digest=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
 const klass='10',exam='1st';
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts|class_mark_draft_reviews|official_read_views)\//.test(k))docs.delete(k);
 const catalog=[['english','English',['s1','s2']],['econ','Optional I Economics',['s1']],['math','Optional I Mathematics',['s2']]];
 for(const [studentId,choice] of [['s1','Optional I Economics'],['s2','Optional I Mathematics']])docs.set(base+'/students/'+studentId,{schoolId,class:klass,active:true,name:studentId,optionalSubject1:choice});
 const components=[{key:'p',name:'Participation',fullMarks:10},{key:'q',name:'Practical/Project',fullMarks:40},{key:'r',name:'First Term Examination',fullMarks:50}];
 const viewPath=sid=>base+'/official_read_views/'+createHash('sha256').update(JSON.stringify([klass,sid,exam])).digest('hex');
 const contentDigest=entries=>digest([{index:0,count:entries.length,firstStudentId:entries[0].studentId,lastStudentId:entries.at(-1).studentId,entries}]);
 for(const [sid,name,ids] of catalog){
  const key=klass+'_'+sid+'_'+exam,scope={schoolId,classId:klass,subjectId:sid,examId:exam};
  docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name,active:true,creditHour:4});
  docs.set(base+'/mark_settings/'+key,{id:key,...scope,active:true,components});
  const entries=ids.map(studentId=>({studentId,isAbsent:false,values:{p:10,q:40,r:50},totalObtained:100}));
  docs.set(viewPath(sid),{format:'smss-v47-official-read-view-v1',...scope,publicationId:'synthetic_'+sid,rosterCount:entries.length,entries,digest:'a'.repeat(64),settingsDigest:digest({...scope,components}),contentDigest:contentDigest(entries)});
 }
 const viewer={schoolId,uid:'viewer_test',role:'viewer',active:true};
 docs.set(base+'/members/'+viewer.uid,viewer);
 const input={...args,auth:{currentUser:{uid:viewer.uid}},actor:viewer,classNo:klass,term:exam};
 const marks=await loadSparkCommittedReport({...input,configuredMarks:true});
 const grade=await loadSparkCommittedReport({...input,configuredGrade:true});
 assert.equal(marks.committedViewPreview,true);assert.equal(marks.electiveRosterPreview,true);
 // Configured scope is ordered by stable subject document ID, not fixture insertion order.
 assert.deepEqual(grade.summary.rows.map(r=>r.subjects.map(s=>s.subjectId)),[['econ','english'],['english','math']]);
 assert.deepEqual(grade.summary.rows.map(r=>r.gpa),[4,4]);
 assert.match(grade.ledger.body,/>N\/A<\/td>/);
 assert.doesNotMatch(grade.printFor('s1').html,/Optional I Mathematics/);
 assert.equal(grade.publicationAllowed,false);

 // Keep the committed content hash contract unchanged; only exact subject
 // comparison must reject a same-millisecond catalogue change.
 {
  const path=base+'/subjects/econ';
  const firstTime={seconds:1800000000,nanoseconds:1001,toMillis(){return this.seconds*1000+this.nanoseconds/1e6}};
  const changedTime={...firstTime,nanoseconds:1002};
  assert.equal(firstTime.toMillis(),changedTime.toMillis());
  const wrap=(s,time)=>s.ref.path===path?{...s,data:()=>({...s.data(),updatedAt:time})}:s;
  const testApi={...api,getDocsFromServer:async q=>{const r=await api.getDocsFromServer(q);return {docs:r.docs.map(s=>wrap(s,firstTime))}},
   runTransaction:async(_db,fn)=>fn({get:async p=>wrap(snap(p),firstTime),set:()=>{throw Error('No writes')}})};
  const exact=await loadSparkCommittedReport({...input,api:testApi,configuredGrade:true});
  assert.deepEqual(exact.summary.rows.map(r=>r.gpa),[4,4]);
  testApi.runTransaction=async(_db,fn)=>fn({get:async p=>wrap(snap(p),changedTime),set:()=>{throw Error('No writes')}});
  await assert.rejects(loadSparkCommittedReport({...input,api:testApi,configuredGrade:true}),/Subject changed during/);
  console.log('PASS exact Firestore Timestamp comparison in committed report; existing publication digest verified unchanged');
 }

 const p=viewPath('econ'),original=structuredClone(docs.get(p));
 docs.set(p,{...original,contentDigest:'0'.repeat(64)});
 await assert.rejects(loadSparkCommittedReport({...input,configuredGrade:true}),/content digest mismatch/);
 const wrong=[{...original.entries[0],studentId:'s2'}];
 docs.set(p,{...original,entries:wrong,contentDigest:contentDigest(wrong)});
 await assert.rejects(loadSparkCommittedReport({...input,configuredMarks:true}),/Published student roster changed/);
 docs.set(p,original);
 docs.delete(p);
 await assert.rejects(loadSparkCommittedReport({...input,configuredGrade:true}),{code:'smss/report-publication-missing'});
 docs.set(p,original);
 docs.set(base+'/students/s2',{...docs.get(base+'/students/s2'),optionalSubject1:''});
 await assert.rejects(loadSparkCommittedReport({...input,configuredGrade:true}),{code:'smss/elective-roster-required'});
 console.log('PASS committed elective reader: Viewer read-only, enrollment GPA and sheet, digest/roster/missing-publication denials; no live writes');
}

{
 // Configured report path (used by Draft and committed report readers):
 // only exact observed Grade IX first-term Settings get the four-column
 // IEMIS presentation; do not reinterpret custom maxima as official IEMIS.
 const {prepareConfiguredGradeReview}=await import('./configured-grade-review.mjs');
 const {iemisEntrySchema}=await import('./iemis-entry.js');
 const klass='9',term='1st';
 const students=[{id:'synthetic',schoolId,class:klass,active:true,nameEnglish:'Synthetic'}];
 const subjects=[{id:'math',name:'Mathematics',creditHour:5},{id:'nep',name:'Nepali',creditHour:5},{id:'eng',name:'English',creditHour:5}].map(s=>({...s,schoolId,class:klass,active:true}));
 const bySubject=new Map(subjects.map(s=>{
  const components=iemisEntrySchema(klass,'first',s.name).map(c=>({key:c.key,name:c.name,fullMarks:c.max}));
  const values=Object.fromEntries(components.map(c=>[c.key,c.fullMarks]));
  return [s.id,{components,entries:[{studentId:'synthetic',isAbsent:false,values,totalObtained:components.reduce((n,c)=>n+c.fullMarks,0)}]}];
 }));
 const input={schoolId,school:{nameEnglish:'Synthetic School'},classNo:klass,term,students,subjects,bySubject};
 const r=prepareConfiguredGradeReview(input),html=r.printFor('synthetic').html;
 assert.equal(r.summary.rows[0].gpa,4);
 assert.equal(r.summary.rows[0].subjects[0].creditHour,5);
 assert.match(html,/<th>Credit Hour\(CH\)<\/th>/);
 assert.match(html,/<td>Nepali<\/td><td>1\.25<\/td><td>A\+<\/td><td>4\.0<\/td>/);
 assert.match(html,/<b>Total<\/b><\/td><td>3\.75<\/td>/);
 assert.match(html,/Grade Point Average = 4\.00/);
 assert.match(html,/NOT VALID FOR OFFICIAL USE/);
 assert.equal(r.publicationAllowed,false);
 const custom=new Map(structuredClone(bySubject));
 const m=custom.get('math');m.components[0].fullMarks=4;m.entries[0].values.participation=4;m.entries[0].totalObtained=26;
 const other=prepareConfiguredGradeReview({...input,bySubject:custom});
 assert.equal(other.summary.rows[0].gpa,4);
 assert.match(other.printFor('synthetic').html,/Obtained \/ Full/);
 assert.doesNotMatch(other.printFor('synthetic').html,/Credit Hour\(CH\)/);
 assert.ok(other.printFor('synthetic').html.includes('<td>Mathematics</td><td>5</td>'));
 assert.doesNotMatch(other.printFor('synthetic').html,/Total Credit Hours/);
 console.log('PASS exact configured Grade IX IEMIS print wiring, effective credits and custom Settings fallback; no publication');
}

{
 const {prepareConfiguredGradeReview}=await import('./configured-grade-review.mjs');
 const klass='4',term='2nd',students=[{id:'s1',schoolId,class:klass,active:true,nameEnglish:'Student'}],subjects=[{id:'art',name:'Creative Arts',schoolId,class:klass,active:true,creditHour:4}];
 const components=[{key:'project',name:'Project work',fullMarks:30},{key:'oral',name:'Oral assessment',fullMarks:20}];
 const bySubject=new Map([['art',{components,entries:[{studentId:'s1',isAbsent:false,values:{project:24,oral:16},totalObtained:40}]}]]);
 const args={schoolId,school:{nameEnglish:'Synthetic School'},classNo:klass,term,students,subjects,bySubject};
 const grade=prepareConfiguredGradeReview(args);
 assert.equal(grade.customAssessment,true);assert.equal(grade.summary.rows[0].gpa,3.6);assert.equal(grade.summary.rows[0].subjects[0].summary.full,50);
 assert.match(grade.ledger.body,/3\.60/);assert.match(grade.printFor('s1').html,/40 \/ 50/);assert.match(grade.printFor('s1').html,/NOT VALID FOR OFFICIAL USE/);
 const incomplete=prepareConfiguredGradeReview({...args,bySubject:new Map()});assert.equal(incomplete.summary.rows[0].gpa,null);assert.match(incomplete.ledger.body,/Missing/);assert.equal(incomplete.printFor('s1').ready,true);assert.match(incomplete.printFor('s1').html,/NOT VALID FOR OFFICIAL USE/);assert.match(incomplete.printFor('s1').html,/GPA: Missing/);
 console.log('PASS custom configured components: same totals, GPA, ledger and internal grade sheet; missing selected marks refused');
}

{
 const customTerm='custom_123456789abc',customDraftId='1_math_'+customTerm;
 const customBase='schools/'+schoolId;
 const customTermData={schoolId,term:customTerm,label:'Unit Test',normalizedLabel:'unit test',labelKey:'unit test',order:5,kind:'custom',active:true,schemaVersion:1,createdAt:new Date(1),createdBy:uid,updatedAt:new Date(2),updatedBy:uid};
 const customIndex={schoolId,labelKey:'unit test',normalizedLabel:'unit test',termId:customTerm,createdAt:new Date(1),createdBy:uid};
 const customSettings={id:customDraftId,schoolId,classId:classNo,subjectId,examId:customTerm,active:true,components:[{key:'project',name:'Project',fullMarks:40},{key:'test',name:'Test',fullMarks:60}]};
 const customDraft={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:classNo,subjectId,examId:customTerm,settingsId:customDraftId,rosterCount:1,revision:1,updatedBy:uid,updatedAt:'custom-test',entries:[{studentId:'s1',isAbsent:false,values:{project:30,test:50},totalObtained:80}]};
 const customDocs=new Map([
  [customBase,{id:schoolId,name:'Synthetic School',active:true}],
  [customBase+'/members/'+uid,actor],
  [customBase+'/students/s1',{schoolId,class:classNo,name:'Test Student',active:true}],
  [customBase+'/subjects/math',{schoolId,class:classNo,name:'Mathematics',active:true,creditHour:4}],
  [customBase+'/exams/'+customTerm,customTermData],
  [customBase+'/exam_term_labels/unit test',customIndex],
  [customBase+'/mark_settings/'+customDraftId,customSettings],
  [customBase+'/class_mark_drafts/'+customDraftId,customDraft]
 ]);
 const customSnap=p=>({id:p.split('/').at(-1),ref:{path:p},exists:()=>customDocs.has(p),data:()=>structuredClone(customDocs.get(p))});
 const customApi={...api,
  getDocFromServer:async p=>customSnap(p),
  getDocsFromServer:async q=>{
   const docsInCollection=[...customDocs.keys()].filter(p=>p.startsWith(q.path+'/')&&!p.slice(q.path.length+1).includes('/')).map(customSnap);
   const filtered=docsInCollection.filter(d=>q.conditions.filter(Array.isArray).every(([field,op,value])=>op!=='=='||d.data()?.[field]===value));
   return {docs:filtered};
  },
  runTransaction:async(_db,fn)=>fn({get:async p=>customSnap(p),set:()=>{throw Error('No writes')}})
 };
 const customReport=await loadSparkDraftReport({...args,api:customApi,term:customTerm,configuredGrade:true});
 assert.equal(customReport.customTerm,true);
 assert.equal(customReport.termLabel,'Unit Test');
 assert.equal(customReport.summary.complete,true);
 assert.equal(customReport.summary.rows[0].gpa,3.6);
 assert.equal(customReport.publicationAllowed,false);
 assert.match(customReport.ledger.body,/Unit Test|GPA/);
 assert.match(customReport.printFor('s1').html,/Unit Test/);
 assert.match(customReport.printFor('s1').html,/NOT VALID FOR OFFICIAL USE/);
 const customXlsx=new TextDecoder().decode(await legacyGradePreviewExcel(customReport).arrayBuffer());
 assert.match(customXlsx,/Term ID/);assert.match(customXlsx,/Term Label/);assert.match(customXlsx,/custom_123456789abc/);assert.match(customXlsx,/Unit Test/);
 console.log('PASS custom term private Grade Ledger, Grade Sheet and XLSX use verified term ID/label; no writes or publication');
}
