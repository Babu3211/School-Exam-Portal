// Local Auth + Firestore emulator only. Never exposed by a production route.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {planReceiptControlDraft,validateOld} from './receipt-control-draft-plan.mjs';
const deny=()=>{throw Error('Synthetic receipt access refused');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(x,k)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===k;
function checkMember(m,g,uid,schoolId){
 if(!id(uid)||!exact(g,'active,role,schoolId,uid')||g.uid!==uid||g.schoolId!==schoolId||g.active!==true||!exact(m,'active,role,schoolId,uid')||m.uid!==uid||m.schoolId!==schoolId||m.active!==true||!((g.role==='accountant'&&m.role==='teacher')||(g.role==='approver'&&m.role==='school_admin')))deny();
}
async function context({auth,db,idToken,request,write}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,write?'command,fiscalYear,schoolId':'fiscalYear,schoolId')||request.fiscalYear!=='2083/84'||!id(user.uid))deny();
 const {schoolId,fiscalYear}=request,p=financeStoragePaths(schoolId,fiscalYear);
 return {uid:user.uid,schoolId,fiscalYear,p,scope:{schoolId,fiscalYear},draftPath:p.year+'/receipt_control_demo/register'};
}
async function load(tx,db,c){
 const {uid,p,schoolId,draftPath,scope}=c;
 const [s,g,m,d]=await tx.getAll(...[p.school,p.grants+'/'+uid,p.school+'/members/'+uid,draftPath].map(x=>db.doc(x)));
 const school=s.data(),grant=g.data(),old=d.data()??null;
 if(school?.id!==schoolId||school.active!==true)deny();
 checkMember(m.data(),grant,uid,schoolId);
 if(old){
  validateOld(old,scope);
  if(grant.role==='accountant'&&old.makerUid!==uid)deny();
  if(grant.role==='approver'){
   if(old.makerUid===uid)deny();
   const [mg,mm]=await tx.getAll(db.doc(p.grants+'/'+old.makerUid),db.doc(p.school+'/members/'+old.makerUid));
   checkMember(mm.data(),mg.data(),old.makerUid,schoolId);
   if(mg.data().role!=='accountant')deny();
  }
 }
 return {school,grant,old};
}
export async function readReceiptDraftEmulator(args){
 const c=await context({...args,write:false}),{db}=args;
 return db.runTransaction(async tx=>{
  const {old}=await load(tx,db,c);
  return {draft:old,emulatorOnly:true,postingAuthorized:false};
 },{readOnly:true});
}
export async function commitReceiptDraftEmulator(args){
 const c=await context({...args,write:true}),{db}=args,command=structuredClone(args.request.command);
 return db.runTransaction(async tx=>{
  const {school,grant,old}=await load(tx,db,c);
  const plan=planReceiptControlDraft({...c.scope,school,grant,actorUid:c.uid,old,command,serverTime:new Date().toISOString()});
  const [draft,audit]=plan.changes;
  if(draft.path!==c.draftPath||audit.path!==c.p.year+'/receipt_control_demo_audit/r'+plan.draft.revision||audit.op!=='create'||(await tx.get(db.doc(audit.path))).exists)deny();
  if(draft.op==='create')tx.create(db.doc(draft.path),draft.data);
  else if(draft.op==='replace')tx.set(db.doc(draft.path),draft.data);
  else deny();
  tx.create(db.doc(audit.path),audit.data);
  return {draft:plan.draft,totals:plan.totals,emulatorOnly:true,officialReceiptIssued:false,postingAuthorized:false};
 },{maxAttempts:5});
}
