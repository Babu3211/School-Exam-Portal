// Minimal authenticated SMSS-side session contract for the future native
// transport. No user UID, credential, token, student data or write method.
import {isManualPortalOrigin} from './portal-entry.mjs?v=17';
export function createPortalSession({origin,authorized,user,readSchool,nonce=()=>crypto.randomUUID()}){
 let owner=null,sessionId=null,generation=0;
 const clear=()=>{owner=null;sessionId=null;generation++;};
 async function session(){
  if(!isManualPortalOrigin(origin)||!authorized()){clear();throw Error('सक्रिय Admin Login आवश्यक छ।');}
  const current=user();
  if(!current?.uid){clear();throw Error('Admin Login आवश्यक छ।');}
  if(owner!==current){clear();owner=current;sessionId=nonce();}
  const epoch=generation,id=sessionId;
  const school=await readSchool();
  if(epoch!==generation||owner!==current||user()!==current||!authorized())throw Error('Login परिवर्तन भयो।');
  const schoolCode=String(school?.iemisCode??'').trim(),year=String(school?.academicYear??'').trim();
  if(!/^\d{5,20}$/.test(schoolCode)||year!=='2083'){clear();throw Error('प्रमाणित विद्यालय र वर्ष 2083 आवश्यक छ।');}
  return Object.freeze({id,admin:true,active:true,schoolCode,year});
 }
 return Object.freeze({session,clear});
}
