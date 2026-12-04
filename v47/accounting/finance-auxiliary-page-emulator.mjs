// Authenticated auxiliary page reads; no client access to private collections.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,160}$/.test(x);
const int=x=>Number.isSafeInteger(x)&&x>=0;
const deny=()=>{throw Error('जिन्सी वा तलब विवरणको अनुमति मिलेन।');};
export async function readAuxiliaryPage({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||Array.isArray(request)||Object.keys(request).some(k=>!['schoolId','fiscalYear','module','view','pageSize','cursor'].includes(k)))deny();
 const {schoolId,fiscalYear,module,view,pageSize=25,cursor=null}=request,p=financeStoragePaths(schoolId,fiscalYear);
 if(!['inventory','payroll'].includes(module)||!['own','submitted','approved','register'].includes(view)||!Number.isInteger(pageSize)||pageSize<1||pageSize>50)deny();
 if(cursor!==null&&(!cursor||Object.keys(cursor).sort().join(',')!=='after,fiscalYear,module,revision,schoolId,uid,view'||!validId(cursor.after)||!int(cursor.revision)||cursor.schoolId!==schoolId||cursor.fiscalYear!==fiscalYear||cursor.uid!==user.uid||cursor.module!==module||cursor.view!==view))deny();
 const root=p.year+'/auxiliary/'+module;
 return db.runTransaction(async tx=>{
  const [s,g,y,c]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year),db.doc(root));
  const school=s.data(),grant=g.data(),year=y.data(),config=c.data();
  if(school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==user.uid||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role)||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||!['open','closed'].includes(year.status)||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||config?.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.module!==module||config.mode!=='auxiliary-sandbox-v1')deny();
  const revision=config.revision??0;
  if(!int(revision)||cursor&&cursor.revision!==revision||view==='own'&&grant.role!=='accountant'||view==='submitted'&&grant.role!=='approver')deny();
  const collection=root+'/'+(view==='register'?'registers':'records');
  let query=db.collection(collection);
  if(view!=='register')query=query.where(view==='own'?'createdBy':'status','==',view==='own'?user.uid:view);
  query=query.orderBy('__name__');
  if(cursor)query=query.startAfter(db.doc(collection+'/'+cursor.after));
  const snap=await tx.get(query.limit(pageSize+1)),selected=snap.docs.slice(0,pageSize);
  const rows=selected.map(d=>{
   const r=d.data();
   if(r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||r.postingAuthorized!==false)deny();
   if(view==='register'){
    if(module==='inventory'){
     const v=r.register;if(r.itemId!==d.id||v?.itemId!==r.itemId||![v.warehouseQty,v.assignedQty,v.purchasePaisa,v.totalOnHandQty].every(int)||v.totalOnHandQty!==v.warehouseQty+v.assignedQty)deny();
     return {id:d.id,...v};
    }
    const v=r.row;if(d.id!==r.month+'_'+r.staffId||v?.staffId!==r.staffId||r.paymentAuthorized!==false||r.statutoryRatesVerified!==false||![v.basicPaisa,v.grossPaisa,v.deductionPaisa,v.netPaisa].every(int)||v.netPaisa!==v.grossPaisa-v.deductionPaisa)deny();
    return {id:d.id,month:r.month,...v};
   }
   if(r.id!==d.id||r.module!==module||r.paymentAuthorized!==false||r.previewOnly!==true||!int(r.revision)||r.revision<1||r.source?.schoolId!==schoolId||r.source?.fiscalYear!==fiscalYear||!['draft','returned','submitted','approved'].includes(r.status)||(view==='own'?r.createdBy!==user.uid:r.status!==view))deny();
   return {id:r.id,status:r.status,revision:r.revision,own:r.createdBy===user.uid,source:r.source};
  });
  const nextCursor=snap.size>pageSize?{schoolId,fiscalYear,module,view,uid:user.uid,revision,after:selected.at(-1).id}:null;
  return {format:'smss-auxiliary-page-v1',schoolId,fiscalYear,module,view,role:grant.role,yearStatus:year.status,revision,rows,nextCursor,documentReads:4+snap.size,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}
