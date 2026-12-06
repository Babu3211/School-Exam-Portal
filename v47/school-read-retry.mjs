// Retry only transient read transport failures, never authorization failures or writes.
const RETRYABLE=new Set(['unavailable','deadline-exceeded','auth/network-request-failed']);
export function isTransientSchoolReadError(error){
 const code=typeof error?.code==='string'?error.code.replace(/^firestore\//,''):'';
 return RETRYABLE.has(code);
}
export async function retrySchoolRead(read,{isCurrent=()=>true,delay=()=>new Promise(resolve=>setTimeout(resolve,350))}={}){
 if(!isCurrent())throw Error('School session changed');
 try{return await read()}catch(error){
  if(!isTransientSchoolReadError(error)||!isCurrent())throw error;
  await delay();
  if(!isCurrent())throw Error('School session changed');
  return await read();
 }
}
