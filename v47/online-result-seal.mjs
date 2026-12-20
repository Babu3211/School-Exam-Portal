// V47 Online Result sealing (browser and Node, WebCrypto only; Firebase Spark, no servers).
// Each student's Grade Sheet is encrypted with a key derived from the student's secret
// Result Code and the exact exam scope; the document id is a separate hash of the same
// inputs, so a sheet can be found and opened only with its code. Codes are never stored
// in a released sheet or the public catalog.
export const RESULT_CODE_ALPHABET='0123456789ABCDEFGHJKMNPQRSTVWXYZ'; // Crockford base32, no I L O U
export const HTML_SHEET_MARKER='SMSS-V47-GRADE-SHEET-HTML-1\n';
const MAX_SHEET_BYTES=950000;
const enc=new TextEncoder();
const subtle=()=>{const s=globalThis.crypto?.subtle;if(!s)throw Error('Secure browser required');return s};
// 12 characters = 60 random bits, shown as XXXX-XXXX-XXXX.
export function generateResultCode(random=n=>globalThis.crypto.getRandomValues(new Uint8Array(n))){
 const bytes=random(12);let out='';
 for(let i=0;i<12;i++)out+=RESULT_CODE_ALPHABET[bytes[i]&31];
 return out;
}
export function formatResultCode(code){const c=normalizeResultCode(code);return c.length===12?c.slice(0,4)+'-'+c.slice(4,8)+'-'+c.slice(8):c}
// Accepts the 12-character code (spaces/dashes ignored, O→0, I/L→1) or a legacy 32-hex candidate code.
export function normalizeResultCode(code){
 if(typeof code!=='string')throw Error('Invalid code');
 const raw=code.trim().replace(/[\s-]/g,'').toUpperCase();
 if(/^[0-9A-F]{32}$/.test(raw))return raw;
 const c=raw.replace(/O/g,'0').replace(/[IL]/g,'1');
 if(c.length!==12||[...c].some(ch=>!RESULT_CODE_ALPHABET.includes(ch)))throw Error('Invalid code');
 return c;
}
export function sealScope({schoolId,year,classId,id,version}){
 if(![schoolId,year,classId,id,version].every(v=>typeof v==='string'&&/^[\w-]{1,100}$/.test(v)))throw Error('Invalid publication scope');
 return JSON.stringify([schoolId,year,classId,id,version]);
}
async function derive(scope,code){
 const hash=async label=>new Uint8Array(await subtle().digest('SHA-256',enc.encode(label+'|'+scope+'|'+code)));
 const keyBytes=await hash('key'),lookup=await hash('lookup');
 return {keyBytes,documentId:Array.from(lookup,b=>b.toString(16).padStart(2,'0')).join('')};
}
export async function resultDocumentId(exam,code){return (await derive(sealScope(exam),normalizeResultCode(code))).documentId}
// Encrypt one student's complete Grade Sheet HTML document.
export async function sealGradeSheet(exam,code,html,{expiresAt,random=n=>globalThis.crypto.getRandomValues(new Uint8Array(n))}={}){
 if(typeof html!=='string'||!/^\s*<!doctype html/i.test(html))throw Error('Grade Sheet HTML document required');
 const scope=sealScope(exam),normalized=normalizeResultCode(code);
 const plain=enc.encode(HTML_SHEET_MARKER+html);
 if(plain.byteLength>MAX_SHEET_BYTES)throw Error('Grade Sheet too large');
 if(!(expiresAt instanceof Date)||!(expiresAt.getTime()>Date.now()))throw Error('Future expiry required');
 const {keyBytes,documentId}=await derive(scope,normalized);
 const key=await subtle().importKey('raw',keyBytes,'AES-GCM',false,['encrypt']);
 const iv=random(12);
 const ciphertext=new Uint8Array(await subtle().encrypt({name:'AES-GCM',iv,additionalData:enc.encode(scope)},key,plain));
 return {documentId,record:{schoolId:exam.schoolId,examId:exam.id,version:exam.version,active:true,expiresAt,iv,ciphertext}};
}
// Decrypt a released sheet. Returns {kind:'html',html} or {kind:'pdf',blob}.
export async function openSealedSheet(exam,code,read){
 const normalized=normalizeResultCode(code),scope=sealScope(exam);
 const {keyBytes,documentId}=await derive(scope,normalized);
 const record=await read(exam.schoolId,'released_sheets',documentId);
 if(!record||record.active!==true||record.schoolId!==exam.schoolId||record.version!==exam.version||record.examId!==exam.id)throw Error('Unavailable');
 const key=await subtle().importKey('raw',keyBytes,'AES-GCM',false,['decrypt']);
 const bytes=v=>v instanceof Uint8Array?v:v.toUint8Array();
 const plain=new Uint8Array(await subtle().decrypt({name:'AES-GCM',iv:bytes(record.iv),additionalData:enc.encode(scope)},key,bytes(record.ciphertext)));
 if(plain.byteLength>MAX_SHEET_BYTES)throw Error('Invalid sheet');
 const head=new TextDecoder().decode(plain.slice(0,HTML_SHEET_MARKER.length));
 if(head===HTML_SHEET_MARKER)return {kind:'html',html:new TextDecoder().decode(plain.slice(HTML_SHEET_MARKER.length))};
 if(head.startsWith('%PDF-'))return {kind:'pdf',blob:new Blob([plain],{type:'application/pdf'})};
 throw Error('Invalid sheet');
}
