import assert from 'node:assert/strict';
import {arrangeRegisteredPicker,reportSubjectNames} from './registered-subject-picker.mjs';
import {selectConfiguredSubjects} from './configured-subject-scope.mjs';
const schoolId='12345678',classId='3',examId='1st';
const subjects=['Nepali','Science','Hamro Serofero','Computer Science','Environment Science'].map((name,i)=>({id:'s'+i,schoolId,class:classId,name,active:i!==4}));
const settings=[0,2,3].map(i=>({id:'3_s'+i+'_1st',classId,schoolId,examId,active:true,subjectId:'s'+i,components:[
 {key:'count',name:'No. of Learning Achievement',fullMarks:10},
 {key:'got',name:'Obtained Learning Achievement',fullMarks:40}
]}));
const inventory=selectConfiguredSubjects({schoolId,classId,examId,subjects,settings});
const scopes=inventory.subjects.map(s=>({context:{subjectId:s.id},name:s.name}));
const labels=scopes.map((s,i)=>({index:i,name:s.name}));
const picker={querySelectorAll:()=>labels.map((l,i)=>({dataset:{gridSubject:String(i)},closest:()=>l})),ownerDocument:{createElement:tag=>({tag,setAttribute(k,v){this[k]=v}})},append(...items){this.items=items}};
const render=()=>arrangeRegisteredPicker(picker,inventory.registeredSubjects,scopes,inventory.unconfiguredSubjects);
render();
assert.deepEqual(picker.items.map(x=>x.index),[0,undefined,1,2]);
assert.equal(picker.items[1].tag,'span');
assert.equal(picker.items[1].textContent,'Science');assert.equal(picker.items[1].title,'Assessment Settings आवश्यक');assert.match(picker.items[1]['aria-label'],/Science.*Assessment Settings/);
assert.equal(picker.items[3],labels[2]);
assert.equal(picker.items.length,4);
inventory.registeredSubjects[1].name='School Science';
render();assert.equal(picker.items[1].textContent,'School Science');
assert.match(reportSubjectNames(['School Science'],1),/School Science/);
assert.equal(reportSubjectNames(['School Science'],2),'');
assert.equal(reportSubjectNames(['a\nb'],1),'');
assert.throws(()=>selectConfiguredSubjects({schoolId,classId,examId,subjects:[...subjects,{...subjects[1],schoolId:'87654321'}],settings}));
assert.throws(()=>arrangeRegisteredPicker(picker,inventory.registeredSubjects.slice(1),scopes,inventory.unconfiguredSubjects));
console.log('PASS Class 3 active subjects, named missing Settings, school rename, inactive subjects, input index and identity checks');
