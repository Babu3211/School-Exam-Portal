// Emulator only. Identifier records are segregated from general payroll responses.
// Approval is immutable until a separately reviewed amendment workflow exists.
import {createHash} from 'node:crypto';
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {reviewFundIdentifier,memberIdentifierKind,identifiedFundSheet} from './nepal-payroll-fund-identifiers.mjs';
import {fundImportReadiness} from './nepal-payroll-import-readiness.mjs';
import {readMonthlyPayrollInTransaction} from './nepal-payroll-documents-emulator.mjs';
const deny=()=>{throw Error('कोष सदस्य सेटिङ वा अनुमति मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const exact=(r,keys)=>r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).sort().join(',')===keys.slice().sort().join(',');
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex');
const rev=x=>Number.isSafeInteger(x)&&x>=0;
async function context(tx,db,p,scope,uid){
 const root=p.year+'/auxiliary/payroll';
 const [s,g,y,c]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+uid),db.doc(p.year),db.doc(root));
 const school=s.data(),grant=g.data(),year=y.data(),config=c.data();
 const same=x=>x?.schoolId===scope.schoolId&&x.fiscalYear===scope.fiscalYear;
 if(school?.id!==scope.schoolId||school.active!==true||grant?.uid!==uid||grant.schoolId!==scope.schoolId||grant.active!==true||!['accountant','approver'].includes(grant.role)||!same(year)||!['open','closed'].includes(year.status)||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||!same(config)||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1'||!Array.isArray(config.staff)||config.staff.length>200||!rev(config.revision??0))deny();
 return {root,grant,year,config};
}
export async function commitFundIdentifierEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,['schoolId','fiscalYear','staffId','kind','action','expectedRevision','proposal']))deny();
 const {schoolId,fiscalYear,staffId,kind,action,expectedRevision,proposal}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!id(staffId)||memberIdentifierKind(kind)!==kind||!rev(expectedRevision))deny();
 if(['draft','edit'].includes(action)?(!exact(proposal,['number','evidenceReference'])||(action==='draft'?expectedRevision!==0:expectedRevision<1)):proposal!==null)deny();
 return db.runTransaction(async tx=>{
  const {root,grant,year,config}=await context(tx,db,p,scope,user.uid);
  if(year.status!=='open'||!rev((config.revision??0)+1))deny();
  const key=hash([kind,staffId]),record=db.doc(root+'/fund_identifiers/'+key),old=(await tx.get(record)).data()??null;
  if((old?.revision??0)!==expectedRevision||old&&(old.staffId!==staffId||old.kind!==kind))deny();
  const next=reviewFundIdentifier({...scope,staff:config.staff,grant,actorUid:user.uid,action,old,proposal:['draft','edit'].includes(action)?{staffId,kind,...proposal}:null});
  const audit=db.doc(root+'/fund_identifier_audit/'+key+'-r'+next.revision);
  if((await tx.get(audit)).exists)deny();
  let index=null;
  if(action==='approve'){
   index=db.doc(root+'/fund_identifier_refs/'+hash([kind,next.number.toUpperCase()]));
   if((await tx.get(index)).exists)deny();
  }
  if(old)tx.set(record,next);else tx.create(record,next);
  if(index)tx.create(index,{...scope,kind,staffId,recordKey:key});
  tx.create(audit,{...scope,staffId,kind,actorUid:user.uid,action,status:next.status,revision:next.revision,at:new Date().toISOString()});
  tx.update(db.doc(root),{revision:(config.revision??0)+1});
  return {format:'smss-fund-id-receipt-v1',staffId,kind,status:next.status,revision:next.revision,emulatorOnly:true,postingAuthorized:false};
 });
}
export async function readFundIdentifierEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,['schoolId','fiscalYear','staffId','kind']))deny();
 const {schoolId,fiscalYear,staffId,kind}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||staffId!==null&&!id(staffId)||memberIdentifierKind(kind)!==kind)deny();
 return db.runTransaction(async tx=>{
  const {root,grant,year,config}=await context(tx,db,p,scope,user.uid);
  if(staffId===null)return {format:'smss-fund-id-staff-v1',...scope,role:grant.role,yearStatus:year.status,kind,staff:config.staff.filter(s=>s.schoolId===schoolId&&s.active===true&&id(s.id)).map(s=>({id:s.id,name:s.name})),emulatorOnly:true,postingAuthorized:false};
  if(!config.staff.some(s=>s.id===staffId&&s.schoolId===schoolId&&s.active===true))deny();
  const r=(await tx.get(db.doc(root+'/fund_identifiers/'+hash([kind,staffId])))).data();
  if(r&&(r.schoolId!==schoolId||r.fiscalYear!==fiscalYear||r.staffId!==staffId||r.kind!==kind||r.syntheticOnly!==true))deny();
  const canSee=r&&(grant.role==='accountant'&&r.createdBy===user.uid&&r.status!=='approved'||grant.role==='approver'&&r.status==='submitted');
  return {format:'smss-fund-id-page-v1',...scope,role:grant.role,yearStatus:year.status,staffId,kind,record:r?{status:r.status,revision:r.revision,number:canSee?r.number:'',maskedNumber:r.number.slice(-4),evidenceReference:canSee?r.evidenceReference:'',own:r.createdBy===user.uid}:null,emulatorOnly:true,postingAuthorized:false};
 },{readOnly:true});
}
export async function readIdentifiedFundSheetEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!exact(request,['schoolId','fiscalYear','month','fundId']))deny();
 const {schoolId,fiscalYear,month,fundId}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear),kind=memberIdentifierKind(fundId);
 if(fiscalYear!=='2083/84')deny();
 return db.runTransaction(async tx=>{
  const doc=await readMonthlyPayrollInTransaction({tx,db,user,...scope,month,includeBank:false});
  if(!doc.complete||!['accountant','approver'].includes(doc.role))deny();
  const rows=await readApprovedFundIdentifiers({tx,db,p,scope,kind});
  const report=identifiedFundSheet(doc,fundId,{...scope,syntheticOnly:true,rows}),readiness=fundImportReadiness(report);
  return {format:'smss-identified-fund-sheet-v1',...scope,month,role:doc.role,schoolName:doc.schoolName,schoolAddress:doc.schoolAddress,monthName:doc.monthName,revision:doc.revision,complete:true,report,readiness,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
 },{readOnly:true});
}

// Internal read helper: callers must first verify identity and scoped payroll access.
export async function readApprovedFundIdentifiers({tx,db,p,scope,kind}){
 const {schoolId,fiscalYear}=scope;
  const root=p.year+'/auxiliary/payroll',snap=await tx.get(db.collection(root+'/fund_identifiers').where('kind','==',kind).where('status','==','approved').limit(201));
  if(snap.size>200)deny();
  const rows=snap.docs.map(s=>{const r=s.data();if(s.id!==hash([kind,r.staffId])||r.kind!==kind)deny();return r;});
  if(rows.length){
   const indexes=await tx.getAll(...rows.map(r=>db.doc(root+'/fund_identifier_refs/'+hash([kind,r.number.toUpperCase()]))));
   for(let i=0;i<rows.length;i++){const x=indexes[i].data(),r=rows[i];if(x?.schoolId!==schoolId||x.fiscalYear!==fiscalYear||x.kind!==kind||x.staffId!==r.staffId||x.recordKey!==hash([kind,r.staffId]))deny();}
  }
 return rows;
}
