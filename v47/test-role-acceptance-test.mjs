import assert from 'node:assert/strict';
import {runRoleAcceptance} from './role-acceptance-test.mjs';
const schoolId='11111001',uid='private-user';
const base={schoolId,uid,assertSession(){},build:'abcdef0',readStudentCount:async()=>192,readDuties:async()=>[{classId:'1',subjectId:'private-math'}]};
const make=role=>({...base,role,readDocument:async path=>path==='schools/'+schoolId?{id:schoolId,active:true}:{schoolId,uid,active:true,role},routeAvailable:name=>role==='teacher'?['teacher-assigned-class','attendance','primary-assessment'].includes(name):['students','staff','attendance','subjects','marks-entry','mark-ledger','grade-ledger','grade-sheet'].includes(name)});
for(const role of ['teacher','viewer']){
 const r=await runRoleAcceptance(make(role));assert.equal(r.finalRoleVerified,true);assert.equal(r.readOperations,5);assert.equal(r.releaseCertified,false);assert.equal(r.publicationAllowed,false);assert.ok(r.rows.every(x=>x.status!=='FAIL'));assert.ok(r.rows.some(x=>x.status==='NOT TESTED'));for(const secret of [schoolId,uid,'private-math'])assert.ok(!JSON.stringify(r).includes(secret));
}
const drift=await runRoleAcceptance({...make('teacher'),routeAvailable:()=>true});assert.ok(drift.rows.some(x=>x.status==='FAIL'));
await assert.rejects(runRoleAcceptance({...make('viewer'),readDocument:make('teacher').readDocument}),/Role changed/);
await assert.rejects(runRoleAcceptance({...make('viewer'),readStudentCount:async()=>1002}),/Invalid bounded count/);
await assert.rejects(runRoleAcceptance({...make('teacher'),readDuties:async()=>[{classId:'unknown',subjectId:'x'}]}),/Invalid duties/);
await assert.rejects(runRoleAcceptance({...make('school_admin')}),/Teacher or Viewer required/);
console.log('PASS role acceptance bounded reads, role denial, duty menu scope, redaction and non-certification');
