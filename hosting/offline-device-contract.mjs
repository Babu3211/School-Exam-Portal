// Shared data-only contract for opt-in, short-lived, read-only offline device grants.
import {canonicalJson,checkedScope} from './offline-replay-contract.mjs';
export const DEVICE_REQUEST='smss-v47-offline-device-request-v1', DEVICE_GRANT='smss-v47-offline-device-grant-v1';
export const MAX_GRANT_MS=24*60*60*1000, CLOCK_SKEW_MS=5*60*1000;
export const MAX_STUDENTS=100, MAX_STAFF=250, MAX_SNAPSHOT_BYTES=512*1024;
export const textBytes=x=>new TextEncoder().encode(canonicalJson(x));
export const asHex=u=>[...new Uint8Array(u)].map(x=>x.toString(16).padStart(2,'0')).join('');
export function fromHex(s,n){if(typeof s!=='string'||s.length!==n*2||!/^[a-f0-9]+$/.test(s))throw Error('Invalid encoded key or signature');return Uint8Array.from(s.match(/../g),x=>parseInt(x,16));}
export const idOK=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
export const uuidOK=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
export const publicKeyOK=x=>typeof x==='string'&&/^04[a-f0-9]{128}$/.test(x);
export const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
export const fields=(x,k)=>!!x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).sort().join(',')===[...k].sort().join(',');
export const classOK=x=>typeof x==='string'&&/^(ECD|LKG|UKG|[1-9]|1[0-2])$/.test(x);
export function checkedSelection(v){if(!fields(v,['classId','includeStaff'])||!classOK(v.classId)||typeof v.includeStaff!=='boolean')throw Error('Invalid offline class selection');return v;}
const ms=x=>Number.isSafeInteger(x)&&x>=0;
export function checkedDeviceRequest(input){
 if(!fields(input,['schema','action','scope','deviceId','publicKey','selection','issuedAt','nonce','proof'])||input.schema!==DEVICE_REQUEST||!['enroll','renew'].includes(input.action)||!uuidOK(input.deviceId)||!publicKeyOK(input.publicKey)||!ms(input.issuedAt)||!uuidOK(input.nonce))throw Error('Invalid offline device request');
 checkedScope(input.scope);checkedSelection(input.selection);fromHex(input.proof,64);const {proof,...body}=input;return body;
}
const label=(s,max=160)=>typeof s==='string'&&s.length<=max;
export function checkedGrant(input){
 if(!fields(input,['schema','scope','deviceId','publicKey','selection','role','memberVersion','serial','issuedAt','expiresAt','students','staff','signature'])||input.schema!==DEVICE_GRANT||!uuidOK(input.deviceId)||!publicKeyOK(input.publicKey)||!['school_admin','teacher'].includes(input.role)||typeof input.memberVersion!=='string'||!/^[0-9]+$/.test(input.memberVersion)||!Number.isSafeInteger(input.serial)||input.serial<1||!ms(input.issuedAt)||!ms(input.expiresAt)||input.expiresAt<=input.issuedAt||input.expiresAt-input.issuedAt>MAX_GRANT_MS)throw Error('Invalid device grant');
 checkedScope(input.scope);const sel=checkedSelection(input.selection);fromHex(input.signature,64);
 if(!Array.isArray(input.students)||input.students.length<1||input.students.length>MAX_STUDENTS||!Array.isArray(input.staff)||input.staff.length>MAX_STAFF||(!sel.includeStaff&&input.staff.length)||input.role==='teacher'&&sel.includeStaff)throw Error('Invalid offline directory');
 const unique=a=>new Set(a.map(r=>r.id)).size===a.length;
 if(input.students.some(r=>!fields(r,['id','name','classId','rollNo'])||!idOK(r.id)||r.classId!==sel.classId||!label(r.name)||!r.name||!label(r.rollNo,30))||!unique(input.students))throw Error('Invalid offline student directory');
 if(input.staff.some(r=>!fields(r,['id','name','position','subject','status'])||!idOK(r.id)||!label(r.name)||!r.name||!label(r.position)||!label(r.subject)||!label(r.status))||!unique(input.staff))throw Error('Invalid offline staff directory');
 const {signature,...body}=input;if(textBytes(body).byteLength>MAX_SNAPSHOT_BYTES)throw Error('Offline directory too large');return body;
}
