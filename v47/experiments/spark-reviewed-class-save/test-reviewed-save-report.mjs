import assert from 'node:assert/strict';
import {loadSparkReviewedSaveReport} from './reviewed-save-report.mjs';
import {iemisEntrySchema} from '../../iemis-entry.js';
import {legacyGradePreviewExcel} from '../../legacy-grade-report-preview.mjs';
const schoolId='12345678',uid='viewer1',base='schools/'+schoolId,actor={schoolId,uid,role:'viewer',active:true};
const docs=new Map([[base,{id:schoolId,name:'Synthetic School',active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true}],[base+'/members/'+uid,actor]]);
const snap=p=>({id:p.split('/').at(-1),ref:{path:p},exists:()=>docs.has(p),data:()=>structuredClone(docs.get(p))});
const api={doc:(_db,...p)=>p.join('/'),collection:(_db,...p)=>p.join('/'),where:(...p)=>p,orderBy:(...p)=>p,limit:n=>n,startAfter:v=>v,query:(path,...conditions)=>({path,conditions}),getDocFromServer:async p=>snap(p),getDocsFromServer:async({path})=>({docs:[...docs.keys()].filter(p=>p.startsWith(path+'/')&&!p.slice(path.length+1).includes('/')).sort().map(snap)}),runTransaction:async(_db,fn)=>fn({get:async p=>snap(p),set:()=>{throw Error('No writes')}})};
const args={db:{},api,auth:{currentUser:{uid}},actor,schoolId,assertCurrent:()=>{}};
for(const klass of ['1','2','3','4','5','6','7','8','9','10'])for(const exam of ['1st','2nd','final']){
 for(const k of [...docs.keys()])if(/\/(students|subjects|mark_settings|class_mark_drafts|class_roster_manifests|spark_reviewed_class_saves)\//.test(k))docs.delete(k);
 docs.set(base+'/class_roster_manifests/'+klass,{schoolId,classId:klass,version:1,ids:['s1','s2']});
 for(const st of ['s1','s2'])docs.set(base+'/students/'+st,{schoolId,class:klass,name:'Student '+st,active:true});
 const subjects=Number(klass)<=5?[['math','Mathematics'],['english','English']]:[['math','Mathematics'],['computer','Computer Science']];
 for(const [sid,name] of subjects){
  docs.set(base+'/subjects/'+sid,{schoolId,class:klass,name,active:true,creditHour:4});
  const key=klass+'_'+sid+'_'+exam;
  const components=Number(klass)<=5?[{key:'count',name:'No. of Learning Achievement',fullMarks:10},{key:'got',name:'Obtained Learning Achievement',fullMarks:40}]:
   iemisEntrySchema(klass,exam==='final'?'annual':exam==='1st'?'first':'second',name).filter(c=>!c.readonly).map((c,i)=>({key:'f'+i,name:c.name,fullMarks:c.max}));
  docs.set(base+'/mark_settings/'+key,{id:key,schoolId,classId:klass,subjectId:sid,examId:exam,active:true,components});
  const values=Object.fromEntries(components.map(c=>[c.key,c.fullMarks]));
  const draft={format:'smss-v47-complete-class-draft-v1',state:'draft',schoolId,classId:klass,subjectId:sid,examId:exam,settingsId:key,rosterCount:2,revision:1,updatedBy:'admin',updatedAt:'test',
   entries:['s1','s2'].map(studentId=>({studentId,isAbsent:false,values,totalObtained:Object.values(values).reduce((a,b)=>a+b,0)}))};
  docs.set(base+'/spark_reviewed_class_saves/'+key,{format:'smss-v47-spark-reviewed-class-save-v1',schoolId,classId:klass,subjectId:sid,examId:exam,rosterVersion:1,saveRevision:1,savedBy:'admin',savedAt:'test',draft,components});
 }
 const result=await loadSparkReviewedSaveReport({...args,classNo:klass,term:exam});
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
 assert.ok(sheet.html.includes((klass==='9'&&exam==='1st'?'Grade Point Average = ':Number(klass)<=5?'GRADE POINT AVERAGE (GPA): ':'GPA: ')+result.summary.rows[0].gpa.toFixed(2)));
 assert.ok(sheet.html.includes(exam==='final'?'@page{size:A4 portrait':'@page{size:A5 portrait'));
 assert.match(sheet.html,/background-repeat:repeat/);
}
console.log('PASS Spark reviewed Save reports: 30 class/term combinations, two subjects, all ledgers and preview XLSX, GPA and watermark');

const last={...args,classNo:'10',term:'final',configuredMarks:true};
const key=base+'/spark_reviewed_class_saves/10_math_final',original=docs.get(key);
// As in V46, the Mark Ledger opens with '—' for a subject not yet saved; it is refused only when nothing is saved.
docs.delete(key);{const partial=await loadSparkReviewedSaveReport(last);const t=partial.ledgerTableFor('number');const col=t.headers.findIndex(h=>/— /.test(h)&&t.headers.indexOf(h)>=5&&t.rows.every(r=>r[t.headers.indexOf(h)]==='—'));assert.ok(col>=5,'missing subject shown as —');}docs.set(key,original);
const bad=structuredClone(original);bad.draft.entries[0].totalObtained=999;docs.set(key,bad);await assert.rejects(loadSparkReviewedSaveReport(last));docs.set(key,original);
await assert.rejects(loadSparkReviewedSaveReport({...last,assertCurrent:()=>{throw Error('session changed')}}));
console.log('PASS missing, altered and cancelled reviewed Save report rejection');

 // Only an Admin can positively establish that every current configured Save
 // is absent. Partial, corrupted and foreign state must never select history.
 const admin={...actor,role:'school_admin'};docs.set(base+'/members/'+uid,admin);
 const adminArgs={...last,actor:admin};
 const second=base+'/spark_reviewed_class_saves/10_computer_final',secondOriginal=docs.get(second);
 docs.delete(key);
 // Partial: the ledger opens with the saved subjects (V46 behaviour) and never selects history.
 {const partial=await loadSparkReviewedSaveReport(adminArgs);assert.equal(partial.reviewedSavePreview,true);}
 docs.delete(second);
 await assert.rejects(loadSparkReviewedSaveReport(adminArgs),e=>e.code==='smss/report-reviewed-save-missing'&&e.allReviewedSavesMissing===true&&e.missingSubjectCount===2);
 docs.set(key,original);docs.set(second,secondOriginal);docs.set(base+'/members/'+uid,actor);
 console.log('PASS Admin all-missing versus partial Saved Marks distinction; no writes or grades when records missing');
