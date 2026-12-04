// Read one whole month, bounded to the existing 200-staff sandbox limit.
// No client-supplied amounts or bank accounts. No payment or write.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {monthlyPayrollDocuments} from './nepal-payroll-monthly-documents.mjs';
import {annualPayrollSummary} from './nepal-payroll-annual-summary.mjs';
import {monthIndex} from './nepal-payroll-2083.mjs';
const deny=()=>{throw Error('तलब प्रतिवेदन वा अनुमति मिलेन।');};
export async function readMonthlyPayrollDocuments({auth,db,idToken,request,includeBank=true}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||Array.isArray(request)||Object.keys(request).sort().join(',')!=='fiscalYear,month,schoolId')deny();
 const {schoolId,fiscalYear,month}=request;
 if(fiscalYear!=='2083/84')deny();monthIndex(month);
 return db.runTransaction(tx=>readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month,includeBank}),{readOnly:true});
}
// Internal helper for an already verified server-side user and a single transaction.
export async function readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month,includeBank=true}){
 const p=financeStoragePaths(schoolId,fiscalYear);if(fiscalYear!=='2083/84')deny();monthIndex(month);
 const root=p.year+'/auxiliary/payroll';
  const [s,g,y,c]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year),db.doc(root));
  const school=s.data(),grant=g.data(),year=y.data(),config=c.data();
  if(school?.id!==schoolId||school.active!==true||grant?.uid!==user.uid||grant.schoolId!==schoolId||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role)||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||!['open','closed'].includes(year.status)||!['sandbox','bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(year.mode)||config?.schoolId!==schoolId||config.fiscalYear!==fiscalYear||config.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1'||config.payrollPolicy!=='nepal-2083-v1')deny();
  const snap=await tx.get(db.collection(root+'/registers').where('month','==',month).limit(201));
  if(snap.size>200)deny();
  const registers=snap.docs.map(d=>{const r=d.data();if(d.id!==month+'_'+r.staffId)deny();return r;});
  // Verify each approved register against its originating approved record.
  const slots=registers.length?await tx.getAll(...registers.map(r=>db.doc(root+'/slots/'+month+'_'+r.staffId))):[];
  if(slots.some(s=>{const d=s.data();return !d||d.schoolId!==schoolId||d.fiscalYear!==fiscalYear||typeof d.recordId!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(d.recordId);}))deny();
  const records=slots.length?await tx.getAll(...slots.map(s=>db.doc(root+'/records/'+s.data().recordId))):[];
  for(let i=0;i<registers.length;i++){
   const r=registers[i],a=records[i].data(),d=a?.source;
   if(!a||a.id!==records[i].id||a.schoolId!==schoolId||a.fiscalYear!==fiscalYear||a.module!=='payroll'||a.status!=='approved'||a.postingAuthorized!==false||a.paymentAuthorized!==false||d?.staffId!==r.staffId||d.month!==month||d.reference!==r.row?.reference||d.basicPaisa!==r.row?.basicPaisa||d.policyInput?.profileId!==r.profileId||d.policyInput?.profileVersion!==r.profileVersion||JSON.stringify(d.policyInput?.funding?.map(f=>[f.id,f.type,f.reference,f.amountPaisa]).sort())!==JSON.stringify(r.funding?.map(f=>[f.id,f.type,f.reference,f.amountPaisa]).sort())||JSON.stringify(d.lines.map(l=>[l.componentId,l.amountPaisa]).sort())!==JSON.stringify(r.row.lines.map(l=>[l.componentId,l.amountPaisa]).sort()))deny();
  }
  return monthlyPayrollDocuments({schoolId,fiscalYear,month,school,staff:config.staff,profiles:config.profiles,registers,revision:config.revision??0,role:grant.role,paymentDirectory:!includeBank||grant.role==='auditor'?null:config.paymentDirectory??null});
}

// Limit annual reads to requested elapsed months; do not expose account details.
// Every month is server-verified and must share one payroll revision.
export async function readAnnualPayrollEmulator({auth,db,idToken,request}){
 if(!request||Array.isArray(request)||Object.keys(request).sort().join(',')!=='fiscalYear,schoolId,throughMonth')deny();
 const {schoolId,fiscalYear,throughMonth}=request;if(fiscalYear!=='2083/84')deny();
 const end=monthIndex(throughMonth),user=await verifyFinanceEmulatorToken({auth,db,idToken});
 return db.runTransaction(async tx=>{
  const documents=[];
  for(let i=0;i<=end;i++){
   const month=(i<9?'2083':'2084')+'-'+String((i+3)%12+1).padStart(2,'0');
   const d=await readMonthlyPayrollInTransaction({tx,db,user,schoolId,fiscalYear,month,includeBank:false});
   if(d.schoolId!==schoolId||d.fiscalYear!==fiscalYear||d.month!==month||documents.length&&(d.revision!==documents[0].revision||d.role!==documents[0].role))deny();
   documents.push(d);
  }
  return {...annualPayrollSummary({schoolId,fiscalYear,documents}),throughMonth,role:documents[0].role,schoolName:documents[0].schoolName,schoolAddress:documents[0].schoolAddress};
 },{readOnly:true});
}
