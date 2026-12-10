// Minimal authenticated SMSS-side session contract for the future native
// transport. No user UID, credential, token, student data or write method.
import {PREVIEW_ORIGIN} from './portal-entry.mjs?v=1';
export function createPortalSession({origin,authorized,user,readSchool,nonce=()=>crypto.randomUUID(),selectedYear=false}){
 let owner=null,sessionId=null,generation=0;
 const clear=()=>{owner=null;sessionId=null;generation++;};
 async function session(){
  if(origin!==PREVIEW_ORIGIN||!authorized()){clear();throw Error('सक्रिय Preview Admin Login आवश्यक छ।');}
  const current=user();
  if(!current?.uid){clear();throw Error('Admin Login आवश्यक छ।');}
  if(owner!==current){clear();owner=current;sessionId=nonce();}
  const epoch=generation,id=sessionId;
  const school=await readSchool();
  if(epoch!==generation||owner!==current||user()!==current||!authorized())throw Error('Login परिवर्तन भयो।');
  const schoolCode=String(school?.iemisCode??'').trim(),year=String(school?.academicYear??'').trim();
  if(!/^\d{5,20}$/.test(schoolCode)||(selectedYear?!/^(?:20|21)\d{2}$/.test(year):year!=='2083')){clear();throw Error('प्रमाणित विद्यालय र शैक्षिक वर्ष आवश्यक छ।');}
  return Object.freeze({id,admin:true,active:true,schoolCode,year});
 }
 return Object.freeze({session,clear});
}
