// Real V47 Rules + real assigned-teacher Main Ledger service against invented records only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {createBackend,memoryStorage} from '../backend.mjs';
import {encode,decode} from '../values.mjs';
import {pgStorage,prepareDatabase} from '../pg-storage.mjs';
import {createExperimentalTeacherMarksReplay} from '../offline-teacher-marks-replay.mjs';
import {draftDigest,receiptMatches} from '../offline-replay-contract.mjs';
const rules=readFileSync(new URL('../../v47/firestore.rules',import.meta.url),'utf8'),schoolId='999990099',root='schools/'+schoolId,uid='invented_marks_teacher',otherUid='invented_other_teacher',scope={schoolId,uid};
const user=uid=>({auth:{uid,token:{sub:uid,email:uid+'@example.invalid',email_verified:true}}}),teacher=user(uid),other=user(otherUid),admin=user('invented_marks_admin'),boss={unrestricted:true,auth:null};
let pool,storage,now=Date.now();
if(process.env.SMSS_OFFLINE_TEST_PG==='1'){
  const pg=createRequire(import.meta.url)('pg');pool=new pg.Pool({host:'127.0.0.1',port:5432,user:'postgres',password:'postgres',database:'smss_offline_ci',max:6});await prepareDatabase(pool);storage=pgStorage(pool);
}else storage=memoryStorage();
const backend=createBackend({rules,storage,now:()=>now});
const factory=()=>createExperimentalTeacherMarksReplay({rules,storage,signingKey:new Uint8Array(32).fill(47),allowSchool:s=>s===schoolId,now:()=>now,ticketTtlMs:60000});
const replay=factory(),second=factory();
const seed=(path,data)=>backend.commit(boss,[{op:'set',path,data:encode(data)}]);
const read=async p=>(await backend.get(boss,[p]))[0];
const path=sel=>root+'/spark_reviewed_class_saves/'+sel.classId+'_'+sel.subjectId+'_'+sel.examId;
const sel={classId:'1',subjectId:'nepali',examId:'1st'},opt={classId:'9',subjectId:'optmath',examId:'2nd'};
const components=[{key:'th',name:'Theory',fullMarks:40}];
const school=extra=>seed(root,{id:schoolId,name:'Invented School',iemisCode:schoolId,active:true,rosterManifestMode:'ready',sparkReviewedClassSavesEnabled:true,sparkAssignedTeacherInternalSaveEnabled:true,...extra});
const roster=(s,version=1,ids=['pupil_A','pupil_B'])=>seed(root+'/class_roster_manifests/'+s.classId,{schoolId,classId:s.classId,version,ids});
const setting=(s,comps=components)=>seed(root+'/mark_settings/'+s.classId+'_'+s.subjectId+'_'+s.examId,{schoolId,...s,id:s.classId+'_'+s.subjectId+'_'+s.examId,active:true,components:comps});
const duty=(s,active=true,u=uid)=>seed(root+'/teacher_assignments/'+schoolId+':'+u+':'+s.classId+':'+s.subjectId,{schoolId,uid:u,classId:s.classId,subjectId:s.subjectId,active});
const mark=(n,id='pupil_A')=>({studentId:id,values:{th:n}}),absent={studentId:'pupil_B',isAbsent:true};
const basis=(s=sel,u=teacher)=>replay.teacherMarksBasis(u,{scope:{schoolId,uid:u.auth.uid},selection:s});
const draft=async(s=sel,rows=[mark(25),absent],u=teacher)=>({schema:1,id:randomUUID(),scope:{schoolId,uid:u.auth.uid},module:'marks',createdAt:now,basis:await basis(s,u),payload:{selection:s,drafts:rows}});
const receipt=async(d,r)=>assert(receiptMatches(r,d,await draftDigest(d)));
const denied=code=>e=>e?.code===code;
try{
  await school();
  for(const [u,role] of [[uid,'teacher'],[otherUid,'teacher'],['invented_marks_admin','school_admin']])await seed(root+'/members/'+u,{schoolId,uid:u,role,active:true});
  for(const [s,name] of [[sel,'Nepali'],[opt,'Optional I: Mathematics']]){
    await roster(s);await setting(s);await duty(s);await seed(root+'/subjects/'+s.subjectId,{schoolId,class:s.classId,name,active:true});
  }
  const elective=version=>seed(root+'/elective_roster_manifests/9_optmath',{schoolId,classId:'9',subjectId:'optmath',classVersion:1,version,ids:['pupil_A']});
  await elective(1);
  const d=await draft();
  assert.deepEqual(d.basis.studentIds,['pupil_A','pupil_B']);
  assert.equal(d.basis.expectedSaveRevision,0);
  const saved=await replay.replayTeacherMarks(teacher,d);await receipt(d,saved);
  assert.equal(saved.result.saveRevision,1);assert.equal(saved.result.official,false);assert.equal(saved.result.publicationAllowed,false);
  const v=(await read(path(sel))).version,ledger=decode((await read(path(sel))).data);
  assert.equal(ledger.draft.entries.pupil_A.values.th,25);assert.equal(ledger.draft.entries.pupil_B.isAbsent,true);assert.equal(ledger.draft.entries.pupil_B.values,null);
  assert.deepEqual(await second.replayTeacherMarks(teacher,d),saved);assert.equal((await read(path(sel))).version,v);
  const first=await draft(sel,[mark(26),absent]),secondDraft=await draft(sel,[mark(27),absent]);
  const out=await Promise.allSettled([replay.replayTeacherMarks(teacher,first),second.replayTeacherMarks(teacher,secondDraft)]);
  assert.equal(out.filter(x=>x.status==='fulfilled').length,1);assert.equal(out.find(x=>x.status==='rejected').reason.code,'aborted');
  const newest=decode((await read(path(sel))).data);assert.equal(newest.saveRevision,2);
  assert.deepEqual(await replay.replayTeacherMarks(teacher,d),saved);assert.equal(decode((await read(path(sel))).data).saveRevision,2);
  assert.equal((await basis()).rows.length,2);
  for(const rows of [[mark(41),absent],[mark(20)],[mark(20),mark(21,'wrong_pupil')]]){
    const bad=await draft(sel,rows);await assert.rejects(replay.replayTeacherMarks(teacher,bad),denied('invalid-argument'));
  }
  assert.equal(decode((await read(path(sel))).data).saveRevision,2);
  const badId={...d,payload:{...d.payload,drafts:[mark(28),absent]}};
  await assert.rejects(replay.replayTeacherMarks(teacher,badId),denied('aborted'));
  console.log('PASS assigned-teacher original Main Ledger: full roster, absent row, component maxima, revision CAS, lost response and concurrent devices');

  const optDraft=await draft(opt,[mark(35)]);assert.deepEqual(optDraft.basis.studentIds,['pupil_A']);
  const optional=await replay.replayTeacherMarks(teacher,optDraft);assert.equal(optional.result.rosterCount,1);
  assert.deepEqual(Object.keys(decode((await read(path(opt))).data).draft.entries),['pupil_A']);
  const invalidOpt=await draft(opt,[mark(36),absent]);await assert.rejects(replay.replayTeacherMarks(teacher,invalidOpt),denied('invalid-argument'));
  const oldOpt=await draft(opt,[mark(36)]);await elective(2);await assert.rejects(replay.replayTeacherMarks(teacher,oldOpt),denied('aborted'));
  const oldSetting=await draft();await setting(sel,[{...components[0],fullMarks:50}]);await setting(sel);await assert.rejects(replay.replayTeacherMarks(teacher,oldSetting),denied('aborted'));
  const oldRoster=await draft();await roster(sel,2);await assert.rejects(replay.replayTeacherMarks(teacher,oldRoster),denied('aborted'));await roster(sel,1);
  const revoked=await draft();await duty(sel,false);await assert.rejects(replay.replayTeacherMarks(teacher,revoked),denied('permission-denied'));await duty(sel);
  await assert.rejects(replay.teacherMarksBasis(other,{scope:{schoolId,uid:otherUid},selection:sel}),denied('permission-denied'));
  await assert.rejects(replay.teacherMarksBasis(admin,{scope:{schoolId,uid:admin.auth.uid},selection:sel}),denied('permission-denied'));
  await assert.rejects(replay.replayTeacherMarks(other,d),denied('permission-denied'));
  const frozen=await draft();await school({academicWriteFrozen:true});await assert.rejects(replay.replayTeacherMarks(teacher,frozen),denied('permission-denied'));await school();
  const expired=await draft();now+=61000;await assert.rejects(replay.replayTeacherMarks(teacher,expired),denied('failed-precondition'));
  console.log('PASS elective subset, changed roster/settings/assignment, frozen school, expiry, and Admin path deliberately excluded');
  console.log('PASS offline teacher marks replay ('+(pool?'PostgreSQL':'memory')+')');
}finally{await pool?.end();}
