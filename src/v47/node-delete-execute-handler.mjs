// Trusted, school-scoped Admin SDK Delete executor.
// Temporary school write freeze, exact review fingerprint, encrypted backup,
// compare-and-swap transaction and read-back verification are mandatory.
import {createHash,createCipheriv,randomBytes,randomUUID} from 'node:crypto';
import {readDeleteInventory} from './delete-inventory-reader.mjs';
import {buildStudentCascadeMutations} from './student-cascade-mutations.mjs';
import {buildSubjectCascadeMutations,buildMemberCascadeMutations} from './subject-member-cascade-mutations.mjs';
import {buildStaffDepartureMutations} from './staff-departure-mutations.mjs';
import {sameFirestoreRecord} from '../../v47/firestore-record-equality.mjs';

const safe=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const kinds=new Set(['student','subject','staff','role']);
const collection={student:'students',subject:'subjects',staff:'staff',role:'members'};
const confirmation=(kind,schoolId,targetId)=>(kind==='student'?'DELETE ':kind==='subject'?'DELETE SUBJECT ':kind==='staff'?'DELETE STAFF ':'DELETE ROLE ')+schoolId+'/'+targetId;
const stamp=s=>{const t=s?.updateTime;if(!t||!Number.isSafeInteger(t.seconds)||!Number.isInteger(t.nanoseconds))throw Error('Missing document version');return t.seconds+':'+t.nanoseconds};
const send=(res,status,body)=>{if(res.writableEnded)return;res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(body))};
function encryptBackup(records,envKey){
 if(typeof envKey!=='string'||!/^[a-f0-9]{64}$/i.test(envKey))throw Error('Delete backup encryption key is not configured');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',Buffer.from(envKey,'hex'),iv);
 const plaintext=Buffer.from(JSON.stringify(records),'utf8');
 if(plaintext.length>20000000)throw Error('Delete backup exceeds safe total size');
 const encrypted=Buffer.concat([cipher.update(plaintext),cipher.final()]);
 const chunkSize=500000,chunks=[];
 for(let offset=0,index=0;offset<encrypted.length;offset+=chunkSize,index++)chunks.push({index,data:encrypted.subarray(offset,offset+chunkSize).toString('base64')});
 return {manifest:{format:'smss-v47-encrypted-delete-backup-v1',algorithm:'aes-256-gcm',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),chunkCount:chunks.length,plaintextBytes:plaintext.length,ciphertextBytes:encrypted.length,createdAt:new Date().toISOString()},chunks};
}
export function createV47NodeDeleteExecuteHandler({auth,firestore,deleteExecutionEnabled=false,backupKey=process.env.V47_DELETE_BACKUP_KEY}){
 let running=false;
 return async function handle(req,res){
  if(req.url!=='/api/v47/delete/execute')return send(res,404,{error:'Not found'});
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(res,405,{error:'Method not allowed'});}
  if(deleteExecutionEnabled!==true)return send(res,503,{error:'Delete execution disabled'});
  const token=/^Bearer ([^\s]+)$/.exec(String(req.headers?.authorization??''))?.[1];
  if(!token)return send(res,401,{error:'Authentication required'});
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers?.['content-type']??'')))return send(res,415,{error:'JSON required'});
  if(running)return send(res,429,{error:'Another Delete operation is running'});
  let body;
  try{
   const chunks=[];let size=0;
   for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>8192)return send(res,413,{error:'Request too large'});chunks.push(Buffer.from(chunk))}
   body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='confirmation,kind,reviewFingerprint,schoolId,targetId'||!kinds.has(body.kind)||!safe(body.targetId)||typeof body.schoolId!=='string'||!/^[0-9]{5,20}$/.test(body.schoolId)||typeof body.reviewFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(body.reviewFingerprint)||body.confirmation!==confirmation(body.kind,body.schoolId,body.targetId))throw Error('Invalid Delete request');
  }catch{return send(res,400,{error:'Invalid Delete request'});}
  running=true;
  let locked=false,committed=false,verified=false,lockId=null,schoolRef=null,schoolId=body.schoolId,priorFrozen=false;
  const unlock=async()=>{
   if(!locked||committed)return;
   await firestore.runTransaction(async tx=>{
    const current=await tx.get(schoolRef),data=current.data();
    if(current.exists&&data?.deleteOperationLock?.id===lockId&&data?.academicWriteFrozen===true)
     tx.update(schoolRef,{academicWriteFrozen:priorFrozen,deleteOperationLock:null});
   });
   locked=false;
  };
  try{
   const root='schools/'+schoolId;schoolRef=firestore.doc(root);
   const initial=await readDeleteInventory({auth,firestore,schoolId,idToken:token,maxDocuments:10000});
   if(initial.blockers.length)throw Error('Incomplete or oversized school inventory');
   const initialSchool=await schoolRef.get(),initialData=initialSchool.data();
   if(!initialSchool.exists||initialData?.id!==schoolId||initialData.active!==true||initialData.academicWriteFrozen===true||initialData.deleteOperationLock?.id)throw Error('School unavailable or already locked');
   const targetPath=root+'/'+collection[body.kind]+'/'+body.targetId;
   const target=initial.records.find(r=>r.path===targetPath)?.data;
   if(!target)throw Error('Verified target not found');
   const classId=target.class??target.classId??target.grade??null;
   const expectedReview=createHash('sha256').update(JSON.stringify([initial.inventoryFingerprint,body.kind,body.targetId,['student','subject'].includes(body.kind)?classId:null])).digest('hex');
   if(expectedReview!==body.reviewFingerprint)throw Error('School data changed; review Delete again');
   const lockMember=firestore.doc(root+'/members/'+initial.actorUid);
   lockId=randomUUID();priorFrozen=initialData.academicWriteFrozen===true;
   await firestore.runTransaction(async tx=>{
    const [school,member]=await Promise.all([tx.get(schoolRef),tx.get(lockMember)]);
    const m=member.data();
    if(!school.exists||school.data()?.id!==schoolId||school.data()?.active!==true||school.data()?.academicWriteFrozen===true||school.data()?.deleteOperationLock?.id||stamp(school)!==initial.schoolVersion||!member.exists||m?.schoolId!==schoolId||m.uid!==initial.actorUid||m.role!=='school_admin'||m.active!==true||stamp(member)!==initial.memberVersion)throw Error('School or Admin changed before Delete lock');
    tx.update(schoolRef,{academicWriteFrozen:true,deleteOperationLock:{id:lockId,actorUid:initial.actorUid,kind:body.kind,targetId:body.targetId,startedAt:new Date().toISOString()}});
   });
   locked=true;
   const inv=await readDeleteInventory({auth,firestore,schoolId,idToken:token,maxDocuments:10000});
   if(inv.blockers.length||inv.inventoryFingerprint!==initial.inventoryFingerprint)throw Error('School records changed while acquiring Delete lock');
   const targetRecord=inv.records.find(r=>r.path===targetPath)?.data;
   const args={schoolId,records:inv.records,actorUid:inv.actorUid,confirmation:body.confirmation};
   let candidate;
   if(body.kind==='student')candidate=buildStudentCascadeMutations({...args,studentId:body.targetId,classId});
   else if(body.kind==='subject')candidate=buildSubjectCascadeMutations({...args,subjectId:body.targetId,classId});
   else if(body.kind==='staff')candidate=buildStaffDepartureMutations({...args,staffId:body.targetId});
   else candidate=buildMemberCascadeMutations({...args,uid:body.targetId});
   if(!targetRecord||!Array.isArray(candidate.mutations)||candidate.mutations.length<1||candidate.mutations.length>10000)throw Error('Delete mutation set outside safe bound');
   const beforeByPath=new Map(inv.records.map(r=>[r.path,r]));
   const affected=candidate.mutations.map(m=>beforeByPath.get(m.path));
   if(affected.some(r=>!r))throw Error('Delete backup inventory mismatch');
   const backup=encryptBackup(affected,backupKey),backupId=randomUUID();
   const backupRef=firestore.collection('_v47_delete_backups').doc(backupId),backupBatch=firestore.batch();
   backupBatch.create(backupRef,{...backup.manifest,schoolId,kind:body.kind,targetId:body.targetId,actorUid:inv.actorUid,reviewFingerprint:body.reviewFingerprint});
   for(const chunk of backup.chunks)backupBatch.create(backupRef.collection('chunks').doc(String(chunk.index).padStart(4,'0')),chunk);
   await backupBatch.commit();
   const versions=new Map(inv.recordVersions),allowed=new Set(inv.records.map(r=>r.path)),seen=new Set();
   for(const m of candidate.mutations){
    if(!m||!['delete','replace'].includes(m.operation)||!allowed.has(m.path)||seen.has(m.path)||m.operation==='replace'&&m.data?.schoolId!==schoolId)throw Error('Invalid mutation scope');
    seen.add(m.path);
   }
   const beforeByMutation=new Map(affected.map(r=>[r.path,r]));
   const operationRef=firestore.collection('_v47_delete_operations').doc(lockId);
   await operationRef.create({format:'smss-v47-delete-operation-v1',schoolId,kind:body.kind,targetId:body.targetId,actorUid:inv.actorUid,backupId,reviewFingerprint:body.reviewFingerprint,totalMutations:candidate.mutations.length,completedMutations:0,state:'prepared',createdAt:new Date().toISOString()});
   let completedMutations=0;
   for(let offset=0;offset<candidate.mutations.length;offset+=400){
    const batchMutations=candidate.mutations.slice(offset,offset+400),refs=batchMutations.map(m=>firestore.doc(m.path));
    await firestore.runTransaction(async tx=>{
     const [schoolNow,memberNow,operationNow]=await Promise.all([tx.get(schoolRef),tx.get(lockMember),tx.get(operationRef)]);
     const sm=memberNow.data(),sd=schoolNow.data(),op=operationNow.data();
     if(!schoolNow.exists||sd?.academicWriteFrozen!==true||sd?.deleteOperationLock?.id!==lockId||stamp(schoolNow)!==inv.schoolVersion||!memberNow.exists||sm?.schoolId!==schoolId||sm.uid!==inv.actorUid||sm.role!=='school_admin'||sm.active!==true||stamp(memberNow)!==inv.memberVersion||!operationNow.exists||op?.state!=='prepared'&&op?.state!=='applying'||op.completedMutations!==offset)throw Error('Delete lock, operation or Admin membership changed');
     const snapshots=await tx.getAll(...refs);
     if(snapshots.length!==batchMutations.length)throw Error('Incomplete transaction inventory');
     for(let i=0;i<snapshots.length;i++){
      const snap=snapshots[i],record=beforeByMutation.get(batchMutations[i].path);
      if(snap.ref.path!==record.path||!snap.exists||!sameFirestoreRecord(snap.data(),record.data)||stamp(snap)!==versions.get(record.path))throw Error('School data changed during Delete');
     }
     for(const m of batchMutations){const ref=firestore.doc(m.path);if(m.operation==='delete')tx.delete(ref);else tx.set(ref,m.data)}
     tx.update(operationRef,{state:'applying',completedMutations:offset+batchMutations.length,updatedAt:new Date().toISOString()});
    });
    completedMutations+=batchMutations.length;committed=true;
   }
   const checks=[];
   for(let offset=0;offset<candidate.mutations.length;offset+=400){
    const group=candidate.mutations.slice(offset,offset+400);
    checks.push(...await Promise.all(group.map(async m=>({m,s:await firestore.doc(m.path).get()}))));
   }
   verified=checks.every(({m,s})=>m.operation==='delete'?!s.exists:s.exists&&sameFirestoreRecord(s.data(),m.data));
   if(!verified){
    await operationRef.update({state:'verification_failed',verifiedAt:new Date().toISOString()});
    return send(res,500,{committed:true,verified:false,backupId,error:'Delete committed; school remains write-frozen for Admin review'});
   }
   await firestore.runTransaction(async tx=>{
    const [school,operation]=await Promise.all([tx.get(schoolRef),tx.get(operationRef)]),data=school.data(),op=operation.data();
    if(!school.exists||data?.deleteOperationLock?.id!==lockId||data?.academicWriteFrozen!==true||!operation.exists||op?.completedMutations!==candidate.mutations.length)throw Error('Delete completed; lock ownership changed');
    tx.update(operationRef,{state:'verified',verifiedAt:new Date().toISOString()});
    tx.update(schoolRef,{academicWriteFrozen:priorFrozen,deleteOperationLock:null});
   });
   locked=false;
   return send(res,200,{format:'smss-v47-delete-execution-v1',committed:true,verified:true,schoolId,kind:body.kind,targetId:body.targetId,operationId:lockId,deleted:candidate.mutations.filter(m=>m.operation==='delete').length,updated:candidate.mutations.filter(m=>m.operation==='replace').length,backupId});
  }catch{
   if(!committed){try{await unlock()}catch{/* Leave a failed-release lock in place rather than risk concurrent writes. */}}
   return send(res,committed?500:409,{committed,verified,schoolId,kind:body.kind,targetId:body.targetId,error:committed?'Delete committed but final verification or lock release needs Admin review':'Delete not completed; review inventory and retry'});
  }finally{running=false}
 };
}
