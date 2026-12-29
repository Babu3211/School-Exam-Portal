import assert from 'node:assert/strict';
import {loadMissingMarks,markWork} from './teacher-missing-marks.mjs';
const schoolId='11111001',ids=['a','b','c'];
const manifest=c=>({schoolId,classId:c,version:3,ids,names:{a:'Asha',b:'Bina',c:'Chet'}});
const components=[{key:'x',name:'X',fullMarks:10},{key:'y',name:'Y',fullMarks:40}];
const subject=(c,name)=>({schoolId,class:c,active:true,name}),settings=()=>({schoolId,active:true,components});
const one=(saved,more={})=>markWork({schoolId,classId:'8',subjectId:'sci',subject:subject('8','Science'),term:'1st',manifest:manifest('8'),settings:settings(),saved,...more});
assert.deepEqual([one(null).state,one(null).left,one(null).entered,one(null).names],['todo',3,0,[]]);
// Absent is entered; zero is a mark; an empty part is not. Admin rows are a list, Teacher rows a map.
const map={a:{isAbsent:true,values:null},b:{isAbsent:false,values:{x:0,y:0}},c:{isAbsent:false,values:{x:4}}};
assert.deepEqual([one({draft:{entries:map}}).entered,one({draft:{entries:map}}).names],[2,['Chet']]);
const list=Object.entries(map).map(([studentId,r])=>({studentId,...r}));assert.equal(one({draft:{entries:list}}).left,1);
// A student who left does not count; one who joined later is missing.
assert.equal(one({draft:{entries:{...map,c:map.b,gone:map.b}}}).state,'done');
assert.equal(one({draft:{entries:{a:map.b,b:map.b}}}).names[0],'Chet');
assert.equal(one(null,{settings:null}).state,'admin');assert.equal(one(null,{manifest:null}).state,'admin');
const nine=(name,elective)=>markWork({schoolId,classId:'9',subjectId:'s',subject:subject('9',name),term:'1st',manifest:manifest('9'),settings:settings(),saved:null,elective});
assert.equal(nine('Optional I: Economics').state,'admin','an optional subject without its list waits for the Admin');
assert.equal(nine('Optional I: Economics',{schoolId,classId:'9',subjectId:'s',classVersion:3,version:1,ids:['a']}).total,1);assert.equal(nine('Nepali').total,3);

const base='schools/'+schoolId,docs={[base]:{rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true},
 [base+'/exams/1st']:{schoolId,term:'1st'},[base+'/exams/2nd']:{schoolId,term:'2nd'},[base+'/class_roster_manifests/8']:manifest('8'),
 [base+'/subjects/sci']:subject('8','Science'),[base+'/subjects/old']:{...subject('8','Old'),active:false}};
for(const t of ['1st','2nd','3rd','final'])docs[base+'/mark_settings/8_sci_'+t]=settings();
docs[base+'/spark_reviewed_class_saves/8_sci_1st']={draft:{entries:{a:map.b,b:map.b,c:map.b}}};
const asked=[],load=duties=>loadMissingMarks({schoolId,duties,readDocument:async p=>{asked.push(p);return docs[p]??null}});
const duties=[{classId:'8',subjectId:'sci'},{classId:'8',subjectId:'old'},{classId:'8',subjectId:'attendance'},{classId:'UKG',subjectId:'play'}];
const names=async()=>(await load(duties)).terms.map(t=>[t.term,t.todo.length,t.done.length,t.left]);
assert.deepEqual(await names(),[['1st',0,1,0],['2nd',1,0,3]],'only examinations that were added');
assert.ok(!asked.some(p=>/attendance|UKG|play/.test(p)));
docs[base+'/spark_reviewed_class_saves/8_sci_3rd']={draft:{entries:{a:map.b}}};assert.equal((await names()).at(-1)[0],'3rd','marks already saved in it make a term count');
docs[base+'/school_settings/marks_reminder']={schoolId,off:['2nd','3rd']};assert.deepEqual((await names()).map(x=>x[0]),['1st']);
docs[base].academicWriteFrozen=true;assert.deepEqual(await names(),[]);docs[base].academicWriteFrozen=false;
docs[base].sparkAssignedTeacherInternalSaveEnabled=false;assert.equal((await load(duties)).available,false);
assert.deepEqual((await load([])).terms,[]);
console.log('PASS missing marks of a teacher by term, class and subject');
