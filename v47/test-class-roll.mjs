import assert from 'node:assert/strict';
import {withClassRolls,byClassList} from './class-roll.mjs';
import {withoutNepaliName} from './student-nepali-names.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
const kid=(id,name,more={})=>({id,schoolId:'11111111',class:'5',active:true,name,...more});
const list=[kid('a','sita Rai',{rollNo:'1'}),kid('b','Anita Rai',{rollNo:'9'}),kid('c','Bimal Karki',{active:false,rollNo:'2'}),kid('d','Bimal Karki'),kid('e','bimal karki'),kid('f','Zenith Old',{nameEnglish:'Aarav Rai'}),kid('g','Asha Rai',{class:'10'})];
const before=JSON.stringify(list),rolled=withClassRolls(list);
assert.equal(JSON.stringify(list),before,'the records themselves are not touched');
assert.deepEqual(rolled.map(s=>s.id),list.map(s=>s.id),'order is kept');
assert.deepEqual(Object.fromEntries(rolled.map(s=>[s.id,s.rollNo])),{f:'1',b:'2',d:'3',e:'4',a:'5',c:'',g:'1'});
assert.deepEqual([...rolled].sort(byClassList).map(s=>s.id),['f','b','d','e','a','c','g'],'class by class, A to Z, those who left last');
// A new student in the middle moves the ones after it; a deleted one closes the gap.
assert.equal(withClassRolls([...list,kid('h','Asha Rai')]).find(s=>s.id==='a').rollNo,'6');
assert.equal(withClassRolls(list.filter(s=>s.id!=='b')).find(s=>s.id==='a').rollNo,'4');
// Over several pages the whole class is numbered, not each page.
const many=Array.from({length:7},(_,i)=>kid('s'+i,'ABCDEFG'[6-i]+' Rai')),api={collection:()=>({}),where:()=>({}),orderBy:()=>({}),limit:n=>({n}),startAfter:id=>({after:id}),query:(_,...c)=>Object.assign({},...c),getDocs:async q=>({docs:many.filter(s=>!q.after||s.id>q.after).slice(0,q.n).map(s=>({id:s.id,data:()=>s}))})};
const roster=await loadCompleteClassRoster({db:{},api,actor:{uid:'u',role:'school_admin',active:true,schoolId:'11111111'},schoolId:'11111111',classId:'5',pageSize:3});
assert.deepEqual(roster.students.map(s=>s.rollNo),['7','6','5','4','3','2','1']);
assert.deepEqual(withoutNepaliName([kid('1','A B'),kid('2','C D',{studentNameNepali:'सी डी'}),kid('3','E F',{studentNameNepali:' '}),kid('4','G H',{active:false})]).map(s=>s.id),['1','3']);
console.log('PASS class list A to Z: roll number is the place in the whole class; records untouched');
