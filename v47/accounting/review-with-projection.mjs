import {accountingReviewAction,approvedSourcePreview} from './review-preview.mjs';
import {buildUnifiedAccountingPreview} from './unified-preview.mjs';

// Demonstration only: no verified actor, server timestamps, financial authorization or posting.
export function reviewWithProjection({schoolId,fiscalYear,asOf,accounts,parties=[],budgets=[],opening=[],records=[],...command}){
 const scope={schoolId,fiscalYear},settings={...scope,asOf,accounts,parties,budgets,opening};
 const result=accountingReviewAction({...scope,records,...command});
 const approved=approvedSourcePreview({...scope,records:result.records});
 // Submitted records are checked against already reviewed transactions. Dependencies
 // (advance issue / deposit receipt) must be approved before settlement/refund.
 if(command.action==='submit'){
  const candidate=result.record.source;
  const key={transaction:'transactions',advance:'advanceEvents',deposit:'depositEvents'}[candidate.type];
  const trial={...approved,[key]:[...approved[key],candidate.data]};
  buildUnifiedAccountingPreview({...settings,...trial});
 }
 const projection=buildUnifiedAccountingPreview({...settings,...approved});
 // Conservative demo guard: do not simulate an approval producing a negative
 // cash balance or a missing/overrun expense budget. This is not official budget policy.
 if(command.action==='approve'&&projection.warnings.some(w=>['negative-cash-bank','over-budget','not-configured'].includes(w.code)))throw Error('नगद, बैंक वा बजेट मिलाएर पुनः स्वीकृत गर्नुहोस्।');
 return {...result,approvedProjection:projection,previewOnly:true,postingAuthorized:false,officialReport:false};
}
