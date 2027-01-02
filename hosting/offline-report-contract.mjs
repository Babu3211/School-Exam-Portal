// Experimental locally encrypted, read-only internal class report contract.
import {checkedScope} from './offline-replay-contract.mjs';
import {fields,uuidOK,publicKeyOK,idOK,fromHex,MAX_GRANT_MS} from './offline-device-contract.mjs';
export const REPORT_REQUEST='smss-v47-offline-report-request-v1',REPORT_SNAPSHOT='smss-v47-offline-report-snapshot-v1';
export const MAX_REPORT_BYTES=10*1024*1024,MAX_REPORT_BASE64=470000;
const time=x=>Number.isSafeInteger(x)&&x>=0;
export function checkedReportSelection(x){
 if(!fields(x,['classId','term'])||!/^([1-9]|10)$/.test(x.classId)||typeof x.classId!=='string'||!['1st','2nd','3rd','final'].includes(x.term))throw Error('Invalid report selection');
 return x;
}
export function checkedReportRequest(x){
 if(!fields(x,['schema','scope','deviceId','publicKey','serial','selection','issuedAt','nonce','proof'])||x.schema!==REPORT_REQUEST||!uuidOK(x.deviceId)||!publicKeyOK(x.publicKey)||!Number.isSafeInteger(x.serial)||x.serial<1||!time(x.issuedAt)||!uuidOK(x.nonce))throw Error('Invalid report request');
 checkedScope(x.scope);checkedReportSelection(x.selection);fromHex(x.proof,64);
 const {proof,...body}=x;return body;
}
export function checkedReportSnapshot(x){
 if(!fields(x,['schema','scope','deviceId','publicKey','serial','selection','issuedAt','expiresAt','encoding','data','signature'])||x.schema!==REPORT_SNAPSHOT||!uuidOK(x.deviceId)||!publicKeyOK(x.publicKey)||!Number.isSafeInteger(x.serial)||x.serial<1||!time(x.issuedAt)||!time(x.expiresAt)||x.expiresAt<=x.issuedAt||x.expiresAt-x.issuedAt>MAX_GRANT_MS||x.encoding!=='gzip+base64'||typeof x.data!=='string'||x.data.length>MAX_REPORT_BASE64||!(/^[A-Za-z0-9+/]+={0,2}$/).test(x.data)||x.data.length%4)throw Error('Invalid offline report snapshot');
 checkedScope(x.scope);checkedReportSelection(x.selection);fromHex(x.signature,64);const {signature,...body}=x;return body;
}
export function checkedReportData(x){
 if(!fields(x,['school','logo','ledger','sheets','source','internalOnly'])||x.source!=='reviewed-save'||x.internalOnly!==true||!fields(x.school,['nameEnglish','addressEnglish'])||typeof x.school.nameEnglish!=='string'||!x.school.nameEnglish||x.school.nameEnglish.length>160||typeof x.school.addressEnglish!=='string'||x.school.addressEnglish.length>250||typeof x.logo!=='string'||x.logo.length>120000||x.logo&&!/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(x.logo)||!fields(x.ledger,['head','body'])||typeof x.ledger.head!=='string'||typeof x.ledger.body!=='string'||!Array.isArray(x.sheets)||x.sheets.length<1||x.sheets.length>100||new Set(x.sheets.map(s=>s.id)).size!==x.sheets.length||x.sheets.some(s=>!fields(s,['id','name','html'])||!idOK(s.id)||typeof s.name!=='string'||!s.name||s.name.length>160||typeof s.html!=='string'||!s.html.startsWith('<!doctype html>')||s.html.length>250000||!s.html.includes('smss-offline-copy')))throw Error('Invalid offline report content');
 return x;
}
