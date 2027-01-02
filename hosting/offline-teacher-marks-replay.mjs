// Isolated experimental adapter for the existing ASSIGNED TEACHER Main Ledger Save only.
// School Admin draft/review/publication workflows are not replaced or bypassed.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {createBackend} from './backend.mjs';
import * as api from './firestore.mjs';
import {fail,decode} from './values.mjs';
import {privateReceipt,stagedBackend,connection} from './offline-academic-replay.mjs';
import {checkedScope,checkedDraft,canonicalJson,REPLAY_SCHEMA} from './offline-replay-contract.mjs';
import {completeClassDraftId} from '../v47/complete-class-draft-document.mjs';
import {isLedgerClass,LEDGER_TERMS} from '../v47/class-scope.mjs';
import {compactDraftRoster} from '../v47/draft-roster-source.mjs';
import {validateConfiguredMarkComponents,inspectConfiguredClassMarks} from '../v47/configured-mark-preflight.mjs';
import {teacherInternalScope} from '../v47/teacher-internal-ledger-plan.mjs';
import {saveTeacherMarksToMainLedger} from '../v47/teacher-direct-main-ledger-save.mjs';
import {verifyReviewedClassSnapshot} from '../v47/spark-reviewed-class-save.mjs';
import {mayHaveSubjectList} from '../v47/elective-roster-review.mjs';
import {electiveManifestId,isElectiveSubject,verifyElectiveManifest} from '../v47/elective-roster-manifest.mjs';
const SCHEMA='smss-v47-offline-assigned-teacher-marks-basis-v1',MAX_TTL=86400000;
const hash=x=>createHash('sha256').update(x).digest('hex'),same=(a,b)=>canonicalJson(a)===canonicalJson(b);
const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
const invalid=()=>fail('invalid-argument','Invalid offline marks draft or scope.');
const denied=()=>fail('permission-denied','Current assigned teacher and enabled ledger required.');
const stale=()=>fail('aborted','Marks roster, settings or ledger changed; reload and review.');
const scopeOf=x=>{try{return checkedScope(x);}catch{throw invalid();}};
function selection(x){
  if(!plain(x)||Object.keys(x).sort().join(',')!=='classId,examId,subjectId'||!isLedgerClass(x.classId)||!LEDGER_TERMS.includes(x.examId))throw invalid();
  try{completeClassDraftId(x);}catch{throw invalid();}
  return {classId:x.classId,subjectId:x.subjectId,examId:x.examId};
}
function ledgerPath(scope,sel){return 'schools/'+scope.schoolId+'/spark_reviewed_class_saves/'+completeClassDraftId(sel);}
async function evidence(backend,user,scope,sel){
  const {schoolId,uid}=scope,id=completeClassDraftId(sel),base='schools/'+schoolId,full={schoolId,...sel};
  const {classId,subjectId}=sel;
  const refs={school:base,member:base+'/members/'+uid,manifest:base+'/class_roster_manifests/'+classId,settings:base+'/mark_settings/'+id,subject:base+'/subjects/'+subjectId,assignment:base+'/teacher_assignments/'+schoolId+':'+uid+':'+classId+':'+subjectId,saved:ledgerPath(scope,sel)};
  const docs=await backend.get(user,Object.values(refs)),r=Object.fromEntries(Object.keys(refs).map((k,i)=>[k,docs[i]])),get=k=>r[k].data===undefined?null:decode(r[k].data);
  const school=get('school'),member=get('member'),manifest=get('manifest'),settings=get('settings'),subject=get('subject'),assignment=get('assignment'),saved=get('saved');
  if(school?.id!==schoolId||school.active!==true||school.rosterManifestMode!=='ready'||member?.uid!==uid||member.schoolId!==schoolId||member.role!=='teacher'||member.active!==true||
     assignment?.schoolId!==schoolId||assignment.uid!==uid||assignment.classId!==classId||assignment.subjectId!==subjectId||assignment.active!==true||
     subject?.schoolId!==schoolId||subject.class!==classId||subject.active!==true||settings?.id!==id)throw denied();
  const actor=Object.freeze({...scope,role:'teacher',active:true});
  let roster;try{roster=compactDraftRoster({exists:()=>manifest!==null,data:()=>manifest},schoolId,classId);validateConfiguredMarkComponents(settings,full);}catch{throw stale();}
  let ids=roster.studentIds,elective;
  if(mayHaveSubjectList(classId,subject.name)||isElectiveSubject(classId,subject.name)){
    const [e]=await backend.get(user,[base+'/elective_roster_manifests/'+electiveManifestId(classId,subjectId)]);
    r.elective=e;const list=e.data===undefined?null:decode(e.data);
    if(list||isElectiveSubject(classId,subject.name)){
      try{ids=verifyElectiveManifest({schoolId,classId,subjectId,manifest,elective:list});elective=list;}catch{throw stale();}
    }
  }
  const loadedContext={rosterVersion:roster.version,components:settings.components,...(elective?{electiveStudentIds:ids}:{})};
  if(!teacherInternalScope({actor,school,...sel,subjectName:subject.name,loadedContext}))throw denied();
  let rows=[];
  if(saved){
    try{rows=verifyReviewedClassSnapshot({...full,manifest,settings,saved,elective}).entries.map(x=>({studentId:x.studentId,isAbsent:x.isAbsent,...(x.isAbsent?{}:{values:x.values})}));}
    catch{throw stale();}
  }
  const versions=Object.fromEntries(Object.entries(r).map(([k,v])=>[k,v.version]));
  if(Object.values(versions).some(v=>typeof v!=='string'||!/^[0-9]+$/.test(v)))throw stale();
  return {actor,versions,loadedContext,expectedSaveRevision:saved?.saveRevision??0,studentIds:ids,rows,settings};
}
export function createExperimentalTeacherMarksReplay({storage,rules,signingKey,allowSchool,now=Date.now,ticketTtlMs=MAX_TTL}={}){
  if(!storage?.transaction||typeof rules!=='string'||!(signingKey instanceof Uint8Array)||signingKey.byteLength<32||typeof allowSchool!=='function'||!Number.isSafeInteger(ticketTtlMs)||ticketTtlMs<1000||ticketTtlMs>MAX_TTL)throw Error('Explicit isolated marks replay configuration required');
  const secret=Buffer.from(signingKey),sign=b=>createHmac('sha256',secret).update(canonicalJson(b)).digest('hex');
  function owner(user,scope){if(user?.auth?.uid!==scope.uid||user.unrestricted===true||allowSchool(scope.schoolId)!==true)throw denied();}
  function verifyBasis(basis,scope,sel){
    if(!plain(basis)||typeof basis.signature!=='string'||!/^[a-f0-9]{64}$/.test(basis.signature))throw invalid();
    const {signature,...body}=basis;
    if(Object.keys(body).sort().join(',')!=='expectedSaveRevision,expiresAt,issuedAt,loadedContext,rows,schema,scope,selection,studentIds,versions'||body.schema!==SCHEMA||!plain(body.scope)||!plain(body.selection)||!same(body.scope,scope)||!same(body.selection,sel)||!plain(body.loadedContext)||!plain(body.versions)||!Array.isArray(body.rows)||!Array.isArray(body.studentIds)||!Number.isSafeInteger(body.expectedSaveRevision)||body.expectedSaveRevision<0||
      !Number.isSafeInteger(body.issuedAt)||!Number.isSafeInteger(body.expiresAt)||body.expiresAt<=body.issuedAt||body.expiresAt-body.issuedAt>MAX_TTL||body.issuedAt>now())throw invalid();
    if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(body),'hex')))throw denied();
    return body;
  }
  async function teacherMarksBasis(user,request){
    if(!plain(request)||Object.keys(request).sort().join(',')!=='scope,selection')throw invalid();
    const scope=scopeOf(request.scope),sel=selection(request.selection);owner(user,scope);
    return storage.transaction(true,async tx=>{
      const backend=createBackend({rules,storage:{transaction:(_readOnly,work)=>work(tx)},now});
      const e=await evidence(backend,user,scope,sel),issuedAt=now();
      const body={schema:SCHEMA,scope,selection:sel,versions:e.versions,loadedContext:e.loadedContext,expectedSaveRevision:e.expectedSaveRevision,studentIds:e.studentIds,rows:e.rows,issuedAt,expiresAt:issuedAt+ticketTtlMs};
      return {...body,signature:sign(body)};
    });
  }
  async function replayTeacherMarks(user,draft){
    let digest;try{digest=hash(checkedDraft(draft));}catch{throw invalid();}
    if(draft.module!=='marks'||Object.keys(draft.payload).sort().join(',')!=='drafts,selection'||!Array.isArray(draft.payload.drafts))throw invalid();
    const scope=scopeOf(draft.scope),sel=selection(draft.payload.selection);owner(user,scope);
    const basis=verifyBasis(draft.basis,scope,sel),target=ledgerPath(scope,sel),receiptPath=privateReceipt(scope,draft.id);
    return storage.transaction(false,async tx=>{
      const {staged,backend}=stagedBackend(rules,tx,target,now),e=await evidence(backend,user,scope,sel);
      const receipt=(await tx.read([receiptPath])).get(receiptPath)?.data;
      if(receipt){
        if(receipt.schema!==REPLAY_SCHEMA||receipt.id!==draft.id||receipt.module!=='marks'||!same(receipt.scope,scope)||receipt.digest!==digest)throw stale();
        return receipt;
      }
      if(now()>=basis.expiresAt)throw fail('failed-precondition','Offline review expired; retain the draft and review online.');
      if(!same(e.versions,basis.versions)||!same(e.loadedContext,basis.loadedContext)||e.expectedSaveRevision!==basis.expectedSaveRevision||!same(e.studentIds,basis.studentIds)||!same(e.rows,basis.rows))throw stale();
      let inspected;try{inspected=inspectConfiguredClassMarks({schoolId:scope.schoolId,...sel,settings:e.settings,expectedStudentIds:e.studentIds,drafts:draft.payload.drafts});}catch{throw invalid();}
      if(!inspected.complete)throw invalid();
      const db=connection(backend,user,target),auth={currentUser:{uid:scope.uid}};
      let result;
      try{result=await saveTeacherMarksToMainLedger({db,api,auth,actor:e.actor,schoolId:scope.schoolId,...sel,drafts:draft.payload.drafts,loadedContext:e.loadedContext,expectedSaveRevision:e.expectedSaveRevision});}
      catch(error){if(error?.name==='FirebaseError')throw error;throw stale();}
      if(!result.mainLedgerSaved||result.publicationAllowed!==false||result.official!==false||result.rosterCount!==inspected.rosterCount||result.saveRevision!==e.expectedSaveRevision+1||staged.size!==1)throw stale();
      const confirmed={schema:REPLAY_SCHEMA,id:draft.id,scope,module:'marks',digest,committedAt:now(),result:{saveRevision:result.saveRevision,rosterCount:result.rosterCount,publicationAllowed:false,official:false}};
      await tx.write(new Map([...staged,[receiptPath,confirmed]]));
      return confirmed;
    });
  }
  return Object.freeze({teacherMarksBasis,replayTeacherMarks});
}
