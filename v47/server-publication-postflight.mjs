// Independent read-only inspection of an exact one-shot publication attempt.
// No stage/commit API, credentials, dispatch, or write authority. An uncertain
// attempt must be inspected, never automatically retried. Do not log marks/UIDs.
import {createHash} from 'node:crypto';
import {loadCommittedOfficialClassMarks} from './server-official-marks-firestore-loader.mjs';
import {officialClassPointerId} from './server-publication-authoritative-preflight.mjs';
import {sameMarkJson} from './mark-json-equality.mjs';
const hex=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v);
const segment=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export async function inspectExactCommittedPublication({firestore,projectId,packet,publicationId}){
 const local=projectId==='smss-v47-marks-local-ci';
 const emulator=process.env.FIRESTORE_EMULATOR_HOST;
 if(firestore?.projectId!==projectId||!(local||projectId==='smss-exam-portal-v47')||
    (local?!['127.0.0.1:8081','localhost:8081','[::1]:8081'].includes(emulator):!!emulator||!!process.env.FIREBASE_AUTH_EMULATOR_HOST))
  throw Error('Exact publication inspection project required');
 const c=packet?.confirmation;
 if(!c||c.format!=='smss-v47-class-review-digest-v1'||c.digestAlgorithm!=='sha256'||
    typeof c.schoolId!=='string'||!/^\d{5,20}$/.test(c.schoolId)||
    typeof c.classId!=='string'||!/^(?:[1-9]|10)$/.test(c.classId)||!segment(c.subjectId)||
    !['1st','2nd','3rd','final'].includes(c.examId)||!hex(c.digest)||
    !/^s[a-f0-9]{64}$/.test(c.settingsRevision??'')||!/^r[a-f0-9]{64}$/.test(c.rosterRevision??'')||
    !Number.isSafeInteger(packet.rosterCount)||packet.rosterCount<1||packet.rosterCount>1500||
    !(packet.expectedPreviousId===null||typeof packet.expectedPreviousId==='string'&&/^[A-Za-z0-9_-]{8,128}$/.test(packet.expectedPreviousId))||
    typeof publicationId!=='string'||!/^pub_once_[a-f0-9]{64}$/.test(publicationId))
  throw Error('Exact publication inspection scope required');
 const scope={schoolId:c.schoolId,classId:c.classId,subjectId:c.subjectId,examId:c.examId};
 const root=firestore.doc('schools/'+c.schoolId),pid=officialClassPointerId(scope);
 const uid=await firestore.runTransaction(async tx=>{
  const header=await tx.get(root.collection('official_marks_publications').doc(publicationId));
  const h=header.exists?header.data():null;
  if(!h||!segment(h.approvedBy)||h.publicationId!==publicationId||h.state!=='committed'||
     Object.entries(scope).some(([k,v])=>h[k]!==v)||h.digest!==c.digest||h.rosterCount!==packet.rosterCount||
     h.previousPublicationId!==packet.expectedPreviousId)
   throw Error('Exact committed reviewer unavailable; inspect before retry');
  const expected='pub_once_'+createHash('sha256').update(JSON.stringify([c.schoolId,c.classId,c.subjectId,c.examId,h.approvedBy,c.digest,packet.expectedPreviousId])).digest('hex');
  if(expected!==publicationId)throw Error('Publication attempt identity mismatch; inspect before retry');
  return h.approvedBy;
 },{readOnly:true});
 const read=await loadCommittedOfficialClassMarks({firestore,...scope,actorUid:uid});
 await firestore.runTransaction(async tx=>{
  const refs=[root.collection('official_marks_pointers').doc(pid),root.collection('official_marks_publications').doc(publicationId),root.collection('official_marks_audit').doc(publicationId),root.collection('official_read_views').doc(pid),root.collection('marks_staging').doc(publicationId)];
  const [pointer,header,audit,view,manifest]=(await Promise.all(refs.map(ref=>tx.get(ref)))).map(s=>s.exists?s.data():null);
  if([pointer,header,audit,view,manifest].some(x=>!x||Object.entries(scope).some(([k,v])=>x[k]!==v)||x.publicationId!==publicationId||x.digest!==c.digest||x.rosterCount!==packet.rosterCount)||
     header.state!=='committed'||header.previousPublicationId!==packet.expectedPreviousId||audit.previousPublicationId!==packet.expectedPreviousId||audit.approvedBy!==uid||header.approvedBy!==uid||
     audit.action!=='official_class_marks_publish'||typeof header.committedAt!=='string'||!Number.isFinite(Date.parse(header.committedAt))||audit.committedAt!==header.committedAt||
     view.format!=='smss-v47-official-read-view-v1'||manifest.settingsRevision!==c.settingsRevision||manifest.rosterRevision!==c.rosterRevision||manifest.verifiedBy!==uid||
     !hex(pointer.contentDigest)||!hex(pointer.settingsDigest)||[header,audit,view].some(x=>x.contentDigest!==pointer.contentDigest||x.settingsDigest!==pointer.settingsDigest)||
     read.published!==true||read.publicationId!==publicationId||read.digest!==c.digest||read.rosterCount!==packet.rosterCount||
     !sameMarkJson(view.entries,read.entries.map(({publicationId,...row})=>row)))
   throw Error('Committed postflight mismatch; inspect before retry');
 },{readOnly:true});
 return Object.freeze({...scope,publicationId,digest:c.digest,rosterCount:packet.rosterCount,postflightVerified:true,readOnly:true,writeAuthorized:false,retryAuthorized:false});
}
