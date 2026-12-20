import {createVoucherDraft} from './voucher-draft.mjs';
import {previewAdvances} from './advance-preview.mjs';
import {previewDeposits} from './deposit-preview.mjs';
import {projectJournal} from './journal-preview.mjs';

// All journal lines are regenerated from source transactions, not accepted from caller.
// Current-year draft-only projections, not authenticated or approved accounting.
export function buildUnifiedAccountingPreview({schoolId,fiscalYear,asOf,accounts,parties=[],transactions=[],advanceEvents=[],depositEvents=[],opening=[],budgets=[]}){
 if(![accounts,parties,transactions,advanceEvents,depositEvents,opening,budgets].every(Array.isArray))throw Error('लेखा विवरण मिलेन।');
 const scope={schoolId,fiscalYear,asOf};
 const regular=transactions.map(t=>{
  if(!t||t.schoolId!==schoolId||t.fiscalYear!==fiscalYear||typeof t.id!=='string'||!t.id.trim())throw Error('कारोबारको विद्यालय वा आर्थिक वर्ष मिलेन।');
  return {...createVoucherDraft({schoolId,fiscalYear,accounts,date:t.date,kind:t.kind,description:t.description,amount:t.amount,cashAccountId:t.cashAccountId,otherAccountId:t.otherAccountId}),draftId:t.id};
 });
 const advances=previewAdvances({...scope,accounts:accounts.filter(a=>['advance','cash','bank','expense'].includes(a?.type)),parties,events:advanceEvents});
 const deposits=previewDeposits({...scope,accounts:accounts.filter(a=>['deposit','cash','bank'].includes(a?.type)),parties,events:depositEvents});
 const journal=projectJournal({...scope,accounts,opening,budgets,vouchers:[...regular,...advances.vouchers,...deposits.vouchers]});
 if(journal.summary.advancePaisa!==advances.totals.outstandingPaisa||journal.summary.depositPaisa!==deposits.totals.balancePaisa)throw Error('सहायक खाता र मूल खाता मिलेन।');
 return {...journal,advances,deposits,previewOnly:true,postingAuthorized:false,officialReport:false};
}
