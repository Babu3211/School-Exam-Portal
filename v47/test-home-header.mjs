import assert from 'node:assert/strict';
import {signedInName,firstLetter,cleanName,realName,knownNames} from './signed-in-name.mjs';
import {teacherNotices,schoolNotices,loadSchoolNotices} from './home-notices.mjs';
const sid='12345678',base='schools/'+sid+'/';
const name=async({role='teacher',user={email:'a@example.invalid'},docs={},staff=[]})=>signedInName({member:{uid:'uid_1',schoolId:sid,role},user,readDocument:async p=>{if(docs[p]==='denied')throw Error('permission-denied');return docs[p]??null},find:async(f,v)=>staff.filter(s=>s[f]===v)});
const person=(id,nameEnglish,more)=>({id,schoolId:sid,nameEnglish,name:nameEnglish,...more});
assert.deepEqual(await name({user:{displayName:'  Invented   Person ',email:'a@example.invalid'}}),{name:'Invented Person',certain:true});
assert.deepEqual(await name({staff:[person('s1','Linked Teacher',{authUid:'uid_1'})]}),{name:'Linked Teacher',certain:true});
assert.deepEqual(await name({staff:[person('s2','Same Email',{email:'a@example.invalid'})]}),{name:'Same Email',certain:true});
// Never another person's name: a shared address, or a record that belongs to another login.
assert.deepEqual(await name({staff:[person('s2','One',{email:'a@example.invalid'}),person('s3','Two',{email:'a@example.invalid'})]}),{name:'',certain:false});
assert.deepEqual(await name({staff:[person('s2','Other',{email:'a@example.invalid',authUid:'uid_2'})]}),{name:'',certain:false});
assert.deepEqual(await name({role:'school_admin',docs:{[base+'user_roles/uid_1']:{schoolId:sid,uid:'uid_1',displayName:'Old Name',staffDocId:'s9'},[base+'staff/s9']:{schoolId:sid,nameEnglish:'Staff Name',name:'Staff Name'}}}),{name:'Staff Name',certain:true});
assert.deepEqual(await name({role:'school_admin',docs:{[base+'user_roles/uid_1']:{schoolId:sid,uid:'uid_1',displayName:'Old Name'}}}),{name:'Old Name',certain:true});
assert.deepEqual(await name({docs:{[base+'school_settings/member_names']:{schoolId:sid,names:{uid_1:'Own Name'}}}}),{name:'Own Name',certain:true});
assert.deepEqual(await name({role:'school_admin',docs:{[base+'user_roles/uid_1']:'denied',[base+'school_settings/member_names']:'denied'}}),{name:'',certain:false});
// No part of the email is ever shown as a name, wherever it is written.
for(const wrong of ['a','A','a@example.invalid','other@example.invalid'])assert.deepEqual(await name({user:{displayName:wrong,email:'a@example.invalid'}}),{name:'',certain:false});
assert.deepEqual(await name({role:'school_admin',docs:{[base+'user_roles/uid_1']:{schoolId:sid,uid:'uid_1',displayName:'a',email:'a@example.invalid'}}}),{name:'',certain:false});
assert.deepEqual(await name({docs:{[base+'school_settings/member_names']:{schoolId:sid,known:{uid_1:'Known Name'}}}}),{name:'Known Name',certain:true});
assert.deepEqual(await name({docs:{[base+'school_settings/member_names']:{schoolId:'other',known:{uid_1:'Known Name'}}}}),{name:'',certain:false});
assert.equal(realName('Ram Rai','ram@example.invalid'),'Ram Rai');
assert.deepEqual(knownNames({schoolId:sid,staff:[person('s1','Linked',{authUid:'uid_1'}),person('s2','From V46')],roles:[{id:'uid_2',schoolId:sid,staffDocId:'s2',email:'b@example.invalid'},{id:'uid_3',schoolId:sid,email:'c@example.invalid'},{id:'uid_4',schoolId:sid,displayName:'d',email:'d@example.invalid'},{id:'uid_5',schoolId:'other',displayName:'Else'}]}),{uid_1:'Linked',uid_2:'From V46'});
assert.equal(cleanName('  क  ख '),'क ख');assert.equal(firstLetter('किरण'),'कि');assert.equal(firstLetter('ram'),'R');assert.equal(firstLetter(''),'');

const row=(classId,subject,state,more={})=>({classId,subjectId:'s'+subject,subject,state,entered:0,total:2,left:2,...more});
const terms=[{term:'1st',name:'First Term 2083',todo:[row('10','Science','todo',{entered:1,left:1}),row('8','Nepali','todo')],admin:[row('8','English','admin')]}];
assert.deepEqual(teacherNotices(terms).map(n=>[n.title,n.classId,n.subjectId,n.term]),[['Class 10 — Science','10','sScience','1st'],['Class 8 — Nepali','8','sNepali','1st']]);
assert.deepEqual(schoolNotices(terms).map(n=>[n.title,n.detail]),[['Class 8 — First Term 2083','2 विषयको अङ्क बाँकी: Nepali, English।'],['Class 10 — First Term 2083','1 विषयको अङ्क बाँकी: Science (1/2)।']]);
assert.deepEqual(schoolNotices([]),[]);
// Subjects and full marks come from the lists, never one by one; no more than the allowed number of reads run together.
const docs={['schools/'+sid]:{rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true},[base+'exams/1st']:{schoolId:sid,term:'1st'},[base+'class_roster_manifests/8']:{schoolId:sid,classId:'8',version:1,ids:['a','b'],names:{a:'A',b:'B'}}};
const subjects=Array.from({length:30},(_,i)=>({id:'x'+i,schoolId:sid,class:'8',name:'Subject '+i,active:i!==29})),settings=subjects.map(s=>({id:'8_'+s.id+'_1st',schoolId:sid,active:true,components:[{key:'theory',fullMarks:50}]}));
docs[base+'spark_reviewed_class_saves/8_x0_1st']={schoolId:sid,rosterVersion:1,draft:{entries:{a:{values:{theory:1}},b:{values:{theory:2}}}}};
let running=0,most=0;const asked=[];
const read=async p=>{asked.push(p);most=Math.max(most,++running);await new Promise(r=>setTimeout(r,1));running--;return docs[p]??null};
const found=await loadSchoolNotices({schoolId:sid,readDocument:read,list:async n=>n==='subjects'?subjects:settings,atOnce:5});
assert.equal(found.length,1);assert.match(found[0].detail,/^28 विषय/);assert.ok(!/Subject 0[,।]|Subject 29/.test(found[0].detail));assert.ok(most<=5);assert.ok(!asked.some(p=>/\/(?:subjects|mark_settings)\//.test(p)));
await assert.rejects(loadSchoolNotices({schoolId:sid,readDocument:read,list:async n=>n==='subjects'?subjects:settings,assertSession:()=>{throw Error('School session changed')}}));
console.log('PASS name in the greeting, notices and their number');
