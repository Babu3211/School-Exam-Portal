import {reviewWithProjection} from './review-with-projection.mjs';
import {buildUnifiedAccountingPreview} from './unified-preview.mjs';
import {validFiscalYear} from './settings-preview.mjs';

// Server-side candidate, not reachable from Hosting. Inputs MUST be read within a
// trusted transaction; callers cannot supply identity, grants, settings or stored records.
// No Firebase calls, writes, official approval, or posting are performed here.
export function financeStoragePaths(schoolId,fiscalYear){
 if(typeof schoolId!=='string'||!/^\d{9}$/.test(schoolId)||!validFiscalYear(fiscalYear))throw Error('विद्यालय वा आर्थिक वर्ष मिलेन।');
 const school='schools/'+schoolId,year=school+'/accounting_years/'+fiscalYear.replace('/','-');
 return {school,year,grants:school+'/accounting_members',records:year+'/records',references:year+'/references',audit:year+'/audit'};
}
const validId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const referenceKey=x=>{
 if(typeof x!=='string'||!x.trim()||x.trim()!==x||x.length>100)throw Error('प्रमाण नम्बर मिलेन।');
 return 'ref-'+encodeURIComponent(x);
};
export function planFinanceReview({schoolId,fiscalYear,actorUid,school,grant,year,records,command,serverTime}){
 const paths=financeStoragePaths(schoolId,fiscalYear);
 const fail=m=>{throw Error(m)};
 if(!validId(actorUid)||!school||school.id!==schoolId||school.active!==true||!grant||grant.schoolId!==schoolId||grant.uid!==actorUid||grant.active!==true||!['accountant','approver','auditor'].includes(grant.role))fail('सक्रिय लेखा अनुमति आवश्यक छ।');
 if(!year||year.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.status!=='open'||year.mode!=='sandbox'||
 !Number.isSafeInteger(year.revision)||year.revision<0||!Array.isArray(records)||records.length>200||year.recordCount!==records.length||
 ![year.accounts,year.parties,year.budgets,year.opening].every(Array.isArray))fail('परीक्षण आर्थिक वर्ष वा अभिलेख मिलेन।');
 if(!command||command.expectedYearRevision!==year.revision||!validId(command.recordId)||!['create','edit','submit','return','approve'].includes(command.action))fail('अभिलेख बदलिएको छ वा कार्य मिलेन।');
 if(!Number.isSafeInteger(year.revision+1))fail('अभिलेख सीमा नाघ्यो।');
 if(command.action==='create'&&records.length>=200)fail('यो परीक्षणमा २०० कारोबारको सीमा छ।');
 const old=records.find(r=>r.id===command.recordId);
 // References must remain unique across the complete year. In production the
 // index document must also be checked within the same transaction.
 const keys=new Set();
 for(const r of records){const key=referenceKey(r?.source?.data?.reference);if(keys.has(key))fail('प्रमाण नम्बर दोहोरियो।');keys.add(key);}
 const result=reviewWithProjection({schoolId,fiscalYear,asOf:year.asOf,accounts:year.accounts,parties:year.parties,budgets:year.budgets,opening:year.opening,records,grants:[grant],actorUid,action:command.action,recordId:command.recordId,expectedRevision:command.expectedRevision,at:serverTime,reason:command.reason??'',source:command.source});
 // Ordinary income/expense drafts must already have valid amounts, accounts and
 // in-year dates. Pending subledger dependencies still undergo submit validation.
 if(['create','edit'].includes(command.action)&&result.record.source.type==='transaction'){
  buildUnifiedAccountingPreview({schoolId,fiscalYear,asOf:year.asOf,accounts:year.accounts,parties:year.parties,budgets:year.budgets,opening:year.opening,transactions:[result.record.source.data]});
 }
 const r=result.record,nextRef=referenceKey(r.source.data.reference),oldRef=old?referenceKey(old.source.data.reference):null;
 const changes=[{op:old?'replace':'create',path:paths.records+'/'+r.id,expectedRevision:old?.revision??null,data:r}];
 if(oldRef!==nextRef){
  if(oldRef)changes.push({op:'delete-reference',path:paths.references+'/'+oldRef,expectedRecordId:r.id});
  changes.push({op:'create',path:paths.references+'/'+nextRef,expectedAbsent:true,data:{schoolId,fiscalYear,recordId:r.id,reference:r.source.data.reference}});
 }
 const auditId=r.id+'-r'+r.revision;
 changes.push({op:'create',path:paths.audit+'/'+auditId,expectedAbsent:true,data:{schoolId,fiscalYear,recordId:r.id,revision:r.revision,yearRevision:year.revision+1,actorUid,role:grant.role,at:serverTime,action:command.action,reason:r.history.at(-1).reason,previousStatus:old?.status??null,nextStatus:r.status,previousSource:old?.source??null,nextSource:r.source,previewOnly:true}});
 changes.push({op:'update-year',path:paths.year,expectedRevision:year.revision,data:{revision:year.revision+1,recordCount:result.records.length}});
 return {paths,changes,approvedProjection:result.approvedProjection,record:r,previewOnly:true,postingAuthorized:false,executionAllowed:false};
}
