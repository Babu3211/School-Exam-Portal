import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {IemisEntryGrid,iemisEntrySchema,iemisEntryValues} from './iemis-entry.js';
import {iemisGrade} from './iemis-ledger.js';
// Compare V47 directly to the V46 source, not an independent guessed formula.
const root=readFileSync(new URL('../iemis-entry.js',import.meta.url),'utf8');
const v47=readFileSync(new URL('./iemis-entry.js',import.meta.url),'utf8');
const normalize=s=>s.replace(/^\/\/ V46 source:.*\n/gm,'')
 .replace(/^\/\/ V47 read-only parity copy, not a Firestore publication permission\.\n/gm,'')
 .replace(/\?v=[A-Za-z0-9-]+/g,'');
assert.equal(normalize(v47),normalize(root),'V47 IEMIS Grid must exactly preserve verified V46 behavior');
const sample=[
 ['1','first','English',['count','full','obtained'],null],
 ['6','first','Science',['participation','practical','term'],[4,36,10]],
 ['9','annual','Computer',['participation','practical','term','theory'],[4,36,10,50]],
 ['9','first','English',['participation','practical','term'],[3,16,6]]
];
for(const [classNo,term,subject,keys,maxima] of sample){
 const schema=iemisEntrySchema(classNo,term,subject);
 assert.deepEqual(schema.map(x=>x.key),keys);
 if(maxima)assert.deepEqual(schema.map(x=>x.max),maxima);
 // The module-check job deliberately has no npm install; use the same
 // rendered HTML and the actual IemisEntryGrid event handler without a DOM library.
 const mount={innerHTML:'',addEventListener(){},removeEventListener(){},querySelectorAll(){return []}};
 const options={classNo,term,subjects:[subject],students:[{id:'s1',nameEnglish:'Student One'}],records:[],examId:'1st',message:()=>{}};
 const grid=permissions=>{
  const instance=new IemisEntryGrid(mount,{...options,...permissions});
  instance.selectedSubjects.add(0);instance.render();return instance;
 };
 const viewer=grid({canView:()=>true,canEdit:()=>false});
 assert.equal(viewer.visible(0,0),true,'View permission must not depend on Edit permission');
 assert.equal(viewer.allowed(0,0),false);
 const fields=(mount.innerHTML.match(/data-grid-key=/g)||[]).length;
 assert.equal(fields,schema.filter(x=>!x.readonly).length);
 assert.match(mount.innerHTML,/data-grid-absent[^>]*disabled/,'Viewer absence field must be disabled');
 assert.equal((mount.innerHTML.match(/readonly aria-readonly="true"/g)||[]).length,fields,
  'All Viewer mark fields must be rendered read-only');
 const field={dataset:{gridSi:'0',gridSj:'0',gridKey:keys[0]},matches:()=>false,
  hasAttribute:name=>name==='data-grid-si',value:'9'};
 viewer.change({target:field});
 assert.deepEqual(viewer.pending(),[],'Forced DOM event must not create pending mark save');
 viewer.destroy();
 const teacher=grid({canView:()=>true,canEdit:()=>false});
 assert.equal((mount.innerHTML.match(/readonly aria-readonly="true"/g)||[]).length,fields);
 teacher.destroy();
 const hidden=grid({canView:()=>false,canEdit:()=>false});
 assert.match(mount.innerHTML,/N\/A/);
 assert.doesNotMatch(mount.innerHTML,/data-grid-key=/);
 hidden.destroy();
 const admin=grid({canView:()=>true,canEdit:()=>true});
 assert.doesNotMatch(mount.innerHTML,/readonly aria-readonly="true"/);
 assert.match(mount.innerHTML,/data-grid-absent/);
 assert.doesNotMatch(mount.innerHTML,/data-grid-absent[^>]*disabled/);
 admin.destroy();
}
const primary=iemisEntryValues(iemisEntrySchema('1','first','English'),{values:{count:'10',obtained:'35'},isAbsent:false});
assert.equal(primary.totalFullMarks,40);
assert.equal(primary.totalObtained,35);
const comp=iemisEntryValues(iemisEntrySchema('9','annual','Computer'),{values:{participation:4,practical:36,term:10,theory:50},isAbsent:false});
assert.equal(comp.totalFullMarks,100);
assert.equal(comp.totalObtained,100);
assert.deepEqual(iemisGrade(90),{grade:'A+',point:4,remark:'Outstanding'});
assert.deepEqual(iemisGrade(34.999),{grade:'NG',point:null,remark:'Not Graded'});
console.log('PASS V47 exact V46 IEMIS source + Viewer/Teacher/Admin read-only Grid parity (Class 1,6,9)');

// Actual Admin/Teacher selectors share the V46 subject-order helper.
const {orderV46SubjectRows}=await import('./v46-subject-order.mjs');
const {iemisSubjects:originalOrder}=await import('../iemis-ledger.js');
const names=['School custom','Computer Science','English','Nepali','Mathematics','English','Science and Technology','Social Studies'];
const rows=names.map((name,i)=>Object.freeze({name,id:'id'+i}));
for(let c=1;c<=10;c++){
 const ordered=orderV46SubjectRows(rows,c);
 assert.deepEqual(ordered.map(r=>r.name),originalOrder(names,'entry',c));
 assert.deepEqual(ordered.map(r=>r.id).sort(),rows.map(r=>r.id).sort());
 assert.equal(ordered.filter(r=>r.name==='English').length,2);
}
assert.equal(orderV46SubjectRows(rows,'ECD'),rows);
console.log('PASS V46 subject ordering in daily entry selectors; custom subjects and IDs preserved');

 // The original grid renderer now also supports V47 configured maxima,
 // with explicit one-subject complete-roster Draft validation.
const {ConfiguredV46Grid,configuredGridSchema,assertDistinctGridSubjects}=await import('./configured-v46-entry-grid.mjs');
const gridSchool='300160003',classId='6',examId='1st';
const makeScope=(subjectId,name)=>{
 const context={schoolId:gridSchool,classId,examId,subjectId};
 const settings={...context,active:true,components:[
  {key:'p',name:'Participation',fullMarks:5},{key:'r',name:'Practical/Project',fullMarks:20},{key:'t',name:'Term Examination',fullMarks:15}
 ]};
 return {name,context,settings,schema:configuredGridSchema({...context,settings}),studentIds:['s1','s2'],saved:new Map(),revision:0};
};
const scopes=[makeScope('english','English'),makeScope('math','Mathematics')];
const mount={innerHTML:'',addEventListener(){},removeEventListener(){},querySelectorAll(){return []}};
const grid=new ConfiguredV46Grid(mount,{classNo:classId,term:'first',examId,scopes,subjects:scopes.map(s=>s.name),students:[{id:'s1',nameEnglish:'One'},{id:'s2',nameEnglish:'Two'}],records:[],canView:()=>true,canEdit:()=>true});
grid.selectedSubjects.add(0);grid.selectedSubjects.add(1);grid.render();
assert.match(mount.innerHTML,/Participation \(5\)/);
assert.match(mount.innerHTML,/Practical\/Project \(20\)/);
assert.match(mount.innerHTML,/data-grid-all-subjects/);
assert.throws(()=>grid.prepareSubject(),/one complete changed subject/);
grid.draft(0,0).dirty=true;
Object.assign(grid.draft(0,0).values,{participation:'5',practical:'20',term:'15'});
assert.throws(()=>grid.prepareSubject(),/All marks/);
grid.draft(1,0).isAbsent=true;
assert.deepEqual(grid.prepareSubject().drafts,[{studentId:'s1',isAbsent:false,values:{p:'5',r:'20',t:'15'}},{studentId:'s2',isAbsent:true}]);
grid.draft(0,1).dirty=true;
grid.draft(0,1).values.participation='2';
assert.throws(()=>grid.prepareSubject(),/one complete changed subject/);
grid.selectedSubjects.delete(1);
assert.equal(grid.prepareSubject().j,0,'One selected complete subject can save despite another hidden dirty subject');
assert.equal(grid.draft(0,1).dirty,true);
assert.equal(grid.draft(0,1).values.participation,'2');
grid.selectedSubjects.clear();
assert.throws(()=>grid.prepareSubject(),/one complete changed subject/);
grid.selectedSubjects.add(0);grid.selectedSubjects.add(1);
grid.draft(0,1).dirty=false;
grid.selectedStudents.delete('s2');assert.throws(()=>grid.prepareSubject(),/Complete assigned roster/);
grid.destroy();assert.throws(()=>assertDistinctGridSubjects([scopes[0],scopes[0]]),/Ambiguous/);
console.log('PASS original multi-subject grid, configured maxima, full roster, and one-subject Draft guard');

const {gridStudentSearchText,guardGridScopeChange}=await import('./configured-v46-entry-grid.mjs');
assert.match(gridStudentSearchText({nameEnglish:'Verified Name',name:'Other',registrationNo:'REG-12'}),/verified name.*reg-12/);
assert.match(gridStudentSearchText({name:'Compact Name'}),/compact name/);
const filters=[{value:'7'},{value:'1st'}],previous=['6','1st'];let stopped=0,asked=0;
const event={stopImmediatePropagation(){stopped++}};
assert.equal(guardGridScopeChange({event,filters,previous,busy:false,dirty:true,confirmDiscard:()=>{asked++;return false}}),false);
assert.deepEqual(filters.map(x=>x.value),previous);assert.equal(stopped,1);assert.equal(asked,1);
filters[0].value='7';assert.equal(guardGridScopeChange({event,filters,previous,busy:false,dirty:true,confirmDiscard:()=>true}),true);assert.equal(filters[0].value,'7');
assert.equal(guardGridScopeChange({event,filters,previous,busy:true,dirty:false,confirmDiscard:()=>{throw Error('Unexpected confirmation')}}),false);
assert.deepEqual(filters.map(x=>x.value),previous);
console.log('PASS displayed-name search and voluntary scope change protection');

const {selectedGridSubject,gridExcelSample,gridExcelCurrent,applyGridExcel,pasteGridSubject}=await import('./v46-grid-excel.mjs');
const excelGrid=new ConfiguredV46Grid(mount,{classNo:classId,term:'first',examId,scopes,subjects:scopes.map(s=>s.name),students:[{id:'s1',nameEnglish:'One',active:true},{id:'s2',nameEnglish:'Two',active:true}],records:[],canView:()=>true,canEdit:()=>true});
excelGrid.selectedSubjects.add(0);
assert.equal(selectedGridSubject(excelGrid).students.length,2);
assert.equal(new Uint8Array(await gridExcelSample(excelGrid).arrayBuffer())[0],80);
assert.equal(new Uint8Array(await gridExcelCurrent(excelGrid).arrayBuffer())[0],80);
assert.throws(()=>pasteGridSubject(excelGrid,{text:'5\t21',i:0,j:0,key:'participation'}),/Invalid marks/);
assert.equal(excelGrid.draft(0,0).values.participation,'');
assert.equal(pasteGridSubject(excelGrid,{text:'5\t20\t15\n4\t19\t14',i:0,j:0,key:'participation'}),6);
assert.equal(excelGrid.prepareSubject().drafts[1].values.r,'19');
assert.throws(()=>applyGridExcel(excelGrid,0,[{studentId:'s1',isAbsent:false,values:{p:'5',r:'20',t:'15'}}]),/incomplete/);
assert.equal(excelGrid.draft(1,0).values.practical,'19');
assert.equal(applyGridExcel(excelGrid,0,[{studentId:'s1',isAbsent:false,values:{p:'3',r:'10',t:'12'}},{studentId:'s2',isAbsent:true}]),2);
assert.equal(excelGrid.draft(1,0).isAbsent,true);
assert.equal(excelGrid.draft(0,0).values.practical,'10');
excelGrid.selectedSubjects.add(1);
assert.throws(()=>selectedGridSubject(excelGrid),/exactly one/);
excelGrid.destroy();
console.log('PASS V46 grid XLSX sample/export, complete roster import, atomic clipboard validation');
