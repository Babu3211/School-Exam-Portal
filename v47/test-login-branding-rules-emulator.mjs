// Firestore Emulator: public login pictures, School Admin writes only, strict shape.
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import {serverTimestamp} from 'firebase/firestore';
const S='300160009',O='300160008';
const env=await initializeTestEnvironment({projectId:'v47-login-branding',firestore:{rules:readFileSync(new URL('./firestore.rules',import.meta.url),'utf8'),host:'127.0.0.1',port:Number((process.env.FIRESTORE_EMULATOR_HOST??'127.0.0.1:8081').split(':').pop())}});
const p=x=>'schools/'+S+'/'+x,img='data:image/jpeg;base64,'+'A'.repeat(130000);
try{
 await env.withSecurityRulesDisabled(async ctx=>{
  const db=ctx.firestore();
  for(const id of [S,O])await db.doc('schools/'+id).set({id,name:'School '+id,iemisCode:id,active:true});
  for(const [uid,role] of [['admin','school_admin'],['viewer','viewer'],['teacher','teacher']])await db.doc(p('members/'+uid)).set({uid,schoolId:S,role,active:true});
  await db.doc('schools/'+O+'/members/other').set({uid:'other',schoolId:O,role:'school_admin',active:true});
  await db.doc(p('school_public_branding/main')).set({schoolId:S});await db.doc(p('school_gallery/part_01')).set({schoolId:S,photos:[]});await db.doc(p('students/a')).set({schoolId:S,class:'1',active:true,name:'x'});
 });
 const as=uid=>env.authenticatedContext(uid).firestore(),guest=env.unauthenticatedContext().firestore(),admin=as('admin');
 const main=(more={})=>({schoolId:S,version:1,updatedAt:serverTimestamp(),logo:img.slice(0,90000),banner:img,...more});
 const photos=(list,more={})=>({schoolId:S,version:1,updatedAt:serverTimestamp(),photos:list,...more});
 await assertSucceeds(admin.doc(p('login_branding/main')).set(main()));
 await assertSucceeds(admin.doc(p('login_branding/photos')).set(photos([img,img,img,img,img])));
 await assertSucceeds(admin.doc(p('login_branding/photos')).set(photos([])));
 await assertSucceeds(admin.doc(p('login_branding/main')).set(main({logo:'',banner:''})));
 await assertFails(admin.doc(p('login_branding/photos')).set(photos([img,img,img,img,img,img])));
 await assertFails(admin.doc(p('login_branding/photos')).set(photos([img+'A'.repeat(20000)])));
 await assertFails(admin.doc(p('login_branding/photos')).set(photos([img,7])));
 await assertFails(admin.doc(p('login_branding/photos')).set(photos(['https://example.test/x.jpg'])));
 await assertFails(admin.doc(p('login_branding/main')).set(main({phone:'1'})));
 await assertFails(admin.doc(p('login_branding/main')).set(main({schoolId:O})));
 await assertFails(admin.doc(p('login_branding/main')).set(main({logo:'<script>'})));
 await assertFails(admin.doc(p('login_branding/other')).set(main()));
 await assertFails(admin.doc(p('login_branding/main')).delete());
 for(const db of [as('teacher'),as('viewer'),as('other'),guest]){
  await assertFails(db.doc(p('login_branding/main')).set(main()));
  await assertFails(db.doc(p('login_branding/photos')).set(photos([img])));
  await assertSucceeds(db.doc(p('login_branding/main')).get());await assertSucceeds(db.doc(p('login_branding/photos')).get());
 }
 // Nothing else became public.
 await assertFails(guest.doc(p('login_branding/other')).get());await assertFails(guest.collection(p('login_branding')).get());
 for(const path of ['school_public_branding/main','school_gallery/part_01','students/a','members/admin'])await assertFails(guest.doc(p(path)).get());
 await assertFails(guest.doc('schools/'+S).get());
 console.log('PASS login branding: public pictures only, School Admin writes, max five photos, exact shape, other school/teacher/viewer/guest denied');
}finally{await env.cleanup()}
