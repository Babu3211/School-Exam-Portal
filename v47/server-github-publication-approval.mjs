// Emulator-only approval rehearsal; pure request functions are separate from execution.
import {executeReviewedOperatorPacket} from './server-one-shot-publication-proof.mjs';
import {loadCommittedOfficialClassMarks} from './server-official-marks-firestore-loader.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
import {verifyGithubPublicationApproval} from './server-github-publication-approval-request.mjs';
export {buildGithubPublicationApprovalRequest,verifyGithubPublicationApproval} from './server-github-publication-approval-request.mjs';
const local='smss-v47-marks-local-ci';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const segment=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
// No production credential, network client construction, push-triggered live
// executor or automatic owner approval. Future activation is a separate change.
export async function rehearseGithubApprovedPublication({firestore,request,ownerApproval,expectedCommit,now,remainingReadBudget,remainingWriteBudget}){
 if(firestore?.projectId!==local||request?.projectId!==local||!['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(process.env.FIRESTORE_EMULATOR_HOST))throw Error('Exact publication emulator required');
 const checked=verifyGithubPublicationApproval({request,ownerApproval,expectedCommit,now,remainingReadBudget,remainingWriteBudget});
 const {packet}=checked,c=packet.confirmation;
 const scope={schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,examId:c.examId};
 const result=await executeReviewedOperatorPacket({firestore,projectId:local,schoolId:c.schoolId,packet,approval:'PUBLISH REVIEWED SYNTHETIC CLASS'});
 // Read-only independent committed reader, then check current pointer/read
 // view/audit identity. A failed postflight is never permission to rerun.
 const root=firestore.doc('schools/'+c.schoolId);
 const pid=officialClassPointerId(scope);
 const uid=await firestore.runTransaction(async tx=>{
  const header=await tx.get(root.collection('official_marks_publications').doc(result.publicationId));
  const h=header.exists?header.data():null;
  if(!h||!segment(h.approvedBy))throw Error('Committed reviewer unavailable; inspect before retry');
  return h.approvedBy;
 },{readOnly:true});
 const read=await loadCommittedOfficialClassMarks({firestore,...scope,actorUid:uid});
 await firestore.runTransaction(async tx=>{
  const refs=[root.collection('official_marks_pointers').doc(pid),root.collection('official_marks_publications').doc(result.publicationId),root.collection('official_marks_audit').doc(result.publicationId),root.collection('official_read_views').doc(pid)];
  const [pointer,header,audit,view]=(await Promise.all(refs.map(ref=>tx.get(ref)))).map(s=>s.exists?s.data():null);
  if([pointer,header,audit,view].some(x=>!x||Object.entries(scope).some(([k,v])=>x[k]!==v)||x.publicationId!==result.publicationId||x.digest!==c.digest||x.rosterCount!==packet.rosterCount)||
     header.state!=='committed'||header.previousPublicationId!==packet.expectedPreviousId||audit.previousPublicationId!==packet.expectedPreviousId||audit.approvedBy!==uid||header.approvedBy!==uid||
     !hex(pointer.contentDigest)||!hex(pointer.settingsDigest)||[header,audit,view].some(x=>x.contentDigest!==pointer.contentDigest||x.settingsDigest!==pointer.settingsDigest)||
     read.published!==true||read.publicationId!==result.publicationId||read.rosterCount!==packet.rosterCount||
     !sameMarkJson(view.entries,read.entries.map(({publicationId,...row})=>row)))
   throw Error('Committed postflight mismatch; inspect before retry');
 },{readOnly:true});
 return {committed:true,postflightVerified:true,emulatorOnly:true,publicationId:result.publicationId,approvalDigest:checked.approvalDigest,rosterCount:packet.rosterCount,liveQuotaVerified:false};
}
