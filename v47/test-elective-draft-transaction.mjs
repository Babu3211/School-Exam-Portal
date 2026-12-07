import assert from 'node:assert/strict';
import {readElectiveDraftCatalogue,recheckElectiveDraftRoster,readNebSubjectAssignmentEvidence} from './elective-draft-transaction.mjs';
import {selectSubjectDraftRoster,subjectDraftLoadedContext} from './elective-roster-display.mjs';
const schoolId='12345',classId='10',subjectId='opt_a',root='schools/'+schoolId;
const docs=new Map();
const put=(c,id,d)=>docs.set(root+'/'+c+'/'+id,{schoolId,class:classId,active:true,...d});
put('subjects','opt_a',{name:'Optional I A'});put('subjects','opt_b',{name:'Optional I B'});put('students','a',{optionalSubject1:'Optional I A'});put('students','b',{optionalSubject1:'Optional I B'});
const snap=path=>({id:path.split('/').at(-1),ref:{path},exists:()=>docs.has(path),data:()=>structuredClone(docs.get(path))});
const api={doc:(_,...parts)=>parts.join('/'),collection:(_,...parts)=>parts.join('/'),query:(path,...constraints)=>path,where:()=>null,orderBy:()=>null,limit:()=>null,getDocsFromServer:async path=>({docs:[...docs.keys()].filter(p=>p.startsWith(path+'/')).sort().map(snap)})};
const check=()=>{},roster={mode:'ready',version:1,studentIds:['a','b'],count:2},base={db:{},api,schoolId,classId,subjectId,roster,check};
const catalogue=await readElectiveDraftCatalogue(base),get=async p=>snap(p);
const review=()=>recheckElectiveDraftRoster({...base,get,catalogue});
const result=await review();assert.deepEqual(result.studentIds,['a']);
put('students','b',{optionalSubject1:'Optional I A'});assert.deepEqual((await review()).studentIds,['a','b']);
put('students','b',{optionalSubject1:''});await assert.rejects(review(),/incomplete/);
put('students','b',{optionalSubject1:'Optional I B',active:false});await assert.rejects(review(),/changed/);
put('students','b',{optionalSubject1:'Optional I B',schoolId:'99999'});await assert.rejects(review(),/changed/);
put('students','b',{optionalSubject1:'Optional I B'});put('subjects','opt_b',{name:'Optional I A'});await assert.rejects(review(),/catalogue changed/);
const selected=selectSubjectDraftRoster(roster,{complete:true,count:1,studentIds:['a'],students:[{id:'a'}]});
assert.deepEqual(subjectDraftLoadedContext(selected,{components:[]}),{rosterVersion:1,components:[],electiveStudentIds:['a']});
assert.throws(()=>selectSubjectDraftRoster({...roster,mode:'legacy'},{complete:true,count:1}),{code:'smss/elective-roster-required'});
assert.throws(()=>selectSubjectDraftRoster(roster,{complete:false,count:1}),{code:'smss/elective-roster-required'});
console.log('PASS compact elective Draft transaction evidence, changed choices, tenant and catalogue guards');

for(const cls of ['11','12']){
 const subjectId='custom_'+cls,prefix=root+'/subject_assignments/',a=prefix+'a:'+subjectId,b=prefix+'b:'+subjectId;
 docs.set(a,{schoolId,class:cls,studentId:'a',subjectId});docs.delete(b);
 const args={db:{},api,get,schoolId,classId:cls,subjectId,studentIds:['a','b'],check};
 assert.deepEqual((await readNebSubjectAssignmentEvidence(args)).studentIds,['a']);
 docs.set(b,{schoolId,class:cls,studentId:'b',subjectId,active:false});
 assert.deepEqual((await readNebSubjectAssignmentEvidence(args)).studentIds,['a']);
 docs.set(b,{schoolId,class:cls,studentId:'b',subjectId,active:true});
 assert.deepEqual((await readNebSubjectAssignmentEvidence(args)).studentIds,['a','b']);
 docs.set(b,{schoolId:'99999',class:cls,studentId:'b',subjectId});
 await assert.rejects(readNebSubjectAssignmentEvidence(args),/Invalid NEB assignment record/);
 docs.delete(b);docs.delete(a);
}
console.log('PASS NEB exact assigned-subject evidence: missing, inactive, concurrent additions and foreign scope');
