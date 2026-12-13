// Pure sandbox bridge from an immutable private intake + decision to an
// ordinary ledger plan. No Firebase, credentials, posting, or execution.
// Inputs must eventually come from authoritative transactional reads,
// not browser-supplied objects. Current grant and revision checks are mandatory.
import {planBoundedOrdinary} from './finance-bounded-ordinary.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
const fail=()=>{throw Error('Private intake accounting rehearsal refused');};
const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...keys].sort().join(',');
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const packetId=x=>typeof x==='string'&&/^[a-f0-9]{32}$/.test(x);
const iso=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))&&new Date(x).toISOString()===x;
const text=(x,n)=>typeof x==='string'&&x===x.trim()&&x.length>0&&x.length<=n&&!/[\u0000-\u001f]/.test(x);
const grant=(g,schoolId,uid,role)=>exact(g,['schoolId','uid','role','active'])&&g.schoolId===schoolId&&g.uid===uid&&g.role===role&&g.active===true;
export function planApprovedIntakeRehearsal({schoolId,fiscalYear,school,year,makerGrant,approverGrant,packet,decision,expectedYearRevision,now}){
 const scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
 if(fiscalYear!=='2083/84'||school?.id!==schoolId||school.active!==true||year?.mode!=='bounded-ordinary-sandbox-v1'||year.schoolId!==schoolId||year.fiscalYear!==fiscalYear||year.revision!==expectedYearRevision||!Number.isSafeInteger(expectedYearRevision)||expectedYearRevision<0)fail();
 if(!exact(packet,['schoolId','fiscalYear','packetId','makerUid','approverUid','source','createdAt','schema'])||packet.schema!=='ordinary-intake-candidate-v1'||packet.schoolId!==schoolId||packet.fiscalYear!==fiscalYear||!packetId(packet.packetId)||!id(packet.makerUid)||!id(packet.approverUid)||packet.makerUid===packet.approverUid||!grant(makerGrant,schoolId,packet.makerUid,'accountant')||!grant(approverGrant,schoolId,packet.approverUid,'approver'))fail();
 if(!exact(decision,['schoolId','fiscalYear','packetId','makerUid','approverUid','decision','createdAt'])||decision.decision!=='approve'||['schoolId','fiscalYear','packetId','makerUid','approverUid'].some(k=>decision[k]!==packet[k])||![packet.createdAt,decision.createdAt,now].every(iso)||packet.createdAt>decision.createdAt||decision.createdAt>now||Date.parse(now)-Date.parse(decision.createdAt)>=86400000)fail();
 const s=packet.source;
 if(!exact(s,['kind','amountPaisa','date','reference','cashAccountId','otherAccountId','description'])||!['income','expense'].includes(s.kind)||!Number.isSafeInteger(s.amountPaisa)||s.amountPaisa<1||s.amountPaisa>1000000000000||typeof s.date!=='string'||!/^(2083-(0[4-9]|1[0-2])|2084-0[1-3])-(0[1-9]|[12][0-9]|3[0-2])$/.test(s.date)||!text(s.reference,100)||!text(s.description,300)||!id(s.cashAccountId)||!id(s.otherAccountId)||s.cashAccountId===s.otherAccountId)fail();
 const recordId='intake-'+packet.packetId;
 const amount=Math.floor(s.amountPaisa/100)+'.'+String(s.amountPaisa%100).padStart(2,'0');
 const source={type:'transaction',data:{...scope,id:recordId,kind:s.kind,amount,date:s.date,reference:s.reference,cashAccountId:s.cashAccountId,otherAccountId:s.otherAccountId,description:s.description}};
 const args={...scope,school};
 const draft=planBoundedOrdinary({...args,grant:makerGrant,actorUid:packet.makerUid,year,command:{action:'create',recordId,expectedRevision:0,expectedYearRevision:year.revision,source},serverTime:packet.createdAt});
 const submitted=planBoundedOrdinary({...args,grant:makerGrant,actorUid:packet.makerUid,year:draft.year,old:draft.record,command:{action:'submit',recordId,expectedRevision:1,expectedYearRevision:draft.year.revision},serverTime:packet.createdAt});
 const approved=planBoundedOrdinary({...args,grant:approverGrant,actorUid:packet.approverUid,year:submitted.year,old:submitted.record,command:{action:'approve',recordId,expectedRevision:2,expectedYearRevision:submitted.year.revision},serverTime:decision.createdAt});
 const audit=[draft,submitted,approved].map(v=>v.changes.find(c=>c.path.startsWith(p.audit+'/')));
 const reference=draft.changes.find(c=>c.path===draft.referencePath);
 if(audit.some(a=>!a||a.op!=='create')||!reference||reference.op!=='create'||approved.referencePath!==reference.path||approved.record.revision!==3||approved.year.revision!==expectedYearRevision+3)fail();
 const receiptPath=p.year+'/intake_rehearsal_receipts/'+packet.packetId;
 const receipt={...scope,packetId:packet.packetId,recordId,makerUid:packet.makerUid,approverUid:packet.approverUid,previousYearRevision:expectedYearRevision,yearRevision:approved.year.revision,decisionAt:decision.createdAt,rehearsedAt:now,syntheticOnly:true,postingAuthorized:false};
 const changes=[{op:'create',path:p.records+'/'+recordId,data:approved.record},reference,...audit,{op:'replace',path:p.year,data:approved.year},{op:'create',path:receiptPath,data:receipt}];
 // All create paths must be checked absent by a trusted transaction before
 // any write. This is not an executable plan, nor production approval proof.
 return {changes,requiredAbsentPaths:changes.filter(c=>c.op==='create').map(c=>c.path),expectedYearRevision,record:approved.record,year:approved.year,summary:approved.summary,receipt,syntheticOnly:true,calendarVerified:false,quotaVerified:false,executionAllowed:false,postingAuthorized:false};
}
