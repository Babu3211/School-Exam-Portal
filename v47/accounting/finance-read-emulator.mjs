import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {approvedSourcePreview} from './review-preview.mjs';
import {buildUnifiedAccountingPreview} from './unified-preview.mjs';
// Demo-only read boundary. Accountant sees own drafts plus approved records;
// approver sees submitted/approved records; auditor sees approved records only.
export async function readFinanceEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||Object.keys(request).sort().join(',')!=='fiscalYear,schoolId')throw Error('Invalid scope');
 const {schoolId,fiscalYear}=request,p=financeStoragePaths(schoolId,fiscalYear);
 return db.runTransaction(async tx=>{
  const [s,g,y]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year));
  const school=s.data(),grant=g.data(),year=y.data();
  if(school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==user.uid||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role)||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.mode!=='sandbox'||!['open','closed'].includes(year.status))throw Error('Access denied');
  const snap=await tx.get(db.collection(p.records).limit(201));
  if(snap.size>200||snap.size!==year.recordCount||!Number.isSafeInteger(year.revision))throw Error('Record count mismatch');
  const records=snap.docs.map(d=>{const x=d.data();if(x.id!==d.id)throw Error('Record identity mismatch');return x;});
  const approved=buildUnifiedAccountingPreview({schoolId,fiscalYear,asOf:year.asOf,accounts:year.accounts,parties:year.parties,budgets:year.budgets,opening:year.opening,...approvedSourcePreview({schoolId,fiscalYear,records})});
  const visible=records.filter(r=>r.status==='approved'||(grant.role==='accountant'&&r.createdBy===user.uid)||(grant.role==='approver'&&r.status==='submitted'));
  return {format:'smss-finance-emulator-read-v1',schoolId,fiscalYear,role:grant.role,yearRevision:year.revision,yearStatus:year.status,asOf:year.asOf,accounts:year.accounts.filter(a=>a.active===true&&a.schoolId===schoolId&&['bank','cash','income','expense'].includes(a.type)).map(({id,name,type})=>({id,name,type})),records:visible.map(r=>({id:r.id,status:r.status,revision:r.revision,own:r.createdBy===user.uid,source:r.source,reason:r.history.at(-1).reason})),summary:approved.summary,emulatorOnly:true,postingAuthorized:false};
 },{readOnly:true});
}
