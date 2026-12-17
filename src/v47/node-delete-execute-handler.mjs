// Trusted, school-scoped Admin SDK Delete executor.
// Enabled only by the isolated Node runtime; never callable from Firebase client SDK.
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
 if(plaintext.length>700000)throw Error('Delete backup exceeds safe document size');
 const encrypted=Buffer.concat([cipher.update(plaintext),cipher.final()]);
 return {format:'smss-v47-encrypted-delete-backup-v1',iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:encrypted.toString('base64'),createdAt:new Date().toISOString()};
}
export function createV47NodeDeleteExecuteHandler({auth,firestore,deleteExecutionEnabled=false,backupKey=process.env.V47_DELETE_BACKUP_KEY}){
 let running=false;
 return async function handle(req,res){
  if(req.url!=='/api/v47/delete/execute')return send(res,404,{error:'Not found'});
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(res,405,{error:'Method not allowed'});}
  if(deleteExecutionEnabled!==true)return send(res,503,{error:'Delete execution disabled'});
  const token=/^Bearer ([^\\s]+)$/.exec(String(req.headers?.authorization??''))?.[1];
  if(!token)return send(res,401,{error:'Authentication required'});
  if(!/^application\\/json(?:\\s*;|$)/i.test(String(req.headers?.['content-type']??'')))return send(res,415,{error:'JSON required'});
  if(running)return send(res,429,{error:'Another Delete operation is running'});
  let body;
  try{
   const chunks=[];let size=0;
   for await(const chunk of req){size+=Buffer.byteLength(chunk);if(size>8192)return send(res,413,{error:'Request too large'});chunks.push(Buffer.from(chunk))}
   body=JSON.parse(Buffer.concat(chunks).toString('utf8'));
   if(!body||typeof body!=='object'||Array.isArray(body)||Object.keys(body).sort().join(',')!=='confirmation,kind,reviewFingerprint,schoolId,targetId'||!kinds.has(body.kind)||!safe(body.targetId)||typeof body.schoolId!=='string'||!/^[0-9]{5,20}$/.test(body.schoolId)||typeof body.reviewFingerprint!=='string'||!/^[a-f0-9]{64}$/.test(body.reviewFingerprint)||body.confirmation!==confirmation(body.kind,body.schoolId,body.targetId))throw Error('Invalid Delete request');
  }catch{return send(res,400,{error:'Invalid Delete request'});}
  running=true;
  try{
   const inv=await readDeleteInventory({auth,firestore,schoolId:body.schoolId,idToken:token,maxDocuments:400});
   if(inv.blockers.length||inv.records.length>400||inv.documentVisits>400)throw Error('Incomplete or oversized school inventory');
   const root='schools/'+body.schoolId,schoolRef=firestore.doc(root);
   const school=await schoolRef.get(),schoolData=school.data();
   if(!school.exists||schoolData?.id!==body.schoolId||schoolData.active!==true||schoolData.academicWriteFrozen!==true)throw Error('School must be active and academically write-frozen');
   const targetPath=root+'/'+collection[body.kind]+'/'+body.targetId;
   const target=inv.records.find(r=>r.path===targetPath)?.data;
   if(!target)throw Error('Verified target not found');
   const classId=target.class??target.classId;
   const args={schoolId:body.schoolId,records:inv.records,actorUid:inv.actorUid,confirmation:body.confirmation};
   let candidate;
   if(body.kind==='student')candidate=buildStudentCascadeMutations({...args,studentId:body.targetId,classId});
   else if(body.kind==='subject')candidate=buildSubjectCascadeMutations({...args,subjectId:body.targetId,classId});
   else if(body.kind==='staff')candidate=buildStaffDepartureMutations({...args,staffId:body.targetId});
   else candidate=buildMemberCascadeMutations({...args,uid:body.targetId});
   if(!Array.isArray(candidate.mutations)||candidate.mutations.length<1||candidate.mutations.length>400)throw Error('Delete mutation set outside safe bound');
   const expectedReview=createHash('sha256').update(JSON.stringify([inv.inventoryFingerprint,body.kind,body.targetId,['student','subject'].includes(body.kind)?classId:null])).digest('hex');
   if(expectedReview!==body.reviewFingerprint)throw Error('School data changed; review Delete again');
   const backup=encryptBackup(inv.records,backupKey),backupId=randomUUID();
   await firestore.collection('_v47_delete_backups').doc(backupId).create({...backup,schoolId:body.schoolId,kind:body.kind,targetId:body.targetId,actorUid:inv.actorUid,reviewFingerprint:body.reviewFingerprint});
   const versions=new Map(inv.recordVersions);
   const mutationByPath=new Map();
   for(const m of candidate.mutations){
    if(!m||!['delete','replace'].includes(m.operation)||!inv.records.some(r=>r.path===m.path)||mutationByPath.has(m.path)||m.operation==='replace'&&m.data?.schoolId!==body.schoolId)throw Error('Invalid mutation scope');
    mutationByPath.set(m.path,m);
   }
   const refs=inv.records.map(r=>firestore.doc(r.path));
   await firestore.runTransaction(async tx=>{
    const [schoolNow,memberNow]=await Promise.all([tx.get(schoolRef),tx.get(firestore.doc(root+'/members/'+inv.actorUid))]);
    const sm=memberNow.data();
    if(!schoolNow.exists||schoolNow.data()?.academicWriteFrozen!==true||stamp(schoolNow)!==inv.schoolVersion||!memberNow.exists||sm?.schoolId!==body.schoolId||sm.uid!==inv.actorUid||sm.role!=='school_admin'||sm.active!==true||stamp(memberNow)!==inv.memberVersion)throw Error('School lock or Admin membership changed');
    const snapshots=await tx.getAll(...refs);
    if(snapshots.length!==inv.records.length)throw Error('Incomplete transaction inventory');
    for(let i=0;i<snapshots.length;i++){
     const snap=snapshots[i],record=inv.records[i];
     if(snap.ref.path!==record.path||!snap.exists||!sameFirestoreRecord(snap.data(),record.data)||stamp(snap)!==versions.get(record.path))throw Error('School data changed during Delete');
    }
    for(const m of candidate.mutations){const ref=firestore.doc(m.path);if(m.operation==='delete')tx.delete(ref);else tx.set(ref,m.data)}
   });
   const checks=await Promise.all(candidate.mutations.map(async m=>({m,s:await firestore.doc(m.path).get()})));
   const verified=checks.every(({m,s})=>m.operation==='delete'?!s.exists:s.exists&&sameFirestoreRecord(s.data(),m.data));
   if(!verified)return send(res,500,{committed:true,verified:false,backupId,error:'Delete committed but read-back verification needs review'});
   return send(res,200,{format:'smss-v47-delete-execution-v1',committed:true,verified:true,schoolId:body.schoolId,kind:body.kind,targetId:body.targetId,deleted:candidate.mutations.filter(m=>m.operation==='delete').length,updated:candidate.mutations.filter(m=>m.operation==='replace').length,backupId});
  }catch{return send(res,409,{error:'Delete not completed; review inventory, permissions and school lock, then retry'});}
  finally{running=false}
 };
}
