import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runAdminSystemTest,systemTestReportText} from './admin-system-test.mjs';
const schoolId='300160003',uid='test-admin';let calls=0,changed=false;
const ctx={schoolId,uid,role:'school_admin',build:'abcdef0',assertSession(){if(changed)throw Error('Session changed')},
 readDocument:async path=>{calls++;if(path==='schools/'+schoolId)return {id:schoolId,active:true};if(path.endsWith('/members/'+uid))return {schoolId,uid,active:true,role:'school_admin'};const classId=path.split('/').pop();return {schoolId,classId,version:1,ids:['private-student-id']}},
 list:async(name,filters,cap)=>{calls++;assert.equal(cap,31);const cls=filters[0][1];return name==='subjects'?[{id:'s',schoolId,class:cls,active:true,name:'private subject'}]:[{id:cls+'_s_1st',schoolId,classId:cls,subjectId:'s',examId:'1st',active:true,components:[{key:'theory',name:'Theory',fullMarks:50}]}]},
 readCount:async(name,filters,cap)=>{calls++;assert.equal(cap,1001);return 2},routeAvailable:()=>true};
for(const role of ['teacher','viewer',null]){const before=calls;await assert.rejects(runAdminSystemTest({...ctx,role}),/School Admin/);assert.equal(calls,before)}
const report=await runAdminSystemTest(ctx);assert.equal(report.finalAdminVerified,true);assert.equal(report.serverRequests,calls);assert.ok(calls<=20);assert.ok(report.rows.filter(r=>r.kind==='synthetic').every(r=>r.status==='PASS'));assert.equal(report.rows.filter(r=>r.kind==='synthetic').length,4);assert.ok(report.rows.some(r=>r.status==='NOT TESTED'));assert.equal(report.publicationAllowed,false);assert.equal(report.releaseCertified,false);
const out=systemTestReportText(report);for(const value of [schoolId,uid,'private-student-id','private subject'])assert.ok(!out.includes(value));
let reads=0;const stopped=await runAdminSystemTest({...ctx,readCount:async()=>{reads++;throw Object.assign(Error('private data'),{code:'resource-exhausted'})}});assert.equal(reads,1);assert.equal(stopped.finalAdminVerified,false);assert.equal(stopped.rows.filter(r=>r.kind==='live-read').length,1);assert.ok(!systemTestReportText(stopped).includes('private data'));assert.ok(systemTestReportText(stopped).includes('resource-exhausted'));
await assert.rejects(runAdminSystemTest({...ctx,readCount:async()=>{changed=true;return 1}}),/Session changed/);changed=false;
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8'),consoleSource=readFileSync(new URL('./dashboard-console.mjs',import.meta.url),'utf8');
assert.match(html,/id="adminSystemTest"[^>]*hidden/);assert.match(consoleSource,/adminSystemTest.*hidden=.*school_admin/);assert.match(consoleSource,/runAdminSystemTest\(/);assert.match(consoleSource,/getCountFromServer\(query\)/);assert.match(consoleSource,/getDocFromServer\(api.doc\(db/);
console.log('PASS Admin-only bounded read-only system report, sample validation, redaction, quota stop and session invalidation');
