// Salary setting maker/checker workflow for local synthetic emulators only.
// Never edit an already approved profile or a real staff record.
import {isDeepStrictEqual} from 'node:util';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {planSalaryProfileTransition} from './nepal-payroll-profile-plan.mjs';
export async function commitSalaryProfileEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||typeof request!=='object'||Array.isArray(request)||!['create','edit','submit','return','approve'].includes(request.action)||typeof request.recordId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(request.recordId)||request.fiscalYear!=='2083/84')throw Error('तलब सेटिङ वा स्वीकृति मिलेन।');
 const {schoolId,fiscalYear,recordId}=request,p=financeStoragePaths(schoolId,fiscalYear),root=p.year+'/auxiliary/payroll',record=db.doc(root+'/profile_reviews/'+recordId);
 return db.runTransaction(async tx=>{
  const [s,g,y,c,r]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year),db.doc(root),record);
  const plan=planSalaryProfileTransition({actorUid:user.uid,request,school:s.data(),grant:g.data(),year:y.data(),config:c.data(),old:r.data(),now:new Date().toISOString()});
  // A new revision must extend the exact existing audit head. Reject missing,
  // altered or future-dated history before writing any record or config.
  if(r.exists){
   const previous=(await tx.get(db.doc(root+'/profile_audit/'+recordId+'-r'+r.data().revision))).data();
   if(!previous||previous.schoolId!==schoolId||previous.fiscalYear!==fiscalYear||previous.recordId!==recordId||previous.revision!==r.data().revision||!isDeepStrictEqual(previous.after,r.data())||typeof previous.at!=='string'||!Number.isFinite(Date.parse(previous.at))||new Date(previous.at).toISOString()!==previous.at||previous.at>plan.audit.at)throw Error('तलब सेटिङको पुरानो अभिलेख मिलेन।');
  }
  const audit=db.doc(root+'/profile_audit/'+plan.auditId);
  if((await tx.get(audit)).exists)throw Error('तलब सेटिङ वा स्वीकृति मिलेन।');
  tx.update(db.doc(root),plan.configPatch);
  if(plan.createRecord)tx.create(record,plan.record);else tx.set(record,plan.record);
  tx.create(audit,plan.audit);
  return {format:'smss-payroll-profile-receipt-v1',record:plan.record,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 });
}
