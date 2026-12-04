// Synthetic-only identifier directory and two-person review for fund exports.
// Does not call portals, persist, or certify real membership.
import {FUND_SCHEDULES} from './nepal-payroll-fund-report.mjs';
import {individualFundSheet} from './nepal-payroll-monthly-documents.mjs';
const deny=()=>{throw Error('कोष सदस्य नम्बर वा अनुमति मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const scopeOK=(x,s)=>x?.schoolId===s.schoolId&&x.fiscalYear===s.fiscalYear;
const ref=x=>typeof x==='string'&&x.trim()===x&&x.length>0&&x.length<=200;
const kinds=new Set(FUND_SCHEDULES.map(f=>f.id));
const numberOK=(kind,x)=>typeof x==='string'&&(kind==='tax'?/^\d{9}$/.test(x):/^[A-Za-z0-9][A-Za-z0-9/-]{0,39}$/.test(x));
export function memberIdentifierKind(fundId){
 if(!kinds.has(fundId))deny();
 // Loan account identifiers may differ from regular member identifiers.
 return fundId;
}
export function reviewFundIdentifier({schoolId,fiscalYear,staff,grant,actorUid,action,old=null,proposal=null}){
 const scope={schoolId,fiscalYear};
 if(!/^\d{9}$/.test(schoolId)||fiscalYear!=='2083/84'||!id(actorUid)||grant?.schoolId!==schoolId||grant.uid!==actorUid||grant.active!==true||!['draft','edit','submit','approve','return'].includes(action)||!Array.isArray(staff)||staff.length>200)deny();
 const first=action==='draft',editing=action==='edit',r=first||editing?proposal:old;
 if(!r||!id(r.staffId)||!kinds.has(r.kind)||memberIdentifierKind(r.kind)!==r.kind||!numberOK(r.kind,r.number)||!ref(r.evidenceReference)||!staff.some(s=>s.id===r.staffId&&s.schoolId===schoolId&&s.active===true))deny();
 if(first){
  if(old||grant.role!=='accountant')deny();
  return {...scope,staffId:r.staffId,kind:r.kind,number:r.number,evidenceReference:r.evidenceReference,createdBy:actorUid,status:'draft',revision:1,syntheticOnly:true,postingAuthorized:false};
 }
 if(!scopeOK(old,scope)||old.syntheticOnly!==true||old.postingAuthorized!==false||!id(old.createdBy)||!Number.isSafeInteger(old.revision)||old.revision<1||old.revision>=50||!editing&&proposal!==null)deny();
 if(editing){if(grant.role!=='accountant'||actorUid!==old.createdBy||!['draft','returned'].includes(old.status)||r.staffId!==old.staffId||r.kind!==old.kind)deny();return {...old,number:r.number,evidenceReference:r.evidenceReference,status:'draft',revision:old.revision+1,approvedBy:null};}
 if(action==='submit'?(grant.role!=='accountant'||actorUid!==old.createdBy||!['draft','returned'].includes(old.status)):(grant.role!=='approver'||actorUid===old.createdBy||old.status!=='submitted'))deny();
 return {...old,status:action==='approve'?'approved':action==='return'?'returned':'submitted',revision:old.revision+1,approvedBy:action==='approve'?actorUid:null};
}
export function approvedIdentifierLookup({schoolId,fiscalYear,role,staffIds,fundId,directory=null}){
 const scope={schoolId,fiscalYear},kind=memberIdentifierKind(fundId);
 if(!/^\d{9}$/.test(schoolId)||fiscalYear!=='2083/84'||!['accountant','approver','auditor'].includes(role)||!Array.isArray(staffIds)||staffIds.length>200||new Set(staffIds).size!==staffIds.length||staffIds.some(x=>!id(x)))deny();
 if(role==='auditor'||directory===null)return new Map();
 if(!scopeOK(directory,scope)||directory.syntheticOnly!==true||!Array.isArray(directory.rows)||directory.rows.length>3400)deny();
 const output=new Map(),numbers=new Set();
 for(const r of directory.rows){
  if(r?.kind!==kind)continue;
  if(!scopeOK(r,scope)||r.syntheticOnly!==true||r.postingAuthorized!==false||r.status!=='approved'||!id(r.staffId)||!id(r.createdBy)||!id(r.approvedBy)||r.createdBy===r.approvedBy||!Number.isSafeInteger(r.revision)||r.revision<3||!numberOK(kind,r.number)||!ref(r.evidenceReference))deny();
  const key=r.number.toUpperCase();
  if(output.has(r.staffId)||numbers.has(key))deny();
  output.set(r.staffId,r.number);numbers.add(key);
 }
 return new Map([...output].filter(([staffId])=>staffIds.includes(staffId)));
}

export function identifiedFundSheet(doc,fundId,directory){
 const report=individualFundSheet(doc,fundId);
 const participating=new Set(doc.funds.rows.filter(r=>r.fundId===fundId).map(r=>r.staffId));
 const staffIds=doc.rows.filter(r=>participating.has(r.staffId)).map(r=>r.staffId);
 if(staffIds.length!==report.rows.length)deny();
 const lookup=approvedIdentifierLookup({schoolId:doc.schoolId,fiscalYear:doc.fiscalYear,role:doc.role,staffIds,fundId,directory});
 const identifierColumn=['tax','ssf'].includes(fundId)?0:3;
 const rows=report.rows.map((row,i)=>row.map((v,k)=>k===identifierColumn?(lookup.get(staffIds[i])??''):v));
 const missingCount=staffIds.length-lookup.size;
 return {...report,rows,identifierCount:lookup.size,missingIdentifierCount:missingCount,identifiersComplete:staffIds.length>0&&missingCount===0,metadata:[...report.metadata,'सदस्य नम्बर समावेश: '+lookup.size+' / '+staffIds.length+' (परीक्षण अभिलेख मात्र)','प्रत्यक्ष Import अझै प्रमाणित छैन।'],uploadReady:false,officialImportVerified:false};
}
