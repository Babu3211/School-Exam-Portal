import assert from 'node:assert/strict';
import {prepareSheet} from './prepare-sheet.mjs';
import {prepareCatalog} from './catalog.mjs';
import {openPublishedPdf} from '../online-result.mjs';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,getDocFromServer,setDoc,collection,getDocs,Bytes,deleteDoc,updateDoc} from 'firebase/firestore';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const rules=read('../firestore.rules').replace('match /schools/{sid} {',m=>m+'\n'+read('./proposed-online-result.rules'));
const env=await initializeTestEnvironment({projectId:'demo-v47-results',firestore:{rules,host:'127.0.0.1',port:8187}});
try{
 const db=env.unauthenticatedContext().firestore(),sid='123456789',root='schools/'+sid+'/';
 const expiry=new Date(Date.now()+3600000);
 const catalog=prepareCatalog(sid,[{schoolId:sid,year:'2083',classId:'5',term:'1st',version:'v1',active:true,status:'published'}],expiry);
 const pdf=Buffer.from('%PDF-1.4 synthetic only');
 const {documentId:id,code,record}=prepareSheet(catalog.exams[0],pdf,expiry);
 const sheet={...record,iv:Bytes.fromUint8Array(record.iv),ciphertext:Bytes.fromUint8Array(record.ciphertext)};
 const path=root+'released_sheets/'+id,cat=root+'released_exam_catalog/current';
 const put=(key,value)=>env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),key),value));
 const readDoc=key=>getDocFromServer(doc(db,key));
 await put('schools/'+sid,{active:true});
 await put(cat,catalog);
 await put(path,sheet);
 const exam=(await assertSucceeds(readDoc(cat))).data().exams[0];
 const lookup=async(school,collection,key)=>(await readDoc('schools/'+school+'/'+collection+'/'+key)).data();
 const result=await openPublishedPdf(exam,code,lookup);
 assert.equal(await result.text(),pdf.toString());
 await assert.rejects(openPublishedPdf(exam,'0'.repeat(32),lookup));
 await assert.rejects(openPublishedPdf({...exam,classId:'6'},code,lookup));
 await put(cat,{...catalog,versions:{[exam.id]:'v2'}});
 await assertFails(readDoc(path));
 await put(cat,catalog);
 await put('schools/'+sid,{active:false});
 await assertFails(readDoc(cat));await assertFails(readDoc(path));
 await put('schools/'+sid,{active:true});
 console.log('PASS synthetic result through emulator including wrong class, wrong code, withdrawn version and disabled school');
 await assertFails(getDocs(collection(db,root+'released_sheets')));
 await assertFails(getDocs(collection(db,root+'released_exam_catalog')));
 await assertFails(setDoc(doc(db,path),sheet));await assertFails(deleteDoc(doc(db,path)));
 await assertFails(updateDoc(doc(db,cat),{active:false}));
 for(const key of ['marks','students','public_results','public_result_lookup','class_mark_drafts']){
  await put(root+key+'/sample',{active:true});await assertFails(readDoc(root+key+'/sample'));
 }
 for(const delta of [{schoolId:'987654321'},{version:'old'},{active:false},{expiresAt:new Date(0)},{name:'forbidden'}]){
  await put(path,{...sheet,...delta});await assertFails(readDoc(path));
 }
 await put(path,sheet);await put(cat,{...catalog,active:false});
 await assertFails(readDoc(path));await assertFails(readDoc(cat));
 console.log('PASS isolated public sheet access, expiry, version, revocation, original private collections and no client writes');
}finally{await env.cleanup()}
