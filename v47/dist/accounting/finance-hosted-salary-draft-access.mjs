// The shared school session is reused; a privileged, school-specific assignment
// must be freshly confirmed by the server before exposing the real draft form.
import {createHostedFullSalaryDraftInboxClient} from './finance-browser-salary-client.mjs';
import {createFullSalaryFormDraftSaver,prepareFullSalaryProfileProposal} from './finance-browser-salary-form-bridge.mjs';
import {verifyFinanceSession} from './finance-session.mjs';
import {projectRegisteredSalaryStaff} from './salary-registered-staff.mjs';
const fy='2083/84',fail=()=>{throw Error('तलब मस्यौदा सुरक्षित गर्ने अनुमति पुष्टि भएन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const keys=['active','approverUid','fiscalYear','makerUid','schema','schoolId'].sort().join(',');
export async function readSalaryDraftAssignment({schoolId,uid,currentUid,readDocument}){
 if(!/^\d{9}$/.test(schoolId)||!id(uid)||typeof currentUid!=='function'||currentUid()!==uid||typeof readDocument!=='function')fail();
 const path='schools/'+schoolId+'/accounting_salary_draft_access/'+uid,d=await readDocument(path);
 if(currentUid()!==uid||!d||Object.keys(d).sort().join(',')!==keys||d.schoolId!==schoolId||d.fiscalYear!==fy||d.makerUid!==uid||d.schema!=='salary-draft-access-v1'||d.active!==true||!id(d.approverUid)||d.approverUid===uid)fail();
 return Object.freeze({schoolId,uid,approverUid:d.approverUid,role:'accountant',authorization:'salary-draft-assignment-server-read'});
}
export async function connectHostedSalaryDraft({schoolId,auth,db,api,verify}){
 if(db?.app?.options?.projectId!=='smss-exam-portal-v47'||db?._databaseId?.projectId!=='smss-exam-portal-v47'||typeof verify!=='function')fail();
 const uid=auth.currentUser?.uid;
 const readDocument=async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;};
 const fresh=async()=>{if(!await verify())fail();return readSalaryDraftAssignment({schoolId,uid,currentUid:()=>auth.currentUser?.uid,readDocument});};
 const session=await fresh(),verifiedSession=async()=>{const next=await fresh();if(next.approverUid!==session.approverUid)fail();return next;};
 const client=createHostedFullSalaryDraftInboxClient({db,api,verifiedSession});
 const loadStaff=async(s,staffId)=>{if(s!==schoolId||!id(staffId))fail();await verifiedSession();const row=await readDocument('schools/'+s+'/staff/'+staffId);if(!row)fail();const p=projectRegisteredSalaryStaff({schoolId:s,staffDocuments:[{id:staffId,data:row}]}).staff[0];if(!p)fail();return {...p,schoolId:s};};
 return Object.freeze({session,save:createFullSalaryFormDraftSaver({client,schoolId,approverUid:session.approverUid,loadStaff}),reconcile:createFullSalaryFormDraftSaver({client,schoolId,approverUid:session.approverUid,loadStaff,readOnly:true})});
}

// Exact-ID readback after refresh, including the assigned reviewer. No collection
// scan, local financial storage, approval or draft edit. Optional immutable human review note.
export async function createSalaryDraftLookup({schoolId,uid,currentUid,readDocument,verify,writeReview=null}){
 const fresh=async()=>{
  if(typeof verify!=='function'||!await verify())fail();
  const session=await verifyFinanceSession({schoolId,uid,currentUid,readGrant:readDocument});
  if(!['accountant','approver'].includes(session.role))fail();
  return session;
 };
 const initial=await fresh();
 const notePath=p=>'schools/'+schoolId+'/accounting_salary_full_profile_review_notes/'+p;
 const validNote=(n,v)=>{if(n===null)return null;const keys=['schema','schoolId','fiscalYear','proposalId','makerUid','approverUid','decision','reason','createdAt'].sort().join(',');if(!n||Object.keys(n).sort().join(',')!==keys||n.schema!=='salary-draft-review-note-v1'||n.schoolId!==schoolId||n.fiscalYear!==fy||n.proposalId!==v.proposalId||n.makerUid!==v.makerUid||n.approverUid!==v.approverUid||!['reviewed','returned'].includes(n.decision)||typeof n.reason!=='string'||!n.reason.trim()||n.reason.length>300)fail();return {decision:n.decision,reason:n.reason};};
 async function readOriginal(proposalId){
  if(typeof proposalId!=='string'||!/^[a-f0-9]{32}$/.test(proposalId))fail();
  const u=await fresh();if(u.role!==initial.role)fail();
  const root='schools/'+schoolId+'/',v=await readDocument(root+'accounting_salary_full_profile_inbox/'+proposalId);
  const keys=['schema','schoolId','fiscalYear','proposalId','makerUid','approverUid','staffId','profileJson','createdAt'].sort().join(',');
  if(!v||Object.keys(v).sort().join(',')!==keys||v.schoolId!==schoolId||v.fiscalYear!==fy||v.schema!=='browser-full-salary-inbox-v1'||v.proposalId!==proposalId||!id(v.staffId)||!id(v.makerUid)||!id(v.approverUid)||v.makerUid===v.approverUid||uid!==(u.role==='accountant'?v.makerUid:v.approverUid)||typeof v.profileJson!=='string'||v.profileJson.length>48000)fail();
  let profile;try{profile=JSON.parse(v.profileJson);}catch{fail();}
  const row=await readDocument(root+'staff/'+v.staffId);
  const staff=projectRegisteredSalaryStaff({schoolId,staffDocuments:[{id:v.staffId,data:row}]}).staff[0];
  if(!staff)fail();
  const prepared=prepareFullSalaryProfileProposal(profile,{schoolId,staff:{...staff,schoolId},makerUid:v.makerUid,approverUid:v.approverUid,proposalId});
  const reviewNote=validNote(await readDocument(notePath(proposalId)),v);
  const again=await fresh();if(again.role!==u.role||currentUid()!==uid)fail();
  return {source:v,result:{proposalId,staffName:staff.name,profile:prepared.proposal.profile,monthly:prepared.monthly,reviewNote,draftStored:true,serverFinancialValidation:false,profileActivated:false,postingAuthorized:false,paymentAuthorized:false}};
 }
 const read=async p=>(await readOriginal(p)).result;
 async function review({proposalId,decision,reason}){
  if(initial.role!=='approver'||typeof writeReview!=='function'||!['reviewed','returned'].includes(decision)||typeof reason!=='string'||!reason.trim()||reason!==reason.trim()||reason.length>300||/[\u0000-\u001f\u007f]/.test(reason))fail();
  const {source:v,result}=await readOriginal(proposalId);
  if(result.reviewNote!==null||v.approverUid!==uid)fail();
  await writeReview(notePath(proposalId),{schema:'salary-draft-review-note-v1',schoolId,fiscalYear:fy,proposalId,makerUid:v.makerUid,approverUid:v.approverUid,decision,reason});
  const saved=await read(proposalId);
  if(saved.reviewNote?.decision!==decision||saved.reviewNote.reason!==reason)fail();
  return saved;
 }
 return Object.freeze({session:initial,read,...(initial.role==='approver'&&typeof writeReview==='function'?{review}:{})});
}
export async function connectHostedSalaryDraftLookup({schoolId,auth,db,api,verify}){
 if(db?.app?.options?.projectId!=='smss-exam-portal-v47'||db?._databaseId?.projectId!=='smss-exam-portal-v47')fail();
 const uid=auth.currentUser?.uid;
 return createSalaryDraftLookup({schoolId,uid,currentUid:()=>auth.currentUser?.uid,verify,writeReview:async(path,data)=>{if(!await verify()||auth.currentUser?.uid!==uid)fail();await api.setDoc(api.doc(db,...path.split('/')),{...data,createdAt:api.serverTimestamp()});},readDocument:async path=>{
  const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;
 }});
}
