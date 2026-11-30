// GitHub operator approval contract, not a credential or live publication grant.
// Production request generation is read-only. This executor remains emulator-only
// until a separately approved exact one-time workflow is reviewed and installed.
import {createHash} from 'node:crypto';
import {executeReviewedOperatorPacket} from './server-one-shot-publication-proof.mjs';
import {loadCommittedOfficialClassMarks} from './server-official-marks-firestore-loader.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
const repo='Babu3211/School-Exam-Portal',branch='smss-v47-multischool-work';
const live='smss-exam-portal-v47',local='smss-v47-marks-local-ci';
const keys=(obj,expected)=>obj&&typeof obj==='object'&&!Array.isArray(obj)&&Object.keys(obj).sort().join(',')===[...expected].sort().join(',');
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const segment=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const fields=['format','schoolId','classId','subjectId','examId','settingsRevision','rosterRevision','digestAlgorithm','digest'];
const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
const sha=v=>createHash('sha256').update(JSON.stringify(canonical(v))).digest('hex');
const maxAge=24*60*60*1000;
function exactDate(v){
 if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(v)||!Number.isFinite(Date.parse(v))||new Date(v).toISOString()!==v)throw Error('Exact UTC approval time required');
 return Date.parse(v);
}
function validatePacket(packet){
 if(!keys(packet,['confirmation','expectedPreviousId','rosterCount'])||!keys(packet.confirmation,fields))throw Error('Exact reviewed packet required');
 const c=packet.confirmation;
 if(c.format!=='smss-v47-class-review-digest-v1'||c.digestAlgorithm!=='sha256'||!hex(c.digest)||
    typeof c.schoolId!=='string'||!/^\d{5,20}$/.test(c.schoolId)||typeof c.classId!=='string'||!/^(?:[1-9]|10)$/.test(c.classId)||!segment(c.subjectId)||!['1st','2nd','3rd','final'].includes(c.examId)||
    !/^s[a-f0-9]{64}$/.test(c.settingsRevision??'')||!/^r[a-f0-9]{64}$/.test(c.rosterRevision??'')||
    !Number.isSafeInteger(packet.rosterCount)||packet.rosterCount<1||packet.rosterCount>1500||
    !(packet.expectedPreviousId===null||segment(packet.expectedPreviousId)&&packet.expectedPreviousId.length>=8))throw Error('Exact reviewed school/class/subject/term scope required');
 completeClassDraftId(c);
 return {confirmation:Object.fromEntries(fields.map(k=>[k,c[k]])),expectedPreviousId:packet.expectedPreviousId,rosterCount:packet.rosterCount};
}
// Budget planning only, never a claim of observed quota availability. Add
// one full roster read for independent postflight to the existing 7-read model.
export function buildGithubPublicationApprovalRequest({packet,projectId,reviewedCommit,issuedAt}){
 const p=validatePacket(packet);
 if(![live,local].includes(projectId)||typeof reviewedCommit!=='string'||!/^[a-f0-9]{40}$/.test(reviewedCommit))throw Error('Exact project and reviewed commit required');
 const issued=exactDate(issuedAt),pages=Math.ceil(p.rosterCount/100);
 const request={format:'smss-v47-github-publication-approval-v1',repository:repo,branch,projectId,reviewedCommit,issuedAt,expiresAt:new Date(issued+maxAge).toISOString(),packet:p,
  estimatedReads:8*p.rosterCount+120+12*pages,estimatedWrites:pages+5};
 return {request,approvalDigest:sha(request),ownerApproved:false,publicationAuthorized:false,liveQuotaVerified:false};
}
export function verifyGithubPublicationApproval({request,ownerApproval,expectedCommit,now,remainingReadBudget,remainingWriteBudget}){
 if(!keys(request,['format','repository','branch','projectId','reviewedCommit','issuedAt','expiresAt','packet','estimatedReads','estimatedWrites'])||!keys(ownerApproval,['phrase','approvalDigest']))throw Error('Separate exact owner approval required');
 const expected=buildGithubPublicationApprovalRequest({packet:request.packet,projectId:request.projectId,reviewedCommit:request.reviewedCommit,issuedAt:request.issuedAt});
 if(sha(request)!==expected.approvalDigest||expectedCommit!==request.reviewedCommit||!hex(ownerApproval.approvalDigest)||ownerApproval.approvalDigest!==expected.approvalDigest)throw Error('Approval fingerprint or reviewed commit mismatch');
 const time=exactDate(now);
 if(time<exactDate(request.issuedAt)||time>=exactDate(request.expiresAt))throw Error('Approval expired or not yet valid');
 const phrase=request.projectId===local?'APPROVE SYNTHETIC PUBLICATION ONLY':'AUTHORIZE EXACT V47 REVIEWED MARKS PUBLICATION';
 if(ownerApproval.phrase!==phrase)throw Error('Separate exact owner approval required');
 if(!Number.isSafeInteger(remainingReadBudget)||remainingReadBudget<request.estimatedReads||remainingReadBudget>35000||
    !Number.isSafeInteger(remainingWriteBudget)||remainingWriteBudget<request.estimatedWrites||remainingWriteBudget>14000)
  throw Error('Insufficient declared Spark budget; stop without writes');
 return {packet:expected.request.packet,approvalDigest:expected.approvalDigest,projectId:request.projectId,estimatedReads:request.estimatedReads,estimatedWrites:request.estimatedWrites,liveQuotaVerified:false};
}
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
