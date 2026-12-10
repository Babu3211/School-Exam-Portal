import {buildMobileSubjectScopeSource} from './mobile-subject-scope.mjs';
// Executed by the native host in the exact authenticated SMSS portal.
export function buildMobileRefreshSource(){
 return `(async function(handoff,sessionId,isCurrent=()=>true,subject=''){
 const check=async()=>{
  if(!isCurrent()||location.origin!=='https://exam-portal-smss-95016.web.app'||window.top!==window)throw Error('Portal changed');
  const s=await globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__();
  if(!isCurrent()||s?.id!==sessionId||s.admin!==true||s.active!==true||s.schoolCode!==handoff.request.context.schoolCode||s.year!=='2083')throw Error('Admin session changed');
 };
 await check();
 const scoped=${buildMobileSubjectScopeSource()};
 const r=await scoped(handoff.request,subject,r=>globalThis.__SMSS_IEMIS_READ_SAVED_V1__(r),globalThis.SmssIemisTransfer);
 await check();
 if(r?.format!=='SMSS-IEMIS-DIRECT-1'||r.savedOnly!==true||r.mode!=='marks'||r.examTerm!==handoff.request.examTerm||!r.grid)throw Error('Saved marks changed');
 return {handoff,source:r.grid,confirmed:true};
 })`;
}
