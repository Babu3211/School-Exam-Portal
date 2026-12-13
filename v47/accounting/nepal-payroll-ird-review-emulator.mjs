// Read-only IRD preparation endpoints. No tax filing, payment or persistent
// storage of user-entered transaction details. Authenticated emulator only.
import {verifyFinanceEmulatorToken} from './finance-auth-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
import {readMonthlyPayrollInTransaction} from './nepal-payroll-documents-emulator.mjs';
import {readApprovedFundIdentifiers} from './nepal-payroll-fund-identifiers-emulator.mjs';
import {approvedIdentifierLookup} from './nepal-payroll-fund-identifiers.mjs';
import {prepareIrdTransactionDraft} from './nepal-payroll-ird-transaction-draft.mjs';
const deny=()=>{throw Error('IRD विवरण वा अनुमति मिलेन।');};
const exact=(r,keys)=>r&&typeof r==='object'&&!Array.isArray(r)&&Object.keys(r).sort().join(',')===keys.slice().sort().join(',');
export async function readIrdReviewEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||!['read','preview'].includes(request.action)||!exact(request,request.action==='read'?['schoolId','fiscalYear','month','action']:['schoolId','fiscalYear','month','action','details']))deny();
 const {schoolId,fiscalYear,month,action,details}=request,scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84')deny();
 return db.runTransaction(async tx=>{
  const doc=await readMonthlyPayrollInTransaction({tx,db,user,...scope,month,includeBank:false});
  if(!doc.complete||!['accountant','approver'].includes(doc.role))deny();
  const participants=new Set(doc.funds.rows.filter(r=>r.fundId==='tax').map(r=>r.staffId));
  const people=doc.rows.filter(r=>participants.has(r.staffId));
  const directory={...scope,syntheticOnly:true,rows:await readApprovedFundIdentifiers({tx,db,p,scope,kind:'tax'})};
  const lookup=approvedIdentifierLookup({...scope,role:doc.role,staffIds:people.map(r=>r.staffId),fundId:'tax',directory});
  const common={...scope,month,revision:doc.revision,role:doc.role,monthName:doc.monthName,schoolName:doc.schoolName,schoolAddress:doc.schoolAddress,complete:true,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false};
  if(action==='read')return {...common,format:'smss-ird-review-input-v1',rows:people.map(r=>({staffId:r.staffId,staffName:r.staffName,panReady:lookup.has(r.staffId),grossPaisa:r.grossPaisa,tdsPaisa:doc.funds.rows.find(f=>f.staffId===r.staffId&&f.fundId==='tax').employeePaisa})),missingPanCount:people.length-lookup.size};
  return {...common,format:'smss-ird-review-output-v1',report:prepareIrdTransactionDraft({doc,directory,details})};
 },{readOnly:true});
}
