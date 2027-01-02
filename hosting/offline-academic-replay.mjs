// Experimental own-hosting replay server. NOT registered by hosting/server.mjs.
// Every academic read/write goes through the existing V47 Rules and original attendance Save
// functions. The private receipt and staged writes commit atomically in one storage transaction.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {createBackend} from './backend.mjs';
import {fail,decode} from './values.mjs';
import * as api from './firestore.mjs';
import {validateAttendance,verifyPriorDailyAttendance,saveReviewedSchoolAttendance} from '../v47/attendance-service.mjs';
import {teacherAttendanceAssignmentId,saveAssignedTeacherAttendance} from '../v47/teacher-attendance-service.mjs';
import {isActiveEnrolledStudent} from '../v47/student-enrollment-status.mjs';
import {canonicalJson,checkedScope,checkedDraft,REPLAY_SCHEMA} from './offline-replay-contract.mjs';
const BASIS_SCHEMA='smss-v47-offline-attendance-basis-v1', MAX_TTL=24*60*60*1000;
const HASH=x=>createHash('sha256').update(x).digest('hex');
const exact=(a,b)=>canonicalJson(a)===canonicalJson(b);
export const privateReceipt=(scope,id)=>'__smss_offline_receipts__/'+HASH(canonicalJson([scope,id]));
const denied=()=>fail('permission-denied','Active authorized school session required');
const conflict=()=>fail('aborted','Offline review is stale; reload and review before saving.');
const invalid=()=>fail('invalid-argument','Invalid offline academic request.');
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
function scopeOf(scope){try{return checkedScope(scope);}catch{throw invalid();}}
function attendance(input) {
  try {
    if(!plain(input)||Object.keys(input).sort().join(',')!=='class,date,present,studentId')throw invalid();
    return validateAttendance(input);
  }catch{throw invalid();}
}
function entryIdentity(input){return {studentId:input.studentId,class:input.class,date:input.date};}
// Staging avoids a partial commit even in memoryStorage (whose writes otherwise apply immediately).
// No unrestricted backend user is created here. Only the server-owned receipt bypasses public
// record paths, and the one academic target has to pass the original Rules.
export function stagedBackend(rules,tx,target,now){
  const staged=new Map();let writeCount=0;
  const proxy={
    async read(paths){
      const found=new Map(await tx.read(paths));
      for(const p of paths)if(staged.has(p))found.set(p,{path:p,data:staged.get(p),version:'staged'});
      return found;
    },
    async list(){throw invalid();},
    async write(after){
      if(!after.size)return;
      if(++writeCount!==1||after.size!==1||!after.has(target)||after.get(target)===null)throw invalid();
      staged.set(target,after.get(target));
    }
  };
  return {staged,backend:createBackend({rules,storage:{transaction:(_readOnly,work)=>work(proxy)},now})};
}
export function connection(backend,user,target){
  return new api.Firestore(async (op,b)=>{
    if(op==='get')return backend.get(user,b.paths);
    if(op==='commit'){
      if(!Array.isArray(b.writes)||b.writes.some(w=>w.op!=='verify'&&(!['set','update'].includes(w.op)||w.path!==target)))throw invalid();
      return backend.commit(user,b.writes);
    }
    throw invalid();
  });
}
async function context(backend,user,scope,entry){
  if(user?.auth?.uid!==scope.uid)throw denied();
  const base='schools/'+scope.schoolId,target=base+'/attendance/'+entry.date+'_'+entry.studentId;
  const paths={school:base,member:base+'/members/'+scope.uid,student:base+'/students/'+entry.studentId,target};
  const raw=await backend.get(user,Object.values(paths));
  const values=Object.fromEntries(Object.keys(paths).map((k,i)=>[k,raw[i]]));
  const data=k=>values[k].data===undefined?null:decode(values[k].data);
  const school=data('school'),member=data('member'),student=data('student'),prior=data('target');
  if(school?.id!==scope.schoolId||school.active!==true||member?.uid!==scope.uid||member.schoolId!==scope.schoolId||member.active!==true||!['school_admin','teacher'].includes(member.role))throw denied();
  if(!student||student.schoolId!==scope.schoolId||student.class!==entry.class||!isActiveEnrolledStudent(student))throw denied();
  const role=member.role;
  if(role==='teacher'){
    const assignment=base+'/teacher_assignments/'+teacherAttendanceAssignmentId({...scope,classId:entry.class});
    const [r]=await backend.get(user,[assignment]);const a=r.data===undefined?null:decode(r.data);
    if(a?.schoolId!==scope.schoolId||a.uid!==scope.uid||a.classId!==entry.class||a.subjectId!=='attendance'||a.active!==true)throw denied();
    values.assignment=r;
  }
  try{verifyPriorDailyAttendance({exists:()=>prior!==null,data:()=>prior},entry,scope.schoolId,undefined);}catch{throw conflict();}
  const versions=Object.fromEntries(Object.entries(values).map(([name,r])=>[name,r.version]));
  if(Object.values(versions).some(v=>typeof v!=='string'||!/^[0-9]+$/.test(v)))throw conflict();
  return {target,role,versions,expectedPresent:prior?.present??null,actor:Object.freeze({...scope,role,active:true})};
}
export function createExperimentalAcademicReplay({storage,rules,signingKey,allowSchool,now=Date.now,ticketTtlMs=MAX_TTL}={}){
  if(!storage?.transaction||typeof rules!=='string'||!(signingKey instanceof Uint8Array)||signingKey.byteLength<32||typeof allowSchool!=='function'||!Number.isSafeInteger(ticketTtlMs)||ticketTtlMs<1000||ticketTtlMs>MAX_TTL)throw Error('Explicit isolated replay configuration required');
  const secret=Buffer.from(signingKey), sign=b=>createHmac('sha256',secret).update(canonicalJson(b)).digest('hex');
  function checkOwner(user,scope){
    if(user?.auth?.uid!==scope.uid||user.unrestricted===true||allowSchool(scope.schoolId)!==true)throw denied();
  }
  function signature(basis,scope,entry){
    if(!plain(basis)||typeof basis.signature!=='string'||!/^[a-f0-9]{64}$/.test(basis.signature))throw invalid();
    const {signature:s,...body}=basis;
    if(Object.keys(body).sort().join(',')!=='entry,expectedPresent,expiresAt,issuedAt,role,schema,scope,versions'||body.schema!==BASIS_SCHEMA||!plain(body.scope)||!plain(body.entry)||!exact(body.scope,scope)||!exact(body.entry,entryIdentity(entry))||
       !['teacher','school_admin'].includes(body.role)||!plain(body.versions)||!(body.expectedPresent===null||typeof body.expectedPresent==='boolean')||
       !Number.isSafeInteger(body.issuedAt)||!Number.isSafeInteger(body.expiresAt)||body.expiresAt<=body.issuedAt||body.expiresAt-body.issuedAt>MAX_TTL||body.issuedAt>now())throw invalid();
    let actual;try{actual=sign(body);}catch{throw invalid();}
    if(!timingSafeEqual(Buffer.from(actual,'hex'),Buffer.from(s,'hex')))throw denied();
    return body;
  }
  async function attendanceBasis(user,request){
    if(!plain(request)||Object.keys(request).sort().join(',')!=='entry,scope')throw invalid();
    const scope=scopeOf(request.scope),entry=attendance(request.entry);
    checkOwner(user,scope);
    return storage.transaction(true,async tx=>{
      const backend=createBackend({rules,storage:{transaction:(_readOnly,work)=>work(tx)},now});
      const c=await context(backend,user,scope,entry),issuedAt=now();
      const body={schema:BASIS_SCHEMA,scope,entry:entryIdentity(entry),role:c.role,versions:c.versions,expectedPresent:c.expectedPresent,issuedAt,expiresAt:issuedAt+ticketTtlMs};
      return {...body,signature:sign(body)};
    });
  }
  async function replayAttendance(user,draft){
    let digest;try{digest=HASH(checkedDraft(draft));}catch{throw invalid();}
    if(draft.module!=='attendance')throw invalid(); // marks replay requires a separate reviewed adapter
    const scope=scopeOf(draft.scope),entry=attendance(draft.payload);checkOwner(user,scope);
    const basis=signature(draft.basis,scope,entry);
    const target='schools/'+scope.schoolId+'/attendance/'+entry.date+'_'+entry.studentId,receiptPath=privateReceipt(scope,draft.id);
    return storage.transaction(false,async tx=>{
      const {staged,backend}=stagedBackend(rules,tx,target,now),c=await context(backend,user,scope,entry);
      if(c.role!==basis.role)throw denied();
      const receipt=(await tx.read([receiptPath])).get(receiptPath)?.data;
      if(receipt){
        if(receipt.schema!==REPLAY_SCHEMA||receipt.digest!==digest||receipt.id!==draft.id||!exact(receipt.scope,scope)||receipt.module!=='attendance')throw conflict();
        return receipt; // exact retry, even after later edits or ticket expiry; no second write
      }
      if(now()>=basis.expiresAt)throw fail('failed-precondition','Offline review expired; retain the draft and review online.');
      if(!exact(c.versions,basis.versions)||c.expectedPresent!==basis.expectedPresent)throw conflict();
      const db=connection(backend,user,target),assertSession=()=>{if(user.auth?.uid!==scope.uid)throw denied();};
      const args={db,api,actor:c.actor,schoolId:scope.schoolId,input:entry,expectedPresent:basis.expectedPresent,assertSession};
      try{
        if(c.role==='school_admin')await saveReviewedSchoolAttendance(args);
        else await saveAssignedTeacherAttendance(args);
      }catch(e){if(e?.name==='FirebaseError')throw e;throw conflict();}
      const [readback]=await backend.get(user,[target]),actual=decode(readback.data);
      if(!exact(actual,{...entry,schoolId:scope.schoolId}))throw conflict();
      const changed=basis.expectedPresent!==entry.present;
      if(staged.size!==(changed?1:0))throw conflict();
      const confirmed={schema:REPLAY_SCHEMA,id:draft.id,scope,module:'attendance',digest,committedAt:now(),result:{changed,corrected:basis.expectedPresent!==null}};
      // One write/transaction for both academic data and receipt. A response lost after commit
      // can never cause a second academic write. The receipt path is not a public backend path.
      await tx.write(new Map([...staged,[receiptPath,confirmed]]));
      return confirmed;
    });
  }
  return Object.freeze({attendanceBasis,replayAttendance});
}
// Opt-in handlers intended for a synthetic server only. Nothing wires these into the live server.
export function experimentalOfflineHandlers(replay,marks=null,{adminMarks=null,classAttendance=null,profiles=null}={}){
  const account=async fn=>{const a=await fn();if(!a)throw fail('unauthenticated','Login required');return {auth:{uid:a.uid,token:{sub:a.uid,email:a.email,email_verified:a.emailVerified===true}}};};
  return {
    'offline:attendanceBasis':async ({body,user})=>replay.attendanceBasis(await account(user),body),
    'offline:attendanceReplay':async ({body,user})=>replay.replayAttendance(await account(user),body),
    ...(marks?{'offline:teacherMarksBasis':async ({body,user})=>marks.teacherMarksBasis(await account(user),body),
      'offline:teacherMarksReplay':async ({body,user})=>marks.replayTeacherMarks(await account(user),body)}:{}),
    ...(adminMarks?{'offline:adminMarksBasis':async ({body,user})=>adminMarks.adminMarksBasis(await account(user),body),
      'offline:adminMarksReplay':async ({body,user})=>adminMarks.replayAdminMarks(await account(user),body)}:{}),
    ...(classAttendance?{'offline:classAttendanceBasis':async ({body,user})=>classAttendance.classAttendanceBasis(await account(user),body),
      'offline:classAttendanceReplay':async ({body,user})=>classAttendance.replayClassAttendance(await account(user),body)}:{}),
    ...(profiles?{'offline:profileBasis':async ({body,user})=>profiles.profileBasis(await account(user),body),
      'offline:profileReplay':async ({body,user})=>profiles.replayProfile(await account(user),body)}:{})
  };
}
