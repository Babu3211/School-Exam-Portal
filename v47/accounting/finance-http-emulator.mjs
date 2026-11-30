// Loopback-only HTTP boundary for authenticated emulator transactions.
// Not registered in the production V47 API router.
import {commitVerifiedFinanceEmulator} from './finance-auth-transaction-emulator.mjs';
import {readFinanceEmulator} from './finance-read-emulator.mjs';
import {readBoundedFinancePage} from './finance-bounded-page-emulator.mjs';
import {commitVerifiedBoundedEmulator} from './finance-bounded-emulator.mjs';
import {readAuxiliaryPage} from './finance-auxiliary-page-emulator.mjs';
import {commitAuxiliaryEmulator} from './finance-auxiliary-emulator.mjs';
import {readSalaryProfilePage} from './nepal-payroll-profile-page-emulator.mjs';
import {commitSalaryProfileEmulator} from './nepal-payroll-profile-emulator.mjs';
import {previewMonthlyPayrollEmulator} from './nepal-monthly-payroll-preview-emulator.mjs';
import {readAnnualPayrollEmulator,readMonthlyPayrollDocuments} from './nepal-payroll-documents-emulator.mjs';
import {commitBankSettingEmulator,readBankSettingsEmulator} from './nepal-payroll-bank-settings-emulator.mjs';
import {commitPayrollBankEvidence,readPayrollBankEvidence} from './nepal-payroll-bank-evidence-emulator.mjs';
import {commitPayrollFundEvidence,readPayrollFundEvidence} from './nepal-payroll-fund-evidence-emulator.mjs';
import {commitFundIdentifierEmulator,readFundIdentifierEmulator,readIdentifiedFundSheetEmulator} from './nepal-payroll-fund-identifiers-emulator.mjs';
import {readIrdReviewEmulator} from './nepal-payroll-ird-review-emulator.mjs';
import {readPayrollLedgerProjection} from './nepal-payroll-ledger-emulator.mjs';
import {readPayrollJournalPreview} from './nepal-payroll-journal-emulator.mjs';
import {FINANCE_DEMO_PROJECT} from './finance-transaction-emulator.mjs';
export const FINANCE_TEST_ROUTE='/api/v47/accounting/emulator/transaction';
export const FINANCE_READ_ROUTE='/api/v47/accounting/emulator/read';
export const FINANCE_BOUNDED_READ_ROUTE='/api/v47/accounting/emulator/bounded/read';
export const FINANCE_BOUNDED_WRITE_ROUTE='/api/v47/accounting/emulator/bounded/transaction';
export const FINANCE_AUX_READ_ROUTE='/api/v47/accounting/emulator/auxiliary/read';
export const FINANCE_AUX_WRITE_ROUTE='/api/v47/accounting/emulator/auxiliary/transaction';
export const FINANCE_SALARY_PROFILE_READ_ROUTE='/api/v47/accounting/emulator/payroll/profile/read';
export const FINANCE_SALARY_PROFILE_WRITE_ROUTE='/api/v47/accounting/emulator/payroll/profile/transaction';
export const FINANCE_MONTHLY_PAYROLL_PREVIEW_ROUTE='/api/v47/accounting/emulator/payroll/monthly/preview';
export const FINANCE_PAYROLL_DOCUMENTS_ROUTE='/api/v47/accounting/emulator/payroll/monthly/documents';
export const FINANCE_BANK_SETTINGS_READ_ROUTE='/api/v47/accounting/emulator/payroll/bank/read';
export const FINANCE_BANK_SETTINGS_WRITE_ROUTE='/api/v47/accounting/emulator/payroll/bank/transaction';
export const FINANCE_ANNUAL_PAYROLL_ROUTE='/api/v47/accounting/emulator/payroll/annual/read';
export const FINANCE_BANK_EVIDENCE_READ_ROUTE='/api/v47/accounting/emulator/payroll/evidence/read';
export const FINANCE_BANK_EVIDENCE_WRITE_ROUTE='/api/v47/accounting/emulator/payroll/evidence/transaction';
export const FINANCE_FUND_EVIDENCE_READ_ROUTE='/api/v47/accounting/emulator/payroll/fund-evidence/read';
export const FINANCE_FUND_EVIDENCE_WRITE_ROUTE='/api/v47/accounting/emulator/payroll/fund-evidence/transaction';
export const FINANCE_PAYROLL_JOURNAL_ROUTE='/api/v47/accounting/emulator/payroll/journal/read';
export const FINANCE_FUND_ID_READ_ROUTE='/api/v47/accounting/emulator/payroll/fund-id/read';
export const FINANCE_FUND_ID_WRITE_ROUTE='/api/v47/accounting/emulator/payroll/fund-id/transaction';
export const FINANCE_IDENTIFIED_FUND_ROUTE='/api/v47/accounting/emulator/payroll/fund-sheet/read';
export const FINANCE_IRD_REVIEW_ROUTE='/api/v47/accounting/emulator/payroll/ird-review/read';
export const FINANCE_PAYROLL_LEDGER_ROUTE='/api/v47/accounting/emulator/payroll/ledger/read';
export function createFinanceEmulatorHttpHandler({auth,db}){
 if(process.env.GCLOUD_PROJECT!==FINANCE_DEMO_PROJECT||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||db?.projectId!==FINANCE_DEMO_PROJECT||auth?.app?.options?.projectId!==FINANCE_DEMO_PROJECT)throw Error('Local finance emulator required');
 return async(req,res)=>{
  const send=(status,body)=>{if(res.writableEnded)return;res.statusCode=status;res.setHeader('Content-Type','application/json; charset=utf-8');res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');res.end(JSON.stringify(body));};
  if(![FINANCE_TEST_ROUTE,FINANCE_READ_ROUTE,FINANCE_BOUNDED_READ_ROUTE,FINANCE_BOUNDED_WRITE_ROUTE,FINANCE_AUX_READ_ROUTE,FINANCE_AUX_WRITE_ROUTE,FINANCE_SALARY_PROFILE_READ_ROUTE,FINANCE_SALARY_PROFILE_WRITE_ROUTE,FINANCE_MONTHLY_PAYROLL_PREVIEW_ROUTE,FINANCE_PAYROLL_DOCUMENTS_ROUTE,FINANCE_BANK_SETTINGS_READ_ROUTE,FINANCE_BANK_SETTINGS_WRITE_ROUTE,FINANCE_ANNUAL_PAYROLL_ROUTE,FINANCE_BANK_EVIDENCE_READ_ROUTE,FINANCE_BANK_EVIDENCE_WRITE_ROUTE,FINANCE_FUND_EVIDENCE_READ_ROUTE,FINANCE_FUND_EVIDENCE_WRITE_ROUTE,FINANCE_PAYROLL_JOURNAL_ROUTE,FINANCE_FUND_ID_READ_ROUTE,FINANCE_FUND_ID_WRITE_ROUTE,FINANCE_IDENTIFIED_FUND_ROUTE,FINANCE_IRD_REVIEW_ROUTE,FINANCE_PAYROLL_LEDGER_ROUTE].includes(req.url))return send(404,{error:'Not found'});
  if(!['127.0.0.1','::ffff:127.0.0.1','::1'].includes(req.socket.remoteAddress)||!/^127\.0\.0\.1:\d+$/.test(req.headers.host??''))return send(403,{error:'Loopback required'});
  if(req.headers.origin&&req.headers.origin!=='http://'+req.headers.host)return send(403,{error:'Origin denied'});
  if(req.method!=='POST'){res.setHeader('Allow','POST');return send(405,{error:'Method not allowed'});}
  const token=/^Bearer ([^\s]+)$/.exec(String(req.headers.authorization??''))?.[1];
  if(!token||token.length>16384)return send(401,{error:'Login required'});
  if(!/^application\/json(?:\s*;|$)/i.test(String(req.headers['content-type']??'')))return send(415,{error:'JSON required'});
  if(Number(req.headers['content-length'])>32768)return send(413,{error:'Request too large'});
  let request;
  try{
   const chunks=[];let bytes=0;
   for await(const chunk of req){bytes+=chunk.length;if(bytes>32768){send(413,{error:'Request too large'});return;}chunks.push(chunk);}
   request=JSON.parse(Buffer.concat(chunks).toString('utf8'));
  }catch{return send(400,{error:'Invalid JSON'});}
  try{
   if(req.url===FINANCE_READ_ROUTE)return send(200,await readFinanceEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_BOUNDED_READ_ROUTE)return send(200,await readBoundedFinancePage({auth,db,idToken:token,request}));
   if(req.url===FINANCE_FUND_ID_READ_ROUTE)return send(200,await readFundIdentifierEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_FUND_ID_WRITE_ROUTE)return send(200,await commitFundIdentifierEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_PAYROLL_LEDGER_ROUTE)return send(200,await readPayrollLedgerProjection({auth,db,idToken:token,request}));
   if(req.url===FINANCE_IRD_REVIEW_ROUTE)return send(200,await readIrdReviewEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_IDENTIFIED_FUND_ROUTE)return send(200,await readIdentifiedFundSheetEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_PAYROLL_JOURNAL_ROUTE)return send(200,await readPayrollJournalPreview({auth,db,idToken:token,request}));
   if(req.url===FINANCE_FUND_EVIDENCE_READ_ROUTE)return send(200,await readPayrollFundEvidence({auth,db,idToken:token,request}));
   if(req.url===FINANCE_FUND_EVIDENCE_WRITE_ROUTE)return send(200,await commitPayrollFundEvidence({auth,db,idToken:token,request}));
   if(req.url===FINANCE_BANK_EVIDENCE_READ_ROUTE)return send(200,await readPayrollBankEvidence({auth,db,idToken:token,request}));
   if(req.url===FINANCE_BANK_EVIDENCE_WRITE_ROUTE)return send(200,await commitPayrollBankEvidence({auth,db,idToken:token,request}));
   if(req.url===FINANCE_ANNUAL_PAYROLL_ROUTE)return send(200,await readAnnualPayrollEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_BANK_SETTINGS_READ_ROUTE)return send(200,await readBankSettingsEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_BANK_SETTINGS_WRITE_ROUTE)return send(200,await commitBankSettingEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_PAYROLL_DOCUMENTS_ROUTE)return send(200,await readMonthlyPayrollDocuments({auth,db,idToken:token,request}));
   if(req.url===FINANCE_MONTHLY_PAYROLL_PREVIEW_ROUTE)return send(200,await previewMonthlyPayrollEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_SALARY_PROFILE_READ_ROUTE)return send(200,await readSalaryProfilePage({auth,db,idToken:token,request}));
   if(req.url===FINANCE_SALARY_PROFILE_WRITE_ROUTE)return send(200,await commitSalaryProfileEmulator({auth,db,idToken:token,request}));
   if(req.url===FINANCE_AUX_READ_ROUTE)return send(200,await readAuxiliaryPage({auth,db,idToken:token,request}));
   if(req.url===FINANCE_AUX_WRITE_ROUTE){const r=await commitAuxiliaryEmulator({auth,db,idToken:token,request});return send(200,{format:'smss-auxiliary-receipt-v1',recordId:r.record.id,status:r.record.status,revision:r.record.revision,emulatorOnly:true,postingAuthorized:false,paymentAuthorized:false});}
   const result=await (req.url===FINANCE_BOUNDED_WRITE_ROUTE?commitVerifiedBoundedEmulator:commitVerifiedFinanceEmulator)({auth,db,idToken:token,request});
   // Return only the acted-on record status, not a school-wide report.
   return send(200,{format:'smss-finance-emulator-receipt-v1',emulatorOnly:true,postingAuthorized:false,recordId:result.record.id,status:result.record.status,revision:result.record.revision,yearRevision:request.command.expectedYearRevision+1});
  }catch{return send(403,{error:'लेखा अनुमति वा कारोबारको अवस्था मिलेन। पुनः जाँच गर्नुहोस्।'});}
 };
}
