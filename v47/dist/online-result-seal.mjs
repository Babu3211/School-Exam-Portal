// V47 Online Result sealing (browser and Node, WebCrypto only; Firebase Spark, no servers).
// Each student's Grade Sheet is encrypted with a key derived from the student's Result
// Code and the exact exam scope; the document id is a separate hash of the same inputs,
// so a sheet can be found and opened only with its code. Codes are never stored in a
// released sheet or the public catalog. NOTE: name+class codes can be guessed by anyone
// who knows the student's name and class (school's choice, same as V46).
export const HTML_SHEET_MARKER='SMSS-V47-GRADE-SHEET-HTML-1\n';
const MAX_SHEET_BYTES=950000;
const enc=new TextEncoder();
const subtle=()=>{const s=globalThis.crypto?.subtle;if(!s)throw Error('Secure browser required');return s};
// School rule (V46 style): first 2 letters of the first name + first 2 letters of the
// last name, then the class: "Babukrishna Khanal", Class 10 → BAKH-10. Two students of
// one class with the same letters get -2, -3 … (BAKH-10-2).
export function resultCodeBase(name,classId){
 if(typeof classId!=='string'||!/^(?:[1-9]|1[0-2])$/.test(classId))throw Error('Class 1–12 required');
 // Initials such as "B.K", "B. K." or "K.C." form one surname (BK, KC).
 let words=String(name??'').normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toUpperCase().replace(/[^A-Z\s]/g,' ').trim().split(/\s+/).filter(Boolean);
 let k=words.length;while(k>1&&words[k-1].length===1)k--;
 if(k<words.length-1||k<words.length&&k>1)words=[...words.slice(0,k),words.slice(k).join('')];
 if(!words.length)throw Object.assign(Error('Result Code बनाउन विद्यार्थीको अङ्ग्रेजी नाम चाहिन्छ'),{code:'smss/result-code-name'});
 const first=words[0],last=words.length>1?words[words.length-1]:'';
 const letters=(first.slice(0,2)+last.slice(0,2)).slice(0,4);
 return letters+'-'+classId;
}
export function formatResultCode(code){return normalizeResultCode(code)}
// Accepts BAKH-10, bakh 10, BAKH10, BAKH-10-2 (case and spaces ignored), or a legacy 32-hex code.
export function normalizeResultCode(code){
 if(typeof code!=='string')throw Error('Invalid code');
 const raw=code.trim().toUpperCase().replace(/\s+/g,'');
 if(/^[0-9A-F]{32}$/.test(raw))return raw;
 const m=/^([A-Z]{1,4})-?(1[0-2]|[1-9])(?:-?([2-9]|[1-9][0-9]))?$/.exec(raw);
 if(!m)throw Error('Invalid code');
 return m[1]+'-'+m[2]+(m[3]?'-'+m[3]:'');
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
