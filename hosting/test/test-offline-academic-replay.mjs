// Invented records only, original V47 Rules + original daily attendance save services.
// Run with SMSS_OFFLINE_TEST_PG=1 only against the disposable PostgreSQL CI database.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {randomUUID} from 'node:crypto';
import {Readable} from 'node:stream';
import {createRequire} from 'node:module';
import {createBackend,memoryStorage} from '../backend.mjs';
import {encode,decode} from '../values.mjs';
import {createAccounts,memoryAccounts} from '../accounts.mjs';
import {createService} from '../service.mjs';
import {pgStorage,prepareDatabase} from '../pg-storage.mjs';
import {createExperimentalAcademicReplay,experimentalOfflineHandlers} from '../offline-academic-replay.mjs';
import {draftDigest,receiptMatches} from '../offline-replay-contract.mjs';

const rules=readFileSync(new URL('../../v47/firestore.rules',import.meta.url),'utf8');
const schoolId='999990001', otherSchool='999990002', root='schools/'+schoolId;
const adminUid='invented_admin',teacherUid='invented_teacher',viewerUid='invented_viewer',otherUid='invented_other';
const user=uid=>({auth:{uid,token:{sub:uid,email:uid+'@example.invalid',email_verified:true}}});
const boss={unrestricted:true,auth:null},admin=user(adminUid),teacher=user(teacherUid),viewer=user(viewerUid),other=user(otherUid);
let pool,storage,now=Date.now();
if(process.env.SMSS_OFFLINE_TEST_PG==='1'){
  const pg=createRequire(import.meta.url)('pg');
  pool=new pg.Pool({host:'127.0.0.1',port:5432,user:'postgres',password:'postgres',database:'smss_offline_ci',max:6});
  await prepareDatabase(pool);
  storage=pgStorage(pool);
}else storage=memoryStorage();
const real=createBackend({rules,storage,now:()=>now});
const signingKey=new Uint8Array(32).fill(47);
const factory=(extra={})=>createExperimentalAcademicReplay({rules,storage,signingKey,allowSchool:s=>[schoolId,otherSchool].includes(s),now:()=>now,ticketTtlMs:60000,...extra});
const replay=factory(), secondServer=factory();
const seed=async(path,data)=>real.commit(boss,[{op:'set',path,data:encode(data)}]);
const read=async p=>(await real.get(boss,[p]))[0];
const attendancePath=(date,id='pupil_1')=>root+'/attendance/'+date+'_'+id;
const scope=uid=>({schoolId,uid});
const row=(date,present=true,id='pupil_1')=>({studentId:id,class:'8',date,present});
const newDraft=async(u,entry,id=randomUUID(),s=scope(u.auth.uid))=>({schema:1,id,scope:s,module:'attendance',createdAt:now,basis:await replay.attendanceBasis(u,{scope:s,entry}),payload:entry});
const verify=async(d,receipt)=>assert(receiptMatches(receipt,d,await draftDigest(d)));
const errorCode=code=>e=>e?.code===code;
const reject=async(p,code)=>assert.rejects(p,errorCode(code));
const privatePath=async()=>{
  const paths=await (pool?pool.query("select path from smss_records where parent = '__smss_offline_receipts__'").then(x=>x.rows.map(r=>r.path)):Promise.resolve([...storage.docs.keys()].filter(p=>p.startsWith('__smss_offline_receipts__/'))));
  return paths[0];
};

try{
  for(const sid of [schoolId,otherSchool])await seed('schools/'+sid,{id:sid,name:'Invented School',iemisCode:sid,active:true});
  const member=(sid,uid,role,active=true)=>seed('schools/'+sid+'/members/'+uid,{schoolId:sid,uid,role,active});
  await member(schoolId,adminUid,'school_admin');await member(schoolId,teacherUid,'teacher');await member(schoolId,viewerUid,'viewer');await member(otherSchool,otherUid,'school_admin');
  const student=(id,klass='8',active=true)=>seed(root+'/students/'+id,{schoolId,id,class:klass,active,nameEnglish:'Invented Pupil'});
  await student('pupil_1');await student('pupil_2');
  const assignment=active=>seed(root+'/teacher_assignments/'+schoolId+':'+teacherUid+':8:attendance',{schoolId,uid:teacherUid,classId:'8',subjectId:'attendance',active});
  await assignment(true);
  const data=async(d)=>decode((await read(attendancePath(d))).data);
  const setOnline=async (date,present)=>real.commit(admin,[{op:'set',path:attendancePath(date),data:encode({...row(date,present),schoolId})}]);

  // Original online save still works. New offline operation only accepts a signed reviewed basis.
  const d1=await newDraft(admin,row('2027-01-01',true));
  assert.equal(d1.basis.expectedPresent,null);
  const receipt=await replay.replayAttendance(admin,d1);await verify(d1,receipt);
  assert.deepEqual(await data('2027-01-01'),{...row('2027-01-01',true),schoolId});
  const firstVersion=(await read(attendancePath('2027-01-01'))).version;
  assert.deepEqual(await secondServer.replayAttendance(admin,d1),receipt);
  assert.equal((await read(attendancePath('2027-01-01'))).version,firstVersion);
  // Lost response and retry after a later legitimate online edit: never overwrite or duplicate.
  await setOnline('2027-01-01',false);
  const laterVersion=(await read(attendancePath('2027-01-01'))).version;
  assert.deepEqual(await secondServer.replayAttendance(admin,d1),receipt);
  assert.equal((await data('2027-01-01')).present,false);
  assert.equal((await read(attendancePath('2027-01-01'))).version,laterVersion);
  // A reused operation ID with different input is refused.
  await reject(replay.replayAttendance(admin,{...d1,payload:row('2027-01-01',false)}),'aborted');
  const privateReceiptPath=await privatePath();assert(privateReceiptPath);
  await reject(real.get(admin,[privateReceiptPath]),'invalid-argument');
  await reject(real.commit(admin,[{op:'set',path:privateReceiptPath,data:{fake:true}}]),'invalid-argument');

  // Two devices start from the same baseline. Even when the value changes back, exact versions
  // detect it; the old draft is retained instead of replacing the newer value.
  await setOnline('2027-01-02',true);
  const stale=await newDraft(admin,row('2027-01-02',false));
  await setOnline('2027-01-02',false);await setOnline('2027-01-02',true);
  await reject(replay.replayAttendance(admin,stale),'aborted');
  assert.equal((await data('2027-01-02')).present,true);
  const concurrently=await newDraft(teacher,row('2027-01-03',true));
  const pair=await Promise.all([replay.replayAttendance(teacher,concurrently),secondServer.replayAttendance(teacher,concurrently)]);
  assert.deepEqual(pair[0],pair[1]);await verify(concurrently,pair[0]);
  const a=await newDraft(admin,row('2027-01-04',true)), b=await newDraft(teacher,row('2027-01-04',false));
  const r=await Promise.allSettled([replay.replayAttendance(admin,a),secondServer.replayAttendance(teacher,b)]);
  assert.equal(r.filter(x=>x.status==='fulfilled').length,1);
  assert.equal(r.find(x=>x.status==='rejected').reason.code,'aborted');
  // Same value/no-op receipt must not bump the academic record.
  const noChange=await newDraft(admin,row('2027-01-01',false));
  const v=(await read(attendancePath('2027-01-01'))).version;
  const same=await replay.replayAttendance(admin,noChange);assert.equal(same.result.changed,false);
  assert.equal((await read(attendancePath('2027-01-01'))).version,v);
  console.log('PASS real V47 rules: admin/assigned teacher, receipt replay, lost response, ABA or concurrent conflict, no-op');

  // Security and validation cases. All operations remain school/user-scoped.
  const d=await newDraft(teacher,row('2027-01-05',true));
  await reject(replay.replayAttendance(admin,d),'permission-denied');
  await reject(replay.attendanceBasis(viewer,{scope:scope(viewerUid),entry:row('2027-01-05')}),'permission-denied');
  await reject(replay.attendanceBasis(other,{scope:scope(otherUid),entry:row('2027-01-05')}),'permission-denied');
  await reject(replay.replayAttendance({auth:null},d),'permission-denied');
  await reject(replay.replayAttendance(teacher,{...d,basis:{...d.basis,expectedPresent:true}}),'permission-denied');
  await reject(replay.replayAttendance(teacher,{...d,payload:row('2027-01-06')}),'invalid-argument');
  await reject(replay.replayAttendance(teacher,{...d,module:'marks'}),'invalid-argument');
  await assignment(false);await reject(replay.replayAttendance(teacher,d),'permission-denied');
  await assignment(true);
  const revoked=await newDraft(teacher,row('2027-01-06'));
  await member(schoolId,teacherUid,'teacher',false);await reject(replay.replayAttendance(teacher,revoked),'permission-denied');
  await member(schoolId,teacherUid,'teacher');
  const moved=await newDraft(admin,row('2027-01-07'));await student('pupil_1','9');
  await reject(replay.replayAttendance(admin,moved),'permission-denied');await student('pupil_1');
  const exp=await newDraft(admin,row('2027-01-08'));now+=61000;
  await reject(replay.replayAttendance(admin,exp),'failed-precondition');
  assert.equal((await read(attendancePath('2027-01-08'))).version,'0');
  assert.deepEqual(await replay.replayAttendance(admin,d1),receipt);
  const gate=factory({allowSchool:()=>false});await reject(gate.attendanceBasis(admin,{scope:scope(adminUid),entry:row('2027-01-09')}),'permission-denied');
  console.log('PASS signed basis/expiry, inactive membership/assignment, wrong school/account, invalid scopes, private receipts');

  // If the final storage write fails before committing, neither the academic row nor its receipt
  // survives. The identical retry can then commit once. Original Save stages its write first.
  const failureDraft=await newDraft(admin,row('2027-01-09'));
  let failOnce=true;
  const faulty={transaction:(readOnly,work)=>storage.transaction(readOnly,tx=>work({...tx,write:async map=>{
    if(failOnce&&map.has(attendancePath('2027-01-09'))){failOnce=false;throw Error('simulated failure before commit');}return tx.write(map);
  }}))};
  await assert.rejects(factory({storage:faulty}).replayAttendance(admin,failureDraft),/simulated failure/);
  assert.equal((await read(attendancePath('2027-01-09'))).version,'0');
  await verify(failureDraft,await replay.replayAttendance(admin,failureDraft));
  console.log('PASS atomic data + receipt, failed storage and retry');

  // Exercise the actual same-origin service dispatcher and authenticated account token.
  const accounts=createAccounts({store:memoryAccounts(),now:()=>now});
  const password='synthetic-only-password-47';
  await accounts.create({uid:adminUid,email:adminUid+'@example.invalid',password});
  const service=createService({backend:real,accounts,more:experimentalOfflineHandlers(replay)});
  const unchangedService=createService({backend:real,accounts});
  async function http(s,name,body,token){
    const req=Object.assign(Readable.from([Buffer.from(JSON.stringify(body))]),{method:'POST',url:'/__smss/'+name,headers:{'content-type':'application/json',...(token?{authorization:'Bearer '+token}:{})}});
    return new Promise((resolve,reject)=>{let status;s(req,{headersSent:false,writeHead(n){status=n;},end(b){resolve({status,body:JSON.parse(b)});}}).catch(reject);});
  }
  const login=await http(service,'accounts:signInWithPassword',{email:adminUid+'@example.invalid',password});assert.equal(login.status,200);
  const token=login.body.token, request={scope:scope(adminUid),entry:row('2027-01-10')};
  assert.equal((await http(unchangedService,'offline:attendanceBasis',request,token)).status,404);
  assert.equal((await http(service,'offline:attendanceBasis',request)).status,401);
  const basis=await http(service,'offline:attendanceBasis',request,token);assert.equal(basis.status,200);
  const httpDraft={schema:1,id:randomUUID(),scope:request.scope,module:'attendance',createdAt:now,basis:basis.body,payload:request.entry};
  const confirmed=await http(service,'offline:attendanceReplay',httpDraft,token);assert.equal(confirmed.status,200);await verify(httpDraft,confirmed.body);
  await http(service,'accounts:signOut',{},token);assert.equal((await http(service,'offline:attendanceReplay',httpDraft,token)).status,401);
  console.log('PASS optional HTTP handler, actual login/logout, default handler unmodified');
  console.log('PASS offline academic replay ('+(pool?'PostgreSQL':'memory')+')');
}finally{await pool?.end();}
