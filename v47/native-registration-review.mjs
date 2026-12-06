// Native Super Admin application review. Separate verified reviewer identity;
// no school activation, account creation or real V47 writes.
import {DEMO_FIREBASE_CONFIG} from './native-demo-public-config.mjs';
import {PUBLIC_LOGIN_RELEASE} from './public-login-options.mjs';
export async function requireReviewer(auth,authSdk){
 const user=auth.currentUser;if(!user||user.uid==='smss-public-demo-admin'||!user.emailVerified)throw Error('अधिकृत समीक्षा खाता आवश्यक छ।');
 const token=await authSdk.getIdTokenResult(user,true);
 if(auth.currentUser?.uid!==user.uid||token.claims.smssRegistrationReviewer!==true||token.signInProvider!=='google.com')throw Error('विद्यालय दर्ता समीक्षा अनुमति छैन।');
 return user.uid;
}
export async function loadApplications({auth,authSdk,db,api}){
 const uid=await requireReviewer(auth,authSdk);
 const q=api.query(api.collection(db,'school_registration_requests'),api.where('status','==','pending'),api.limit(30));
 const snap=await api.getDocsFromServer(q);
 if(auth.currentUser?.uid!==uid)throw Error('सत्र परिवर्तन भयो।');
 return snap.docs.map(d=>({id:d.id,...d.data()}));
}
export async function reviewApplication({auth,authSdk,db,api,id,decision}){
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(id)||!['approved','rejected'].includes(decision))throw Error('Invalid review');
 const uid=await requireReviewer(auth,authSdk);
 const ref=api.doc(db,'school_registration_requests',id);
 await api.updateDoc(ref,{status:decision,reviewedBy:uid,reviewedAt:api.serverTimestamp()});
}
export function mountRegistrationReview({doc,win,enabled=false}){
 const $=id=>doc.getElementById(id),panel=$('registrationReviewPanel'),open=$('registrationReviewOpen'),status=$('registrationReviewStatus'),rows=$('registrationReviewRows');
 if(!panel||!open||!status||!rows)return;
 let session=null,busy=false,epoch=0;
 const clear=()=>{epoch++;rows.replaceChildren();panel.hidden=true;const s=session;session=null;if(s)void s.authSdk.signOut(s.auth).catch(()=>{})};
 $('registrationReviewClose').onclick=clear;
 $('logout').addEventListener('click',clear);
 new MutationObserver(()=>{if($('adminArea').hidden)clear()}).observe($('adminArea'),{attributes:true,attributeFilter:['hidden']});
 const show=message=>{status.textContent=message};
 const refresh=async()=>{
  const selected=session,version=epoch;
  if(!selected||$('adminArea').hidden)return;
  const data=await loadApplications(selected);
  if(version!==epoch||session!==selected||$('adminArea').hidden)return;
  rows.replaceChildren();
  for(const item of data){
   const card=doc.createElement('article'),heading=doc.createElement('h3');heading.textContent=item.schoolName+' · '+item.iemisCode;card.append(heading);
   for(const [label,key] of [['District','district'],['Local Level','localLevel'],['Ward','ward'],['Head Teacher','headTeacher'],['Contact','contactPerson'],['Mobile','mobile'],['Email','email'],['Students','students'],['Staff','staff'],['Services','services'],['Notes','notes']]){
    const line=doc.createElement('p');line.textContent=label+': '+String(item[key]??'');card.append(line);
   }
   for(const [decision,label] of [['approved','Approve application'],['rejected','Reject application']]){
    const b=doc.createElement('button');b.type='button';b.textContent=label;b.onclick=async()=>{
     if(busy||session!==selected||version!==epoch||$('adminArea').hidden)return;
     if(!win.confirm(label+'? This does not create or activate a school.'))return;
     busy=true;try{await reviewApplication({...selected,id:item.id,decision});if(version===epoch)await refresh()}catch(e){if(version===epoch)show(e.message)}finally{busy=false}
    };card.append(b);
   }
   rows.append(card);
  }
  show(data.length?data.length+' pending applications (up to 30 at a time).':'Pending applications छैनन्।');
 };
 $('registrationReviewRefresh').onclick=async()=>{try{await refresh()}catch(e){show(e.message)}};
 open.onclick=async()=>{
  if($('adminArea').hidden||busy)return;
  panel.hidden=false;if(!enabled){show('सुरक्षित समीक्षा प्रणाली सक्रिय भएपछि आवेदन उपलब्ध हुनेछन्।');return}
  if(session){await refresh();return}
  busy=true;const version=++epoch;let pendingAuth=null,pendingSdk=null;try{
   const base='https://www.gstatic.com/firebasejs/11.10.0/';
   const [appSdk,authSdk,api]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
   const name='smss-v47-registration-review',app=appSdk.getApps().find(a=>a.name===name)??appSdk.initializeApp(DEMO_FIREBASE_CONFIG,name);
   if(app.options.projectId!=='smss-v47-demo')throw Error('Wrong review backend');
   const auth=authSdk.getAuth(app);pendingAuth=auth;pendingSdk=authSdk;await authSdk.setPersistence(auth,authSdk.inMemoryPersistence);
   await authSdk.signInWithPopup(auth,new authSdk.GoogleAuthProvider());
   if(version!==epoch||$('adminArea').hidden){await authSdk.signOut(auth);return}
   await requireReviewer(auth,authSdk);
   session={auth,authSdk,api,db:api.getFirestore(app)};pendingAuth=null;
   await refresh();
  }catch(e){if(version===epoch)show(e.message)}finally{if(pendingAuth&&pendingSdk)await pendingSdk.signOut(pendingAuth).catch(()=>{});busy=false}
 };
}
if(typeof document!=='undefined'&&typeof window!=='undefined')mountRegistrationReview({doc:document,win:window,enabled:PUBLIC_LOGIN_RELEASE.reviewReady===true});
