// Calculation-only monthly payroll endpoint, authenticated and loopback emulator only.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {resolvePayroll2083} from './nepal-payroll-policy-resolver.mjs';
const deny=()=>{throw Error('मासिक तलब गणना वा अनुमति मिलेन।');};
export async function previewMonthlyPayrollEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['schoolId','fiscalYear','input'].includes(k)))deny();
 const {schoolId,fiscalYear,input}=request,p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||!input||Object.hasOwn(input,'funding'))deny();
 const root=p.year+'/auxiliary/payroll';
 return db.runTransaction(async tx=>{
  const [s,g,y,c]=await tx.getAll(db.doc(p.school),db.doc(p.grants+'/'+user.uid),db.doc(p.year),db.doc(root));
  const school=s.data(),grant=g.data(),year=y.data(),config=c.data();
  if(school?.id!==schoolId||school.active!==true||grant?.uid!==user.uid||grant.schoolId!==schoolId||grant.active!==true||grant.role!=='accountant'||year?.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||!['bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1','sandbox'].includes(year.mode)||config?.module!=='payroll'||config.mode!=='auxiliary-sandbox-v1')deny();
  const result=resolvePayroll2083({schoolId,fiscalYear,config,input,requireFunding:false});
  return {format:'smss-monthly-payroll-preview-v1',schoolId,fiscalYear,month:input.month,profileId:result.profileId,profileVersion:result.profileVersion,row:result.row,appointment:result.appointment,emulatorOnly:true,previewOnly:true,postingAuthorized:false,paymentAuthorized:false,statutoryRatesVerified:false};
 },{readOnly:true});
}
