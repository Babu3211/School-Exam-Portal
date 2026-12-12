import assert from 'node:assert/strict';
import {openPublishedPdf} from './online-result.mjs';
const code='0123456789ABCDEF0123456789ABCDEF';
const e={schoolId:'123456789',year:'2083',classId:'4',id:'exam',version:'1',active:true};
const scope=JSON.stringify([e.schoolId,e.year,e.classId,e.id,e.version]);
const bytes=s=>new TextEncoder().encode(s);
const hash=label=>crypto.subtle.digest('SHA-256',bytes(label+'|'+scope+'|'+code));
const key=await crypto.subtle.importKey('raw',await hash('key'),'AES-GCM',false,['encrypt']);
const iv=crypto.getRandomValues(new Uint8Array(12));
const data=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:bytes(scope)},key,bytes('%PDF-1.4 synthetic'));
const record={schoolId:e.schoolId,active:true,examId:e.id,version:'1',iv:{toUint8Array:()=>iv},ciphertext:{toUint8Array:()=>new Uint8Array(data)}};
const expected=Buffer.from(await hash('lookup')).toString('hex');
const pdf=await openPublishedPdf(e,code.toLowerCase(),async(...args)=>{
 assert.deepEqual(args,[e.schoolId,'released_sheets',expected]);return record;
});
assert.equal(await pdf.text(),'%PDF-1.4 synthetic');
for(const change of [{schoolId:'123456780'},{classId:'5'},{year:'2084'},{version:'2'},{id:'other'}])
 await assert.rejects(openPublishedPdf({...e,...change},code,async()=>record));
await assert.rejects(openPublishedPdf(e,'F'.repeat(32),async()=>record));
await assert.rejects(openPublishedPdf(e,code,async()=>({...record,active:false})));
console.log('PASS synthetic PDF, school/year/class/exam/version, invalid code, inactive sheet');
