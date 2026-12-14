import {financeStoragePaths} from './finance-storage-plan.mjs';
import {accountingReviewAction} from './review-preview.mjs';
import {createVoucherDraft} from './voucher-draft.mjs';
import {projectJournal} from './journal-preview.mjs';
import {planBoundedSubledger} from './finance-bounded-subledger.mjs';
// Separate bounded ordinary-voucher sandbox. Never mix with the full-journal
// schema. No subledgers, official posting, migration, or production permission.
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const add=(a,b)=>{const n=a+b;if(!Number.isSafeInteger(n)||n<0)throw Error('रकमको सीमा वा मौज्दात मिलेन।');return n};
const key=x=>{if(typeof x!=='string'||!x.trim()||x!==x.trim()||x.length>100)throw Error('प्रमाण नम्बर मिलेन।');return 'ref-'+encodeURIComponent(x)};
const types=['cash','bank','income','expense','asset','liability','equity'];
export function initializeBoundedYear({schoolId,fiscalYear,asOf,accounts,opening=[],budgets=[],parties=null}){
 financeStoragePaths(schoolId,fiscalYear);
 if(!Array.isArray(accounts)||accounts.length>100||accounts.some(a=>![...types,...(parties!==null?['advance','deposit']:[])].includes(a?.type)||!validId(a.id)))throw Error('सामान्य लेखाको खाता मिलेन।');
 if(parties!==null&&(!Array.isArray(parties)||parties.length>200||new Set(parties.map(p=>p?.id)).size!==parties.length||parties.some(p=>!validId(p?.id)||p.schoolId!==schoolId||p.active!==true||typeof p.name!=='string'||!p.name.trim()||!['staff','person','organization'].includes(p.type))))throw Error('व्यक्ति वा संस्था मिलेन।');
 const p=projectJournal({schoolId,fiscalYear,asOf,accounts,opening,budgets});
 return {schoolId,fiscalYear,asOf,accounts,opening,budgets,mode:parties===null?'bounded-ordinary-sandbox-v1':'bounded-subledger-sandbox-v1',...(parties===null?{}:{parties}),status:'open',revision:0,recordCount:0,approvedCount:0,lastApprovedDate:null,totals:p.ledger.map(a=>({accountId:a.accountId,debitPaisa:0,creditPaisa:0}))};
}
function checkedYear(y,scope){
 if(!y||y.schoolId!==scope.schoolId||y.fiscalYear!==scope.fiscalYear||!['bounded-ordinary-sandbox-v1','bounded-subledger-sandbox-v1'].includes(y.mode)||y.status!=='open'||![y.revision,y.recordCount,y.approvedCount].every(x=>Number.isSafeInteger(x)&&x>=0)||y.approvedCount>y.recordCount||y.recordCount>y.revision||!Array.isArray(y.totals)||!Array.isArray(y.accounts)||!Array.isArray(y.opening)||!Array.isArray(y.budgets))throw Error('परीक्षण आर्थिक वर्ष मिलेन।');
 const initial=initializeBoundedYear({...scope,asOf:y.asOf,accounts:y.accounts,opening:y.opening,budgets:y.budgets,parties:y.mode==='bounded-subledger-sandbox-v1'?y.parties:null});
 if(initial.mode!==y.mode)throw Error('लेखा प्रकार मिलेन।');
 if(y.totals.length!==initial.totals.length)throw Error('खाता सारांश मिलेन।');
 const ids=new Set();
 for(const t of y.totals){
  if(!t||!initial.totals.some(a=>a.accountId===t.accountId)||ids.has(t.accountId)||![t.debitPaisa,t.creditPaisa].every(x=>Number.isSafeInteger(x)&&x>=0))throw Error('खाता सारांश मिलेन।');
  ids.add(t.accountId);
 }
 if((y.approvedCount===0)!==(y.lastApprovedDate===null))throw Error('स्वीकृति मिति मिलेन।');
 if(y.lastApprovedDate!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(y.lastApprovedDate)||y.lastApprovedDate>y.asOf))throw Error('स्वीकृति मिति मिलेन।');
 return initial;
}
export function boundedSummary(year){
 const scope={schoolId:year.schoolId,fiscalYear:year.fiscalYear};
 const initial=checkedYear(year,scope);
 const rows=year.totals.map(t=>{
  const a=year.accounts.find(a=>a.id===t.accountId),o=initial.opening.find(o=>o.accountId===t.accountId);
  const d=add(o?.debitPaisa??0,t.debitPaisa),c=add(o?.creditPaisa??0,t.creditPaisa);
  return {...t,type:a.type,balancePaisa:d-c,closingDebitPaisa:Math.max(0,d-c),closingCreditPaisa:Math.max(0,c-d)};
 });
 let debitPaisa=0,creditPaisa=0,flowDebit=0,flowCredit=0,incomePaisa=0,expensePaisa=0,cashBankPaisa=0,advancePaisa=0,depositPaisa=0;
 for(const r of rows){
  debitPaisa=add(debitPaisa,r.closingDebitPaisa);creditPaisa=add(creditPaisa,r.closingCreditPaisa);
  flowDebit=add(flowDebit,r.debitPaisa);flowCredit=add(flowCredit,r.creditPaisa);
  if(r.type==='income'){if(r.debitPaisa)throw Error('आम्दानी खाता मिलेन।');incomePaisa=add(incomePaisa,r.creditPaisa);}
  if(r.type==='expense'){if(r.creditPaisa)throw Error('खर्च खाता मिलेन।');expensePaisa=add(expensePaisa,r.debitPaisa);const b=year.budgets.find(b=>b.accountId===r.accountId);if(r.debitPaisa&&(!b||r.debitPaisa>b.approvedPaisa))throw Error('बजेट सीमा नाघ्यो।');}
  if(['cash','bank'].includes(r.type)){if(r.balancePaisa<0)throw Error('बैंक वा नगद मौज्दात ऋणात्मक भयो।');cashBankPaisa=add(cashBankPaisa,r.balancePaisa);}
  if(r.type==='advance'){if(r.balancePaisa<0)throw Error('पेश्की मौज्दात मिलेन।');advancePaisa=add(advancePaisa,r.balancePaisa);}
  if(r.type==='deposit'){if(r.balancePaisa>0)throw Error('धरौटी मौज्दात मिलेन।');depositPaisa=add(depositPaisa,-r.balancePaisa);}
  if(['asset','liability','equity'].includes(r.type)&&(r.debitPaisa||r.creditPaisa))throw Error('असमर्थित कारोबार।');
 }
 if(debitPaisa!==creditPaisa||flowDebit!==flowCredit||(year.mode==='bounded-ordinary-sandbox-v1'&&flowDebit!==add(incomePaisa,expensePaisa)))throw Error('सन्तुलन परीक्षण मिलेन।');
 return {incomePaisa,expensePaisa,cashBankPaisa,advancePaisa,depositPaisa,voucherCount:year.approvedCount,trialBalance:{debitPaisa,creditPaisa,balanced:true},previewOnly:true};
}
export function planBoundedOrdinary({schoolId,fiscalYear,school,grant,actorUid,year,old=null,linked=null,command,serverTime}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(!validId(actorUid)||school?.id!==schoolId||school.active!==true||grant?.schoolId!==schoolId||grant.uid!==actorUid||grant.active!==true)throw Error('सक्रिय लेखा अनुमति आवश्यक छ।');
 checkedYear(year,scope);boundedSummary(year);
 if(!command||!validId(command.recordId)||command.expectedYearRevision!==year.revision||old&&old.id!==command.recordId)throw Error('अभिलेख फेरिएको छ।');
 // Only the target record is read. Reference uniqueness is enforced by
 // the adapter using the indexed reference document, not a collection scan.
 const result=accountingReviewAction({...scope,records:old?[old]:[],grants:[grant],actorUid,action:command.action,recordId:command.recordId,expectedRevision:command.expectedRevision,at:serverTime,reason:command.reason??'',source:command.source});
 const r=result.record;
 if(year.mode==='bounded-ordinary-sandbox-v1'&&(r.source.type!=='transaction'||old&&old.source.type!=='transaction'))throw Error('यो परीक्षणमा आम्दानी र खर्च मात्र।');
 if(old&&old.source.type!==r.source.type)throw Error('कारोबार प्रकार बदल्न मिल्दैन।');
 if(r.history.length>50)throw Error('परीक्षण संशोधन सीमा नाघ्यो।');
 let v,sub=null;
 if(r.source.type==='transaction'){v=createVoucherDraft({...r.source.data,accounts:year.accounts});projectJournal({...scope,asOf:year.asOf,accounts:year.accounts,opening:year.opening,budgets:year.budgets,vouchers:[{...v,draftId:r.id}]});}
 else if(command.action!=='return'){sub=planBoundedSubledger({...scope,asOf:year.asOf,accounts:year.accounts,parties:year.parties,source:r.source,linked});v=sub.voucher;}
 const next={...year,revision:add(year.revision,1),recordCount:add(year.recordCount,old?0:1),totals:year.totals.map(t=>({...t}))};
 if(command.action==='approve'){
  // Chronological approval is a deliberate restriction: otherwise aggregate
  // cash totals cannot prove that historical running cash was nonnegative.
  if(year.lastApprovedDate&&v.date<year.lastApprovedDate)throw Error('पुरानो मिति स्वीकृत गर्न पूर्ण हिसाब जाँच आवश्यक छ।');
  for(const l of v.lines){const t=next.totals.find(t=>t.accountId===l.accountId);t.debitPaisa=add(t.debitPaisa,l.debitPaisa);t.creditPaisa=add(t.creditPaisa,l.creditPaisa);}
  next.lastApprovedDate=v.date;next.approvedCount=add(year.approvedCount,1);
 }
 const summary=boundedSummary(next),reference=key(r.source.data.reference),previous=old?key(old.source.data.reference):null;
 const changes=[{op:old?'replace':'create',path:p.records+'/'+r.id,data:r}];
 if(previous&&previous!==reference)changes.push({op:'delete-reference',path:p.references+'/'+previous,expectedRecordId:r.id});
 if(previous!==reference)changes.push({op:'create',path:p.references+'/'+reference,data:{...scope,recordId:r.id,reference:r.source.data.reference}});
 changes.push({op:'create',path:p.audit+'/'+r.id+'-r'+r.revision,data:{...scope,recordId:r.id,revision:r.revision,yearRevision:next.revision,actorUid,role:grant.role,action:command.action,at:serverTime,reason:r.history.at(-1).reason,previousSource:old?.source??null,nextSource:r.source,previousStatus:old?.status??null,nextStatus:r.status,previewOnly:true}});
 if(sub&&command.action==='approve')changes.push({op:sub.target.first?'create':'replace',path:p.year+'/subledgers/'+sub.target.key,data:sub.next});
 changes.push({op:'replace',path:p.year,data:next});
 return {record:r,year:next,summary,changes,referencePath:p.references+'/'+reference,previousReferencePath:previous?p.references+'/'+previous:null,previewOnly:true,postingAuthorized:false};
}
