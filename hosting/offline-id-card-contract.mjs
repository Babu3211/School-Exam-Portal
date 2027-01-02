// Private-device ID card packet. No raw profile document is cached.
import {checkedScope} from './offline-replay-contract.mjs';
import {fields,uuidOK,publicKeyOK,idOK,classOK,fromHex,MAX_GRANT_MS,MAX_STUDENTS,MAX_STAFF} from './offline-device-contract.mjs';
export const CARD_REQUEST='smss-v47-offline-id-request-v1',CARD_SNAPSHOT='smss-v47-offline-id-snapshot-v1';
const time=x=>Number.isSafeInteger(x)&&x>=0;
const str=(x,n=500)=>typeof x==='string'&&x.length<=n;
const picture=x=>str(x,120000)&&(!x||/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x));
export function checkedCardSelection(x){
 if(!(fields(x,['kind','classId'])&&x.kind==='student'&&classOK(x.classId))&&!(fields(x,['kind'])&&x.kind==='teacher'))throw Error('Invalid card selection');
 return x;
}
export function checkedCardRequest(x){
 if(!fields(x,['schema','scope','deviceId','publicKey','serial','selection','issuedAt','nonce','proof'])||x.schema!==CARD_REQUEST||!uuidOK(x.deviceId)||!publicKeyOK(x.publicKey)||!Number.isSafeInteger(x.serial)||x.serial<1||!time(x.issuedAt)||!uuidOK(x.nonce))throw Error('Invalid card request');
 checkedScope(x.scope);checkedCardSelection(x.selection);fromHex(x.proof,64);
 const {proof,...body}=x;return body;
}
const student=['id','name','guardian','home','dob','gender','contact','serial','admissionNo','iemisId','symbol','registration','roll','klass','grade'];
const teacher=['id','name','position','home','serial','contact','subject','working'];
function person(x,kind,id){
 const keys=kind==='student'?student:teacher;
 return fields(x,keys)&&x.id===id&&keys.every(k=>k==='working'?x[k]===true:str(x[k]));
}
export function checkedCardData(x,selection){
 const limit=selection.kind==='student'?MAX_STUDENTS:MAX_STAFF;
 if(!fields(x,['school','logo','year','valid','design','language','rosterIds','people'])||!fields(x.school,['ne','en'])||!['ne','en'].every(l=>fields(x.school[l],['name','address','established','phone','email'])&&Object.values(x.school[l]).every(v=>str(v)))||!picture(x.logo)||!/^\d{4}$/.test(x.year)||typeof x.year!=='string'||!str(x.valid,40)||!str(x.design,30)||!['ne','en'].includes(x.language)||!Array.isArray(x.rosterIds)||x.rosterIds.length>limit||!x.rosterIds.every(idOK)||new Set(x.rosterIds).size!==x.rosterIds.length||!Array.isArray(x.people)||x.people.length<1||x.people.length>limit||new Set(x.people.map(p=>p?.id)).size!==x.people.length||x.people.some(p=>!fields(p,['id','ne','en'])||!x.rosterIds.includes(p.id)||!person(p.ne,selection.kind,p.id)||!person(p.en,selection.kind,p.id))||selection.kind==='student'&&x.people.length!==x.rosterIds.length)throw Error('Invalid offline card content');
 return x;
}
export function checkedCardSnapshot(x){
 if(!fields(x,['schema','scope','deviceId','publicKey','serial','selection','issuedAt','expiresAt','data','signature'])||x.schema!==CARD_SNAPSHOT||!uuidOK(x.deviceId)||!publicKeyOK(x.publicKey)||!Number.isSafeInteger(x.serial)||x.serial<1||!time(x.issuedAt)||!time(x.expiresAt)||x.expiresAt<=x.issuedAt||x.expiresAt-x.issuedAt>MAX_GRANT_MS)throw Error('Invalid card snapshot');
 checkedScope(x.scope);checkedCardSelection(x.selection);checkedCardData(x.data,x.selection);fromHex(x.signature,64);
 const {signature,...body}=x;return body;
}
export function projectCardPerson(p,kind){return Object.fromEntries((kind==='student'?student:teacher).map(k=>[k,p[k]]));}
