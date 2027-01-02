// Shared proof contract for the opt-in, device-bound profile edit adapter.
import {checkedScope,canonicalJson} from './offline-replay-contract.mjs';
import {fields,classOK,idOK,uuidOK,publicKeyOK,fromHex} from './offline-device-contract.mjs';
export const PROFILE_PROOF='smss-v47-offline-profile-proof-v1';
export function checkedProfileSelection(s){
 if(s?.kind==='student'&&fields(s,['kind','id','classId'])&&idOK(s.id)&&classOK(s.classId))return s;
 if(s?.kind==='staff'&&fields(s,['kind','id'])&&idOK(s.id))return s;
 throw Error('Invalid profile selection');
}
export function profileRequestScope(operation,body){
 if(operation==='profileBasis'&&fields(body,['scope','selection']))return {scope:checkedScope(body.scope),selection:checkedProfileSelection(body.selection)};
 if(operation==='profileReplay'&&body?.module==='profile-edit')return {scope:checkedScope(body.scope),selection:checkedProfileSelection(body.payload?.selection)};
 throw Error('Invalid profile request');
}
export function checkedProfileProof(p){
 if(!fields(p,['schema','operation','scope','deviceId','publicKey','serial','issuedAt','nonce','digest','signature'])||p.schema!==PROFILE_PROOF||!['profileBasis','profileReplay'].includes(p.operation)||!uuidOK(p.deviceId)||!publicKeyOK(p.publicKey)||!Number.isSafeInteger(p.serial)||p.serial<1||!Number.isSafeInteger(p.issuedAt)||p.issuedAt<0||!uuidOK(p.nonce)||typeof p.digest!=='string'||!(/^[a-f0-9]{64}$/).test(p.digest))throw Error('Invalid profile device proof');
 checkedScope(p.scope);fromHex(p.signature,64);const {signature,...body}=p;return body;
}
export const profileBodyText=body=>canonicalJson(body);
