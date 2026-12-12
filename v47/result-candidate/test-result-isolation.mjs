import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {doc,getDocFromServer,setDoc,collection,getDocs,Bytes,deleteDoc,updateDoc} from 'firebase/firestore';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const rules=read('../firestore.rules').replace('match /schools/{sid} {',m=>m+'\n'+read('./proposed-online-result.rules'));
const env=await initializeTestEnvironment({projectId:'demo-v47-results',firestore:{rules,host:'127.0.0.1',port:8187}});
try{
 const db=env.unauthenticatedContext().firestore(),sid='123456789',root='schools/'+sid+'/',id='a'.repeat(64);
 const path=root+'released_sheets/'+id,cat=root+'released_exam_catalog/current';
 const base={active:true,schoolId:sid,expiresAt:new Date(Date.now()+3600000)};
 const sheet={...base,examId:'first',version:'v1',iv:Bytes.fromUint8Array(new Uint8Array(12)),ciphertext:Bytes.fromUint8Array(new Uint8Array(42))};
 const put=(key,value)=>env.withSecurityRulesDisabled(c=>setDoc(doc(c.firestore(),key),value));
 const readDoc=key=>getDocFromServer(doc(db,key));
 await put('schools/'+sid,{active:true});
 await put(cat,{...base,exams:[],versions:{first:'v1'}});
 await put(path,sheet);
 await assertSucceeds(readDoc(cat));await assertSucceeds(readDoc(path));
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
 await put(path,sheet);await put(cat,{...base,active:false,exams:[],versions:{first:'v1'}});
 await assertFails(readDoc(path));await assertFails(readDoc(cat));
 console.log('PASS isolated public sheet access, expiry, version, revocation, original private collections and no client writes');
}finally{await env.cleanup()}
