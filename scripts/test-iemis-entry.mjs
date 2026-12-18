import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IemisEntryGrid,normalizeIemisEntryScores,iemisEntrySchema,iemisEntryDraft,iemisEntryValues,iemisEntryBatches} from '../iemis-entry.js';
import {iemisSummary} from '../iemis-ledger.js';

for(const cl of [1,2,3,4,5])for(const term of ['first','second','annual']){
 const schema=iemisEntrySchema(cl,term,'Nepali');assert.deepEqual(schema.map(c=>c.label),['No. Of Learning Achievement','Full Marks','Obtained Learning Achievement']);
 const valid=iemisEntryValues(schema,{values:{count:'5',obtained:'17'},isAbsent:false});assert.equal(valid.totalFullMarks,20);assert.equal(valid.totalObtained,17);assert.equal(valid.scores[1].obtained,null);
 assert.equal(iemisSummary(valid,{primary:true}).obtained,17);
 assert.throws(()=>iemisEntryValues(schema,{values:{count:'5',obtained:'21'},isAbsent:false}),/from 0 to 20/);
 assert.throws(()=>iemisEntryValues(schema,{values:{count:'',obtained:'0'},isAbsent:false}),/both/);
 assert.equal(iemisEntryValues(schema,{values:{count:'',obtained:''},isAbsent:false}),null);
 const absent=iemisEntryValues(schema,{values:{count:'5',obtained:'17'},isAbsent:true});assert.ok(absent.scores.every(s=>s.obtained===null));assert.equal(absent.totalObtained,0);assert.equal(iemisSummary(absent,{primary:true}).absent,true);
}
for(const cl of [6,7,8,9,10])for(const term of ['first','second','annual'])for(const subject of ['Mathematics','OPT.II COMPUTER SCIENCE (3031)','कम्प्युटर विज्ञान']){
 const schema=iemisEntrySchema(cl,term,subject),computer=cl>=9&&/computer|कम्प्युटर/i.test(subject);
 assert.deepEqual(schema.map(c=>c.max),[cl<=8||computer?4:3,cl<=8||computer?36:16,cl<=8||computer?10:6,...(term==='annual'?[cl<=8||computer?50:75]:[])]);
 assert.match(schema[2].label,term==='annual'?/^Total of Term/:term==='first'?/^First Term/:/^Second Term/);
 const values=Object.fromEntries(schema.map(c=>[c.key,String(c.max)]));
 const result=iemisEntryValues(schema,{values,isAbsent:false});assert.equal(result.totalFullMarks,term==='annual'?100:cl<=8||computer?50:25);
 assert.equal(result.totalObtained,result.totalFullMarks);
 assert.throws(()=>iemisEntryValues(schema,{values:{...values,participation:String(schema[0].max+1)},isAbsent:false}),/Participation/);
}
// Cross-class, cross-term regression: incomplete input must remain incomplete, not silently zero-filled.
for(const cl of [6,7,8,9,10])for(const term of ['first','second','annual']){
 const schema=iemisEntrySchema(cl,term,'Nepali');
 const blank=Object.fromEntries(schema.map(c=>[c.key,'']));
 assert.equal(iemisEntryValues(schema,{values:blank,isAbsent:false}),null,`Blank marks must stay unentered for class ${cl} ${term}`);
 const zero=Object.fromEntries(schema.map(c=>[c.key,'0']));
 const savedZero=iemisEntryValues(schema,{values:zero,isAbsent:false});
 assert.equal(savedZero.totalObtained,0,`Zero is a real entered score for class ${cl} ${term}`);
 assert.equal(savedZero.scores.length,schema.length);
 const absent=iemisEntryValues(schema,{values:zero,isAbsent:true});
 assert.equal(absent.isAbsent,true);
 assert.ok(absent.scores.every(c=>c.obtained===null));
 const invalid={...zero,participation:String(schema[0].max+1)};
 assert.throws(()=>iemisEntryValues(schema,{values:invalid,isAbsent:false}),/Participation/);
 const fractional={...zero,practical:'0.5'};
 assert.equal(iemisEntryValues(schema,{values:fractional,isAbsent:false}).totalObtained,0.5);
}
assert.throws(()=>iemisEntrySchema(11,'annual'),/1–10/);
const schema=iemisEntrySchema(6,'annual','Mathematics');
const old={scores:[{name:'TH (Theory)',fullMarks:50,obtained:20},{name:'Participation',fullMarks:4,obtained:3},{name:'Practical/Project',fullMarks:36,obtained:25},{name:'First Term Examination',fullMarks:10,obtained:6}]};
const before=structuredClone(old),draft=iemisEntryDraft(old,schema);assert.equal(draft.values.theory,'20');assert.equal(draft.values.term,'6');assert.equal(draft.incompatible,false);assert.deepEqual(old,before);
const normalized=normalizeIemisEntryScores(6,'annual','Mathematics',old.scores);assert.equal(normalized.at(-1).name,'TH (Theory)');assert.equal(normalized.at(-1).obtained,20);assert.equal(normalized[2].name,'Total of Term');assert.deepEqual(old,before);

assert.equal(iemisEntryDraft({scores:[{name:'Custom Exam',fullMarks:100,obtained:50}]},schema).incompatible,true);
const root=()=>({innerHTML:'',addEventListener(){},removeEventListener(){},querySelectorAll(){return [];}});
const makeGrid=onSave=>new IemisEntryGrid(root(),{classNo:1,term:'first',examId:'exam-test',subjects:['Nepali','English'],students:[{id:'student-test',studentName:'Synthetic Student',studentIemisNo:'TEST',symbolNo:'TEST01'}],records:[],canEdit:()=>true,onSave,message:()=>{}});
let calls=0;const grid=makeGrid(async entries=>{calls++;return {savedKeys:entries.map(e=>e.key)};});
grid.selectedSubjects=new Set([0,1]);assert.equal(grid.pending().length,0);
for(const j of [0,1]){const d=grid.draft(0,j);d.values={count:'3',obtained:'10'};d.dirty=true;}
grid.selectedSubjects=new Set([0]);await grid.save();assert.equal(calls,1);assert.equal(grid.draft(0,0).dirty,false);assert.equal(grid.draft(0,1).dirty,true,'Unselected drafts must remain unsaved');
await grid.save();assert.equal(calls,1,'Repeated Save must not overwrite unchanged records');
// Saved-record editing must work independently of the new-entry selection checkboxes.
const savedStudent={id:'saved-student',studentName:'Saved Student',studentIemisNo:'SAVED',symbolNo:'SAVED01'};
const firstRecord={id:'first-old',studentId:savedStudent.id,examId:'exam-test',subject:'Nepali',className:'6',section:'A',termKey:'first',scores:[
 {name:'Participation',fullMarks:4,obtained:2},
 {name:'Practical/Project',fullMarks:36,obtained:20},
 {name:'First Term Examination',fullMarks:10,obtained:7}
],isAbsent:false,totalFullMarks:50,totalObtained:29};
const editRoot=root();let savedEditEntries=[];
const editGrid=new IemisEntryGrid(editRoot,{classNo:6,term:'first',examId:'exam-test',subjects:['Nepali'],students:[savedStudent],records:[firstRecord],canView:()=>true,canEdit:()=>true,onSave:async entries=>{savedEditEntries=entries;return {savedKeys:entries.map(e=>e.key)};},message:()=>{}});
assert.match(editRoot.innerHTML,/data-grid-edit[^>]*>Edit</);
assert.match(editRoot.innerHTML,/data-grid-key="participation"[^>]*disabled/);
assert.deepEqual(editGrid.schema(0,0).map(c=>c.name),['Participation','Practical/Project','First Term Examination']);
editGrid.toggleEdit(0,0);
assert.match(editRoot.innerHTML,/data-grid-edit[^>]*>Cancel</);
assert.doesNotMatch(editRoot.innerHTML,/data-grid-key="participation"[^>]*disabled/);
const firstDraft=editGrid.draft(0,0);
assert.equal(firstDraft.values.participation,'2');
assert.equal(firstDraft.values.practical,'20');
assert.equal(firstDraft.values.term,'7');
firstDraft.values={participation:'3',practical:'22',term:'8'};firstDraft.dirty=true;
editGrid.toggleEdit(0,0);
assert.equal(editGrid.draft(0,0).values.participation,'2','Cancel restores saved Participation');
assert.equal(editGrid.draft(0,0).values.practical,'20','Cancel restores saved Practical/Project');
assert.equal(editGrid.draft(0,0).values.term,'7','Cancel restores saved term exam mark');
editGrid.toggleEdit(0,0);
const secondDraft=editGrid.draft(0,0);secondDraft.values={participation:'3',practical:'22',term:'8'};secondDraft.dirty=true;
editGrid.selectedSubjects.clear();editGrid.selectedStudents.clear();
const editPending=editGrid.pending();
assert.equal(editPending.length,1,'Existing edits are saved even if new-entry selection checkboxes are not selected');
assert.equal(editPending[0].old.id,'first-old','Edit targets the original Firestore document');
assert.equal(editPending[0].data.totalObtained,33);
await editGrid.save();
assert.equal(savedEditEntries.length,1);
assert.equal(savedEditEntries[0].old.id,'first-old');
assert.equal(editGrid.draft(0,0).dirty,false);
assert.equal(editGrid.draft(0,0).editing,false);
assert.match(editRoot.innerHTML,/data-grid-edit[^>]*>Edit</);
editGrid.destroy();

const secondRecord={...firstRecord,id:'second-old',termKey:'second',scores:[
 {name:'Participation',fullMarks:4,obtained:3},
 {name:'Practical/Project',fullMarks:36,obtained:25},
 {name:'Second Term Examination',fullMarks:10,obtained:8}
]};
const secondGrid=new IemisEntryGrid(root(),{classNo:6,term:'second',examId:'exam-test',subjects:['Nepali'],students:[savedStudent],records:[secondRecord],canView:()=>true,canEdit:()=>true,onSave:async entries=>({savedKeys:entries.map(e=>e.key)}),message:()=>{}});
assert.equal(secondGrid.draft(0,0).values.term,'8','Second Term existing marks prefill for editing');
secondGrid.toggleEdit(0,0);secondGrid.draft(0,0).values.term='9';secondGrid.draft(0,0).dirty=true;
assert.equal(secondGrid.pending()[0].data.totalObtained,37);
secondGrid.destroy();

const primaryRecord={id:'primary-old',studentId:savedStudent.id,examId:'exam-test',subject:'Nepali',scores:[
 {name:'No. of Learning Achievement',fullMarks:3,obtained:3},
 {name:'Full Marks',fullMarks:12,obtained:null},
 {name:'Obtained Learning Achievement',fullMarks:12,obtained:8}
],isAbsent:false};
const primaryGrid=new IemisEntryGrid(root(),{classNo:1,term:'first',examId:'exam-test',subjects:['Nepali'],students:[savedStudent],records:[primaryRecord],canView:()=>true,canEdit:()=>true,onSave:async()=>true,message:()=>{}});
assert.deepEqual(primaryGrid.schema(0,0).map(c=>c.key),['count','full','obtained']);
assert.equal(primaryGrid.draft(0,0).values.count,'3');
assert.equal(primaryGrid.draft(0,0).values.obtained,'8');
primaryGrid.destroy();

const readOnlyGrid=new IemisEntryGrid(root(),{classNo:6,term:'first',examId:'exam-test',subjects:['Nepali'],students:[savedStudent],records:[firstRecord],canView:()=>true,canEdit:()=>false,onSave:async()=>true,message:()=>{}});
assert.match(readOnlyGrid.root.innerHTML,/>View</);
assert.doesNotMatch(readOnlyGrid.root.innerHTML,/data-grid-edit/);
readOnlyGrid.toggleEdit(0,0);
assert.equal(readOnlyGrid.draft(0,0).editing,false,'Read-only viewers cannot open edit mode');
readOnlyGrid.destroy();
console.log('Saved First/Second Term marks Edit/Cancel, legacy Class I achievement editing, original-record save targeting and viewer read-only controls passed.');

const entries=Array.from({length:23},(_,i)=>({student:{id:'test-'+i},key:String(i)}));assert.deepEqual(iemisEntryBatches(entries).map(b=>b.length),[10,10,3]);

// Execute the production persistence controller with an isolated in-memory transaction adapter.
const html=readFileSync('index.html','utf8'),start=html.indexOf('async function saveIemisEntryRecords('),end=html.indexOf('function mountIemisEntryGrid()',start);
assert.ok(start>0&&end>start);
function persistence({failBatch=0,confirm=true,allowed=true,initial=new Map()}={}){
 const saved=new Map(initial);let batches=0,writes=0;
 const students=entries.map(e=>({...e.student,class:'1',section:'A'}));
 const dependencies={roleHas:()=>false,iemisEntryContext:()=> 'context',auth:{currentUser:{uid:'teacher-test'}},marksStudents:students,iemisEntryAllowed:()=>allowed,crypto:globalThis.crypto,TextEncoder,doc:(_db,_collection,id)=>({id}),db:null,currentSchoolSettings:{academicYear:'2083'},smssExamTermKey:()=> 'first',smssTermLabel:()=> 'First Term',window:{confirm:()=>confirm},iemisEntryBatches,runTransaction:async(_db,fn)=>{batches++;if(batches===failBatch)throw new Error('Synthetic transaction failure');const pending=[];await fn({get:async ref=>({exists:()=>saved.has(ref.id),data:()=>saved.get(ref.id)}),set:(ref,data)=>pending.push([ref.id,data]),update:(ref,data)=>pending.push([ref.id,{...saved.get(ref.id),...data}])});for(const [id,data] of pending){saved.set(id,data);writes++;}},serverTimestamp:()=>({seconds:1,nanoseconds:0}),getDocFromServer:async ref=>({id:ref.id,exists:()=>saved.has(ref.id),data:()=>saved.get(ref.id)}),existingMarks:[],writeAuditLog:async()=>true,markVersion:r=>JSON.stringify(r?.scores),safeNoticeError:e=>e.message};
 const save=new Function(...Object.keys(dependencies),html.slice(start,end)+';return saveIemisEntryRecords;')(...Object.values(dependencies));
 const plans=entries.map((entry,i)=>({key:entry.key,student:students[i],subject:'Nepali',old:null,data:iemisEntryValues(iemisEntrySchema(1,'first'),{values:{count:'3',obtained:'10'},isAbsent:false})}));
 return {save,plans,saved,cache:dependencies.existingMarks,counts:()=>({batches,writes})};
}
const success=persistence();const result=await success.save(success.plans,'context',{id:'exam-test',academicYear:'2083'},'1','teacher-test');assert.equal(result.savedKeys.length,23);assert.equal(success.counts().batches,3);assert.equal(success.saved.size,23);
const denied=persistence({allowed:false});await assert.rejects(()=>denied.save(denied.plans,'context',{id:'exam-test'},'1','teacher-test'),/अनुमति/);assert.equal(denied.counts().writes,0);
const cancel=persistence({confirm:false});assert.equal(await cancel.save(cancel.plans,'context',{id:'exam-test'},'1','teacher-test'),false);assert.equal(cancel.counts().writes,0);
const stale=persistence();await assert.rejects(()=>stale.save(stale.plans,'different-context',{id:'exam-test'},'1','teacher-test'),/परिवर्तन/);assert.equal(stale.counts().writes,0);
const partial=persistence({failBatch:2});let failure;try{await partial.save(partial.plans,'context',{id:'exam-test'},'1','teacher-test');}catch(error){failure=error;}assert.equal(failure.savedKeys.length,10);assert.equal(partial.saved.size,10);assert.match(failure.message,/10\/23/);
const conflict=persistence({initial:new Map([['old-record',{scores:[{name:'changed',obtained:9}]}]])});conflict.plans[0].old={id:'old-record',section:'A',scores:[{name:'previous',obtained:8}]};await assert.rejects(()=>conflict.save([conflict.plans[0]],'context',{id:'exam-test'},'1','teacher-test'),/overwrite/);assert.equal(conflict.counts().writes,0);
console.log('All 1–5/6–8/9–10 term schemas, editable grid plans, absence, learning totals, dirty-only saves, transactions, conflict and partial-save tests passed.');

// New settings and template defaults must agree with the approved Computer grid.
const computerSource=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const extractFunction=name=>{const start=computerSource.indexOf('function '+name+'(');assert.ok(start>=0);const end=computerSource.indexOf('\nfunction ',start+1);return computerSource.slice(start,end);};
const defaultParts=new Function(extractFunction('isComputerSubject')+';'+extractFunction('defaultMarkParts')+';return defaultMarkParts;')();
for(const subject of ['Computer Science','OPT.II COMPUTER SCIENCE (3031)','कम्प्युटर विज्ञान']){
 assert.deepEqual(defaultParts('9-10',subject).map(c=>c.fullMarks),[4,36,10]);
}
assert.deepEqual(defaultParts('9-10','Mathematics').map(c=>c.fullMarks),[3,16,6]);
const labelsStart=computerSource.indexOf('const ledgerComponentLabels = '),labelsEnd=computerSource.indexOf('\nfunction ledgerGroupForClass',labelsStart);
const templateLabels=new Function(computerSource.slice(labelsStart,labelsEnd)+';return ledgerComponentLabels;')();
assert.deepEqual(templateLabels['9-10'].slice(18,21),['Participation(4)','Practical/Project(36)','First Term Examination(10)']);
for(const cl of [9,10])for(const term of ['first','second','annual']){
 const schema=iemisEntrySchema(cl,term,'Computer Science');
 const values=Object.fromEntries(schema.map(c=>[c.key,String(c.max)]));
 for(const c of schema)assert.throws(()=>iemisEntryValues(schema,{values:{...values,[c.key]:String(c.max+1)},isAbsent:false}),/enter a mark/);
 const historical={scores:schema.map((c,i)=>({name:c.name,fullMarks:[3,41,6,50][i],obtained:[3,40,6,45][i]}))};
 const before=structuredClone(historical);
 const draft=iemisEntryDraft(historical,schema);
 assert.equal(draft.incompatible,true);
 assert.throws(()=>iemisEntryValues(schema,draft),/custom assessment/);
 assert.deepEqual(normalizeIemisEntryScores(cl,term,'Computer Science',historical.scores),before.scores);
 assert.deepEqual(historical,before);
}
console.log('Computer defaults, Excel labels, all component bounds and historical-record preservation passed.');

const historicalStart=computerSource.indexOf('function historicalComputerComponents(');
const historicalEnd=computerSource.indexOf('function renderEntryStudents()',historicalStart);
const readHistoricalComponents=new Function('isComputerSubject','iemisComponentKey',computerSource.slice(historicalStart,historicalEnd)+';return historicalComputerComponents;')(name=>/computer/i.test(name),name=>({'Participation':'participation','Practical/Project':'practical','First Term Examination':'term','Second Term Examination':'term','Total of Term':'term','TH (Theory)':'theory'}[name]));
for(const term of ['first','second','annual']){
 const subject='Computer Science';
 const schema=iemisEntrySchema(9,term,subject);
 const oldLimits=[3,41,6,50].slice(0,schema.length);
 const scores=schema.map((c,i)=>({name:c.name,fullMarks:oldLimits[i],obtained:oldLimits[i]}));
 const snapshot=structuredClone(scores);
 assert.deepEqual(readHistoricalComponents({scores},'9-10',subject,term).map(c=>c.fullMarks),oldLimits);
 assert.equal(readHistoricalComponents({scores},'6-8',subject,term),null);
 assert.equal(readHistoricalComponents({scores},'9-10','Mathematics',term),null);
 assert.equal(readHistoricalComponents({scores:scores.map((c,i)=>({...c,fullMarks:schema[i].max}))},'9-10',subject,term),null);
 assert.deepEqual(scores,snapshot);
}
console.log('Single-subject editor recognizes original IX/X Computer assessment limits.');

// Saved marks must remain editable without changing their original Firestore
// identity, even when the displayed class uses a different spelling.
const original={studentId:entries[0].student.id,examId:'exam-test',className:'कक्षा १',subject:'नेपाली',section:'A',academicYear:'2083',termKey:'first',termName:'First Terminal',createdAt:{seconds:0,nanoseconds:0},createdBy:'original-teacher',...iemisEntryValues(iemisEntrySchema(1,'first'),{values:{count:'3',obtained:'10'},isAbsent:false})};
const repeat=persistence({initial:new Map([['old-existing',structuredClone(original)]])});
const plan=repeat.plans[0];plan.old={id:'old-existing',...structuredClone(original)};
plan.data=iemisEntryValues(iemisEntrySchema(1,'first'),{values:{count:'3',obtained:'11'},isAbsent:false});
await repeat.save([plan],'context',{id:'exam-test',academicYear:'2083',termName:'First Term'},'Class 1','teacher-test');
let edited=repeat.saved.get('old-existing');
assert.equal(edited.totalObtained,11);
for(const key of ['studentId','examId','className','subject','section','academicYear','termKey','termName','createdAt','createdBy','totalFullMarks'])assert.deepEqual(edited[key],original[key],'Preserve '+key);
assert.equal(repeat.saved.size,1);
assert.equal(repeat.cache[0].totalObtained,11,'Server refresh supplies the latest record for another edit');
plan.old=repeat.cache[0];
plan.data=iemisEntryValues(iemisEntrySchema(1,'first'),{values:{count:'3',obtained:'9'},isAbsent:false});
await repeat.save([plan],'context',{id:'exam-test',academicYear:'2083'},'Class 1','teacher-test');
assert.equal(repeat.saved.get('old-existing').totalObtained,9);
assert.equal(repeat.saved.size,1);
assert.equal(repeat.counts().writes,2);
assert.equal(repeat.cache[0].totalObtained,9);
const moved=persistence({initial:new Map([['old-existing',original]])});
moved.plans[0].old={id:'old-existing',...original,section:'B'};
await assert.rejects(()=>moved.save([moved.plans[0]],'context',{id:'exam-test'},'1','teacher-test'),/Section/);
assert.equal(moved.counts().writes,0);
const readDedup=html.match(/existingMarks=\[\.\.\.new Map\(st\.docs\.map\(d=>\[d\.id,\{\.\.\.d\.data\(\),id:d\.id\}\]\)\)\.values\(\)\];/);
assert.ok(readDedup,'Deduplicate overlapping assignment queries by document ID');
const dedup=new Function('st','let existingMarks;'+readDedup[0]+'return existingMarks;');
const fakeDoc=id=>({id,data:()=>({...original})});
assert.equal(dedup({docs:[fakeDoc('a'),fakeDoc('a'),fakeDoc('b')]}).length,2,'Actual duplicate documents are not silently merged');
assert.ok(html.includes("batch.update(doc(db,'marks',old.id),{scores,totalFullMarks,totalObtained,assessmentType,updatedAt:serverTimestamp(),updatedBy:auth.currentUser.uid})"),'Original single-subject editor also preserves identity');
console.log('Saved marks re-edit twice, original identity/creator preservation, section protection, authoritative refresh and overlapping assignment document deduplication passed.');
