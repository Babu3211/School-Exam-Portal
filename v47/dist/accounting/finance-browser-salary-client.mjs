// Direct Firestore Web SDK candidate; demo-only until independent release approval.
import {prepareFullSalaryProfileProposal} from './finance-browser-salary-form-bridge.mjs';
import {TEACHER_SCALE_2083} from './nepal-payroll-2083.mjs';
const project='demo-smss-v47-accounting',fy='2083/84';
const fail=()=>{throw Error('तलब प्रस्ताव वा अनुमति मिलेन।');};
const exact=(o,k)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).sort().join(',')===[...k].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const pid=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const ref=x=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=160&&!/[\u0000-\u001f]/.test(x);
const common=['schoolId','proposalId','staffId','approverUid','fromPeriod','toPeriod','appointmentReference','decisionReference','payBasis'];
function scope(s){if(typeof s!=='string'||!/^\d{9}$/.test(s))fail();return 'schools/'+s+'/';}
export function salaryBrowserProposal(input,uid){
 if(!id(uid)||!input||!['fixed','annex7'].includes(input.payBasis))fail();
 const fixed=input.payBasis==='fixed';
 if(!exact(input,[...common,...(fixed?['fixedPaisa']:['scaleId','earnedGrades','eligibilityReference'])]))fail();
 const {schoolId,proposalId,staffId,approverUid,fromPeriod,toPeriod,appointmentReference,decisionReference}=input;
 scope(schoolId);
 if(!pid(proposalId)||!id(staffId)||!id(approverUid)||approverUid===uid||!Number.isInteger(fromPeriod)||!Number.isInteger(toPeriod)||fromPeriod<1||toPeriod>12||fromPeriod>toPeriod||!ref(appointmentReference)||!ref(decisionReference))fail();
 const base={schoolId,fiscalYear:fy,proposalId,makerUid:uid,approverUid,staffId,fromPeriod,toPeriod,appointmentReference,decisionReference};
 if(fixed){if(!Number.isSafeInteger(input.fixedPaisa)||input.fixedPaisa<1||input.fixedPaisa>1000000000)fail();return {...base,schema:'browser-fixed-salary-proposal-v1',fixedPaisa:input.fixedPaisa};}
 const scale=TEACHER_SCALE_2083.find(x=>x.id===input.scaleId),g=input.earnedGrades;
 if(!scale||!Number.isInteger(g)||g<0||g>scale.maxGrades||!ref(input.eligibilityReference))fail();
 return {...base,schema:'browser-annex7-salary-proposal-v1',scaleId:scale.id,earnedGrades:g,monthlyPaisa:scale.basePaisa+g*scale.gradePaisa,eligibilityReference:input.eligibilityReference};
}
export function createBrowserSalaryClient({db,api,verifiedSession}){
 // A production project cannot be used even if a caller passes a fake session.
 if(db?.app?.options?.projectId!==project||db?._databaseId?.projectId!==project||typeof verifiedSession!=='function')fail();
 const check=async(s,role)=>{const u=await verifiedSession();if(u?.schoolId!==s||!id(u.uid)||!['accountant','approver'].includes(u.role)||role&&u.role!==role)fail();return u;};
 const path=(s,c,p)=>{if(!pid(p))fail();return api.doc(db,scope(s)+c+'/'+p);};
 const proposals='accounting_salary_browser_proposals',decisions='accounting_salary_browser_decisions';
 const read=async(s,p)=>{const u=await check(s);const snapshot=await api.getDocFromServer(path(s,proposals,p));const v=snapshot.data();if(!snapshot.exists()||v.schoolId!==s||v.fiscalYear!==fy||v.proposalId!==p||![v.makerUid,v.approverUid].includes(u.uid))fail();const again=await check(s,u.role);if(again.uid!==u.uid)fail();return v;};
 return Object.freeze({
  async save(input){const u=await check(input?.schoolId,'accountant');const v=salaryBrowserProposal(input,u.uid);await api.setDoc(path(v.schoolId,proposals,v.proposalId),{...v,createdAt:api.serverTimestamp()});return {proposalId:v.proposalId,proposalStored:true,postingAuthorized:false,paymentAuthorized:false};},
  read,
  async review({schoolId,proposalId,decision,reason}){const u=await check(schoolId,'approver');if(!['approve','return'].includes(decision)||typeof reason!=='string'||reason!==reason.trim()||reason.length>300||decision==='return'&&!reason||/[\u0000-\u001f]/.test(reason))fail();const v=await read(schoolId,proposalId);const again=await check(schoolId,'approver');if(again.uid!==u.uid||v.approverUid!==u.uid||v.makerUid===u.uid)fail();await api.setDoc(path(schoolId,decisions,proposalId),{schoolId,fiscalYear:fy,proposalId,makerUid:v.makerUid,approverUid:u.uid,decision,reason,schema:'browser-fixed-salary-decision-v1',createdAt:api.serverTimestamp()});return {proposalId,reviewRecorded:true,profileActivated:false,postingAuthorized:false,paymentAuthorized:false};}
 });
}

// Store full draft input for review, never an active salary profile. The
// emulator rules validate the envelope, not the JSON's financial semantics.
export function createFullSalaryDraftInboxClient(options){
 return fullDraftInbox(options,project);
}
// Only the explicitly provisioned hosted draft mode uses this separate entry point.
// All other finance operations retain the original emulator project guard.
export function createHostedFullSalaryDraftInboxClient(options){
 return fullDraftInbox(options,'smss-exam-portal-v47');
}
function fullDraftInbox({db,api,verifiedSession},expectedProject){
 if(db?.app?.options?.projectId!==expectedProject||db?._databaseId?.projectId!==expectedProject||typeof verifiedSession!=='function')fail();
 const check=async(s,role)=>{scope(s);const u=await verifiedSession();if(u?.schoolId!==s||!id(u.uid)||!['accountant','approver'].includes(u.role)||role&&u.role!==role||expectedProject!==project&&(u.role!=='accountant'||u.authorization!=='salary-draft-assignment-server-read'||!id(u.approverUid)||u.approverUid===u.uid))fail();return u;};
 const path=(s,p)=>{if(!pid(p))fail();return api.doc(db,scope(s)+'accounting_salary_full_profile_inbox/'+p);};
 const readRaw=async(s,p)=>{const u=await check(s);const snapshot=await api.getDocFromServer(path(s,p)),v=snapshot.data();if(!snapshot.exists()||v.schema!=='browser-full-salary-inbox-v1'||v.schoolId!==s||v.fiscalYear!==fy||v.proposalId!==p||![v.makerUid,v.approverUid].includes(u.uid)||typeof v.profileJson!=='string'||v.profileJson.length>48000)fail();const again=await check(s,u.role);if(again.uid!==u.uid)fail();return v;};
 // Reconcile only the original immutable ID and exact original input. This
 // is a server read, not a retry, approval, or active payroll write.
 const expectedDraft=(profile,{schoolId,staff,approverUid,proposalId},u)=>{
  if(expectedProject!==project&&u.approverUid!==approverUid)fail();
  const prepared=prepareFullSalaryProfileProposal(profile,{schoolId,staff,makerUid:u.uid,approverUid,proposalId});
  const profileJson=JSON.stringify(prepared.proposal.profile);if(profileJson.length>48000)fail();
  return {schema:'browser-full-salary-inbox-v1',schoolId,fiscalYear:fy,proposalId,makerUid:u.uid,approverUid,staffId:profile.staffId,profileJson};
 };
 const confirmDraft=async draft=>{
  const stored=await readRaw(draft.schoolId,draft.proposalId);
  if(!Object.keys(draft).every(k=>stored[k]===draft[k]))fail();
  const current=await check(draft.schoolId,'accountant');if(current.uid!==draft.makerUid)fail();
  return {proposalId:draft.proposalId,draftStored:true,proposalStored:false,serverFinancialValidation:false,profileActivated:false,postingAuthorized:false,paymentAuthorized:false};
 };
 return Object.freeze({
  async save(profile,context){
   const u=await check(context?.schoolId,'accountant'),draft=expectedDraft(profile,context,u);
   await api.setDoc(path(draft.schoolId,draft.proposalId),{...draft,createdAt:api.serverTimestamp()});
   return confirmDraft(draft);
  },
  async reconcile(profile,context){
   const u=await check(context?.schoolId,'accountant');
   return confirmDraft(expectedDraft(profile,context,u));
  },
  async read(s,p,staff){
   const v=await readRaw(s,p);if(v.staffId!==staff?.id)fail();
   let profile;try{profile=JSON.parse(v.profileJson);}catch{fail();}
   const prepared=prepareFullSalaryProfileProposal(profile,{schoolId:s,staff,makerUid:v.makerUid,approverUid:v.approverUid,proposalId:p});
   return {...prepared,draftStored:true,serverFinancialValidation:false};
  }
 });
}
