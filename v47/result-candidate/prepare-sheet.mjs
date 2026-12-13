// Offline only. No Firestore connection, credentials, file access or publication.
import {createHash,randomBytes,createCipheriv} from 'node:crypto';
import {assertIemisSchoolId} from '../iemis-school-identity.mjs';
export function prepareSheet({schoolId,year,classId,id,version},pdf,expiresAt){
 assertIemisSchoolId(schoolId);
 if(typeof year!=='string'||!/^\d{4}$/.test(year)||typeof classId!=='string'||!/^(?:[1-9]|1[012])$/.test(classId)||
    ![id,version].every(v=>typeof v==='string'&&/^[\w-]{1,100}$/.test(v)))throw Error('Invalid publication scope');
 if(!Buffer.isBuffer(pdf)||pdf.length>950000||!pdf.subarray(0,5).equals(Buffer.from('%PDF-')))throw Error('Expected single grade sheet PDF');
 if(!(expiresAt instanceof Date&&expiresAt.getTime()>Date.now()))throw Error('Future expiry required');
 const code=randomBytes(16).toString('hex').toUpperCase(),iv=randomBytes(12);
 const context=JSON.stringify([schoolId,year,classId,id,version]);
 const hash=label=>createHash('sha256').update(label+'|'+context+'|'+code).digest();
 const cipher=createCipheriv('aes-256-gcm',hash('key'),iv);
 cipher.setAAD(Buffer.from(context));
 const ciphertext=Buffer.concat([cipher.update(pdf),cipher.final(),cipher.getAuthTag()]);
 // The code is for private delivery only. Never include it in the document or logs.
 return {code,documentId:hash('lookup').toString('hex'),record:{schoolId,examId:id,version,active:true,expiresAt,iv,ciphertext}};
}
