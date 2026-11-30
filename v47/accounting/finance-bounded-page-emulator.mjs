// Paginated bounded ordinary accounting reads; local Auth/Firestore emulator only.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {boundedSummary} from './finance-bounded-ordinary.mjs';
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export async function readBoundedFinancePage({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['schoolId','fiscalYear','view','pageSize','cursor'].includes(k)))throw Error('Invalid page request');
 const {schoolId,fiscalYear,view,pageSize=25,cursor=null}=request,p=financeStoragePaths(schoolId,fiscalYear);
 if(!['approved','own','submitted','advance','deposit'].includes(view)||!Number.isInteger(pageSize)||pageSize<1||pageSize>50)throw Error('Invalid page');
 if(cursor!==null&&(!cursor||Object.keys(cursor).sort().join(',')!=='after,fiscalYear,revision,schoolId,uid,view'||!validId(cursor.after)||!Number.isSafeInteger(cursor.revision)||cursor.revision<0||cursor.schoolId!==schoolId||cursor.fiscalYear!==fiscalYear||cursor.uid!==user.uid||cursor.view!==view))throw Error('Invalid cursor');
 return db.runTransaction(async tx=>{
  const [s,g,y]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year));
  const school=s.data(),grant=g.data(),year=y.data();
  if(school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==user.uid||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role)||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||!['bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode))throw Error('Access denied');
  const obligation=['advance','deposit'].includes(view),subledger=year.mode==='bounded-subledger-sandbox-v1';
  if(obligation&&!subledger)throw Error('Subledger unavailable');
  if(view==='own'&&grant.role!=='accountant'||view==='submitted'&&grant.role!=='approver')throw Error('View denied');
  if(cursor&&cursor.revision!==year.revision)throw Error('Page changed; reload first page');
  const summary=boundedSummary(year);
  const collection=obligation?p.year+'/subledgers':p.records;
  let query=db.collection(collection).where(obligation?'type':view==='own'?'createdBy':'status','==',view==='own'?user.uid:view).orderBy('__name__');
  if(cursor)query=query.startAfter(db.doc(collection+'/'+cursor.after));
  const snap=await tx.get(query.limit(pageSize+1));
  const selected=snap.docs.slice(0,pageSize);
  const records=selected.map(d=>{
   const r=d.data();
   if(obligation){
    const o=r.original,party=year.parties.find(p=>p.id===o?.partyId);
    if(r.type!==view||d.id!==r.type+'-'+r.id||!validId(r.id)||r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||o?.id!==r.id||o.schoolId!==schoolId||o.fiscalYear!==fiscalYear||o.kind!==(view==='advance'?'issue':'receive')||!party||![o.amountPaisa,r.outstandingPaisa,r.expensePaisa,r.refundedPaisa].every(x=>Number.isSafeInteger(x)&&x>=0)||!Number.isSafeInteger(r.outstandingPaisa+r.expensePaisa+r.refundedPaisa)||r.outstandingPaisa+r.expensePaisa+r.refundedPaisa!==o.amountPaisa||view==='deposit'&&r.expensePaisa!==0)throw Error('Subledger integrity mismatch');
    return {id:r.id,type:r.type,partyName:party.name,original:o,outstandingPaisa:r.outstandingPaisa,expensePaisa:r.expensePaisa,refundedPaisa:r.refundedPaisa,lastDate:r.lastDate};
   }
   if(r.id!==d.id||r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||!(subledger?['transaction','advance','deposit']:['transaction']).includes(r.source?.type)||r.source.data?.schoolId!==schoolId||r.source.data?.fiscalYear!==fiscalYear||r.source.data?.id!==r.id||r.previewOnly!==true||r.postingAuthorized!==false||!['draft','submitted','returned','approved'].includes(r.status)||!Number.isSafeInteger(r.revision)||r.revision<1||!Array.isArray(r.history)||r.history.length!==r.revision||(view==='own'?r.createdBy!==user.uid:r.status!==view))throw Error('Record integrity mismatch');
   return {id:r.id,status:r.status,revision:r.revision,own:r.createdBy===user.uid,source:r.source,reason:r.history.at(-1).reason};
  });
  const nextCursor=snap.size>pageSize?{schoolId,fiscalYear,uid:user.uid,view,revision:year.revision,after:selected.at(-1).id}:null;
  return {format:'smss-bounded-finance-page-v1',schoolId,fiscalYear,view,role:grant.role,yearRevision:year.revision,recordCount:year.recordCount,approvedCount:year.approvedCount,yearStatus:year.status,asOf:year.asOf,subledger,accounts:year.accounts.filter(a=>['cash','bank','income','expense','advance','deposit'].includes(a.type)).map(({id,name,type})=>({id,name,type})),parties:subledger&&grant.role==='accountant'?year.parties.map(({id,name,type})=>({id,name,type})):[],summary,records,nextCursor,documentReads:3+snap.size,emulatorOnly:true,postingAuthorized:false};
 },{readOnly:true});
}
