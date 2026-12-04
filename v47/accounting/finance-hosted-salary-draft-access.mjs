// The shared school session is reused; a privileged, school-specific assignment
// must be freshly confirmed by the server before exposing the real draft form.
import {createHostedFullSalaryDraftInboxClient} from './finance-browser-salary-client.mjs';
import {createFullSalaryFormDraftSaver} from './finance-browser-salary-form-bridge.mjs';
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
