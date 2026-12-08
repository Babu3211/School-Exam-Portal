// Executed by the native host in the exact authenticated SMSS portal.
export function buildMobileRefreshSource(){
 return `(async function(handoff,sessionId,isCurrent=()=>true){
 const check=async()=>{
  if(!isCurrent()||location.origin!=='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app'||window.top!==window)throw Error('Portal changed');
  const s=await globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__();
  if(!isCurrent()||s?.id!==sessionId||s.admin!==true||s.active!==true||s.schoolCode!==handoff.request.context.schoolCode||s.year!=='2083')throw Error('Admin session changed');
 };
 await check();
 const r=await globalThis.__SMSS_IEMIS_READ_SAVED_V1__(handoff.request);
 await check();
 if(r?.format!=='SMSS-IEMIS-DIRECT-1'||r.savedOnly!==true||r.mode!=='marks'||r.examTerm!==handoff.request.examTerm||!r.grid)throw Error('Saved marks changed');
 return {handoff,source:r.grid,confirmed:true};
 })`;
}
