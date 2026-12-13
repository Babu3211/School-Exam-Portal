import {financeStoragePaths} from './finance-storage-plan.mjs';
import {validateFinanceSnapshot} from './finance-backup-preview.mjs';
import {projectJournal} from './journal-preview.mjs';

// Planning only: not an official year-end closing, not a fiscal calendar check,
// not a transfer of real balances. Outstanding subledger balances block closing.
export function previewYearRollover({schoolId,fiscalYear,documents,expectedRevision,equityAccountId,targetDocuments}){
 const v=validateFinanceSnapshot({schoolId,fiscalYear,documents}),{year,records,projection:p}=v;
 if(year.status!=='open'||year.revision!==expectedRevision)throw Error('आर्थिक वर्ष बन्द छ वा अभिलेख फेरिएको छ।');
 if(!(targetDocuments instanceof Map))throw Error('नयाँ वर्षको परीक्षण भण्डार आवश्यक छ।');
 const first=Number(fiscalYear.slice(0,4))+1,nextFiscalYear=first+'/'+String((first+1)%100).padStart(2,'0'),next=financeStoragePaths(schoolId,nextFiscalYear);
 if([...targetDocuments.keys()].some(path=>path===next.year||path.startsWith(next.year+'/')))throw Error('नयाँ आर्थिक वर्ष पहिले नै छ।');
 if(!year.asOf.startsWith(String(first)+'-03-'))throw Error('असारसम्मको हिसाब तयार गर्नुहोस्।');
 if(records.some(r=>r.status!=='approved'))throw Error('स्वीकृति बाँकी कारोबार पहिला टुङ्ग्याउनुहोस्।');
 if(p.summary.advancePaisa||p.summary.depositPaisa)throw Error('बाँकी पेश्की वा धरौटी सार्ने नियम प्रमाणित हुन बाँकी छ।');
 if(p.warnings.length)throw Error('बैंक, नगद वा बजेटको चेतावनी जाँच गर्नुहोस्।');
 const equity=year.accounts.find(a=>a.id===equityAccountId&&a.type==='equity'&&a.active===true);
 if(!equity)throw Error('सुरु मौज्दातको मिल्ने इक्विटी खाता छान्नुहोस्।');
 const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n))throw Error('रकमको सीमा नाघ्यो।');return n};
 const surplus=add(p.summary.incomePaisa,-p.summary.expensePaisa),opening=[];
 for(const a of p.ledger){
  if(!['cash','bank','asset','liability','equity'].includes(a.type))continue;
  const net=add(a.closingDebitPaisa,-a.closingCreditPaisa),balance=a.accountId===equityAccountId?add(net,-surplus):net;
  if(balance)opening.push({schoolId,fiscalYear:nextFiscalYear,accountId:a.accountId,debitPaisa:Math.max(0,balance),creditPaisa:Math.max(0,-balance)});
 }
 const start=String(first)+'-04-01';
 const check=projectJournal({schoolId,fiscalYear:nextFiscalYear,asOf:start,accounts:year.accounts,opening,vouchers:[],budgets:[]});
 return {schoolId,fromFiscalYear:fiscalYear,nextFiscalYear,asOf:year.asOf,expectedRevision,opening,surplusPaisa:surplus,openingTrialBalance:check.trialBalance,openingCashBankPaisa:check.summary.cashBankPaisa,newBudgetRequired:true,bankReconciliationRequired:true,officialCalendarVerificationRequired:true,previewOnly:true,executionAllowed:false,postingAuthorized:false};
}
