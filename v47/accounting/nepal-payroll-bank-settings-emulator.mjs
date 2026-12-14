// Synthetic emulator only: bank directory proposals require separate approval.
// No actual bank verification service or payment initiation.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const text=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const rev=x=>Number.isSafeInteger(x)&&x>=0;
const deny=()=>{throw Error('बैंक खाता सेटिङ वा अनुमति मिलेन।');};
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).every(k=>keys.includes(k));
function validateAccount(a,schoolId){
 if(!exact(a,['accountName','bankName','branch','accountNumber','verificationReference'])||!['accountName','bankName','branch','verificationReference'].every(k=>text(a[k]))||typeof a.accountNumber!=='string'||!/^[A-Za-z0-9-]{4,40}$/.test(a.accountNumber))deny();
 return {schoolId,active:true,...a};
}
async function context(tx,db,p,scope,uid){
 const [s,g,y,c]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+uid),db.doc(p.year),db.doc(p.year+'/auxiliary/payroll'));
 const school=s.data(),grant=g.data(),year=y.data(),config=c.data();
 if(school?.id!==scope.schoolId||school.active!==true||grant?.uid!==uid||grant.schoolId!==scope.schoolId||grant.active!==true||!['accountant','approver'].includes(grant.role)||year?.schoolId!==scope.schoolId||year.fiscalYear!==scope.fiscalYear||!['open','closed'].includes(year.status)||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||config?.schoolId!==scope.schoolId||config.fiscalYear!==scope.fiscalYear||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!Array.isArray(config.staff)||config.staff.length>200||!rev(config.revision??0))deny();
 return {grant,year,config};
}
export async function commitBankSettingEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,['schoolId','fiscalYear','recordId','action','expectedRevision','target','account','reason']))deny();
 const {schoolId,fiscalYear,recordId,action,expectedRevision}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 const roles={create:'accountant',edit:'accountant',submit:'accountant',return:'approver',approve:'approver'};
 if(fiscalYear!=='2083/84'||!id(recordId)||!Object.hasOwn(roles,action)||!rev(expectedRevision)||expectedRevision>=50)deny();
 const root=p.year+'/auxiliary/payroll',record=db.doc(root+'/bank_reviews/'+recordId);
 return db.runTransaction(async tx=>{
  const {grant,year,config}=await context(tx,db,p,scope,user.uid),old=(await tx.get(record)).data();
  if(year.status!=='open'||grant.role!==roles[action]||!rev((config.revision??0)+1))deny();
  if(action==='create'?old||expectedRevision!==0:!old||old.schoolId!==schoolId||old.fiscalYear!==fiscalYear||old.id!==recordId||old.revision!==expectedRevision||old.paymentAuthorized!==false)deny();
  if(old&&['edit','submit'].includes(action)&&(old.createdBy!==user.uid||!['draft','returned'].includes(old.status)))deny();
  if(old&&['return','approve'].includes(action)&&(old.createdBy===user.uid||old.status!=='submitted'))deny();
  const fresh=['create','edit'].includes(action),target=fresh?request.target:old.target,account=fresh?validateAccount(request.account,schoolId):old.account;
  if(!exact(target,['kind','staffId'])||!['school','staff'].includes(target.kind)||target.kind==='school'&&Object.hasOwn(target,'staffId')||target.kind==='staff'&&(!id(target.staffId)||!config.staff.some(s=>s.id===target.staffId&&s.schoolId===schoolId&&s.active===true))||old&&(old.target.kind!==target.kind||old.target.staffId!==target.staffId))deny();
  const reason=request.reason??'';if(typeof reason!=='string'||reason.length>200||action==='return'&&!reason.trim())deny();
  const existing=config.paymentDirectory??{...scope,schoolAccount:null,staffAccounts:[],version:0};
  if(existing.schoolId!==schoolId||existing.fiscalYear!==fiscalYear||!Array.isArray(existing.staffAccounts)||existing.staffAccounts.length>200||!rev(existing.version??0))deny();
  const directoryVersion=existing.version??0;
  if(!fresh&&action!=='return'&&old.directoryVersion!==directoryVersion)deny();
  if(action!=='return'&&target.kind==='staff'&&existing.staffAccounts.some(a=>a.staffId!==target.staffId&&a.bankName.toLowerCase()===account.bankName.toLowerCase()&&a.accountNumber===account.accountNumber))deny();
  const revision=expectedRevision+1,status={create:'draft',edit:'draft',submit:'submitted',return:'returned',approve:'approved'}[action];
  const next={...scope,id:recordId,target,account,createdBy:old?.createdBy??user.uid,revision,directoryVersion:fresh?directoryVersion:old.directoryVersion,status,reason,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
  const audit=db.doc(root+'/bank_audit/'+recordId+'-r'+revision);
  if((await tx.get(audit)).exists)deny();
  const update={revision:(config.revision??0)+1};
  if(action==='approve'){
   if(!rev(directoryVersion+1))deny();
   const verified={...account,approval:{recordId,revision,approvedBy:user.uid,approvedAt:new Date().toISOString()}};
   const staffAccounts=target.kind==='staff'?[...existing.staffAccounts.filter(a=>a.staffId!==target.staffId),{...verified,staffId:target.staffId}]:existing.staffAccounts;
   if(staffAccounts.length>200)deny();
   update.paymentDirectory={...existing,schoolAccount:target.kind==='school'?verified:existing.schoolAccount,staffAccounts,version:directoryVersion+1};
  }
  tx.update(db.doc(root),update);if(old)tx.set(record,next);else tx.create(record,next);
  // Audit metadata avoids duplicating full account numbers in every history entry.
  tx.create(audit,{...scope,recordId,revision,actorUid:user.uid,action,target,status,at:new Date().toISOString(),reason,directoryVersion,accountSuffix:account.accountNumber.slice(-4)});
  return {format:'smss-bank-setting-receipt-v1',recordId,status,revision,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 });
}
export async function readBankSettingsEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,['schoolId','fiscalYear','view','pageSize','cursor']))deny();
 const {schoolId,fiscalYear,view,pageSize=25,cursor=null}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!['own','submitted','approved'].includes(view)||!Number.isInteger(pageSize)||pageSize<1||pageSize>50)deny();
 if(cursor&&(!exact(cursor,['schoolId','fiscalYear','uid','view','revision','after'])||cursor.schoolId!==schoolId||cursor.fiscalYear!==fiscalYear||cursor.uid!==user.uid||cursor.view!==view||!rev(cursor.revision)||!id(cursor.after)))deny();
 return db.runTransaction(async tx=>{
  const {grant,year,config}=await context(tx,db,p,scope,user.uid),revision=config.revision??0;
  if(view==='own'&&grant.role!=='accountant'||view==='submitted'&&grant.role!=='approver'||cursor&&cursor.revision!==revision)deny();
  const path=p.year+'/auxiliary/payroll/bank_reviews';
  let query=db.collection(path).where(view==='own'?'createdBy':'status','==',view==='own'?user.uid:view).orderBy('__name__');
  if(cursor)query=query.startAfter(db.doc(path+'/'+cursor.after));
  const snap=await tx.get(query.limit(pageSize+1)),selected=snap.docs.slice(0,pageSize);
  const rows=selected.map(d=>{const r=d.data();if(r.id!==d.id||r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||r.paymentAuthorized!==false||(view==='own'?r.createdBy!==user.uid:r.status!==view))deny();return {id:r.id,target:r.target,account:r.account,revision:r.revision,status:r.status,own:r.createdBy===user.uid,reason:r.reason};});
  const directory=config.paymentDirectory,mask=a=>a?{bankName:a.bankName,branch:a.branch,accountName:a.accountName,accountSuffix:a.accountNumber.slice(-4)}:null;
  return {format:'smss-bank-setting-page-v1',...scope,role:grant.role,view,yearStatus:year.status,rows,staff:config.staff.filter(s=>s.schoolId===schoolId&&s.active===true).map(({id,name})=>({id,name})),directory:{schoolAccount:mask(directory?.schoolAccount),staffAccounts:(directory?.staffAccounts??[]).map(a=>({...mask(a),staffId:a.staffId}))},nextCursor:snap.size>pageSize?{...scope,uid:user.uid,view,revision,after:selected.at(-1).id}:null,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}
