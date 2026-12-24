// The public Online Result address of one school: https://<portal>/result/<IEMIS ID>.
// It names the school only; a student's Result Code is never part of a link.
import {assertIemisSchoolId} from './iemis-school-identity.mjs';
const ORIGIN='https://smss.babukrishnakhanal.com.np';
export function onlineResultLink(schoolId){
 assertIemisSchoolId(schoolId);
 // The free demo's own results stay inside the demo.
 return ORIGIN+(globalThis.location?.pathname?.startsWith('/demo/')?'/demo':'')+'/result/'+schoolId;
}
// School named by the opened address, or '' when it is missing or not a valid IEMIS ID.
export function schoolFromAddress(location){
 const id=/^(?:\/demo)?\/result\/(\d+)\/?$/.exec(location.pathname)?.[1]??new URLSearchParams(location.search).get('school')??'';
 try{assertIemisSchoolId(id);return id}catch{return ''}
}
