// Pure synthetic chart draft lifecycle. No writes or official approval.
import {reviewCommonChartRows} from './finance-common-chart-review.mjs';
const fail=()=>{throw Error('सेटअप समीक्षा वा अधिकार मिलेन।');};
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const copy=x=>JSON.parse(JSON.stringify(x));
const sourceKeys=['mappingRows','budgetRows','classificationReference','budgetReference','accountingBasisReference'];
const normalize=(year,source)=>{
 if(!source||!sourceKeys.every(k=>Object.hasOwn(source,k)))fail();
 const input=copy(Object.fromEntries(sourceKeys.map(k=>[k,source[k]])));
 const review=reviewCommonChartRows({...input,year});
 return {input,review};
};
export function transitionChartDraft({year,school,grant,actorUid,old=null,expectedRevision,action,source=null,reason=''}){
 if(!year||school?.id!==year.schoolId||school.active!==true||!id(actorUid)||grant?.uid!==actorUid||grant.schoolId!==year.schoolId||grant.active!==true)fail();
 if(!Number.isSafeInteger(expectedRevision)||expectedRevision<0||expectedRevision>=Number.MAX_SAFE_INTEGER)fail();
 const scope={schoolId:year.schoolId,fiscalYear:year.fiscalYear};
 if(old){
  if(old.schoolId!==scope.schoolId||old.fiscalYear!==scope.fiscalYear||old.syntheticOnly!==true||old.executionAllowed!==false||old.revision!==expectedRevision||!id(old.makerUid)||!['draft','reviewed','returned'].includes(old.status))fail();
 }else if(expectedRevision!==0||action!=='save')fail();
 const flags={syntheticOnly:true,officialMappingVerified:false,approvalVerified:false,postingAuthorized:false,executionAllowed:false};
 const common={...scope,...flags,revision:expectedRevision+1};
 if(action==='save'){
  if(grant.role!=='accountant'||old&&(old.makerUid!==actorUid||old.status==='reviewed'))fail();
  const {input,review}=normalize(year,source);
  return {...common,status:'draft',makerUid:actorUid,reviewerUid:null,reason:'',ordinaryRevision:review.ordinaryRevision,source:input};
 }
 if(!old||grant.role!=='approver'||old.makerUid===actorUid||source!==null)fail();
 if(action==='return'){
  if(!['draft','reviewed'].includes(old.status)||typeof reason!=='string'||!reason.trim()||reason.length>200||/[\u0000-\u001f]/.test(reason))fail();
  return {...common,status:'returned',makerUid:old.makerUid,reviewerUid:actorUid,reason:reason.trim(),ordinaryRevision:old.ordinaryRevision,source:copy(old.source)};
 }
 if(action==='review'){
  if(old.status!=='draft'||old.ordinaryRevision!==year.revision)fail();
  const {input,review}=normalize(year,old.source);
  if(review.ordinaryRevision!==old.ordinaryRevision)fail();
  return {...common,status:'reviewed',makerUid:old.makerUid,reviewerUid:actorUid,reason:'',ordinaryRevision:review.ordinaryRevision,source:input};
 }
 fail();
}
