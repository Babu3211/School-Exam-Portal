// V47 native registration application. No password, financial or pupil records.
// Registration is a request, not account or school creation. Google verification
// and create-only intake rules must be enabled before public submission.
import {DEMO_FIREBASE_CONFIG} from './native-demo-public-config.mjs';
const fields={schoolName:160,iemisCode:20,district:80,localLevel:100,ward:3,headTeacher:120,contactPerson:120,mobile:20,email:254,students:6,staff:6,services:250,notes:500};
export function validateSchoolApplication(input){
 const data=Object.fromEntries(Object.entries(fields).map(([k,max])=>{
  const v=String(input[k]??'').trim();if(v.length>max)throw Error('Invalid '+k);return [k,v];
 }));
 for(const k of ['schoolName','iemisCode','district','localLevel','ward','headTeacher','contactPerson','mobile','email'])if(!data[k])throw Error('आवश्यक विवरण पूरा गर्नुहोस्।');
 if(data.schoolName.length<3)throw Error('विद्यालयको पूरा नाम राख्नुहोस्।');
 if(!/^\d{5,20}$/.test(data.iemisCode)||data.iemisCode==='999999999')throw Error('मान्य विद्यालय IEMIS कोड राख्नुहोस्।');
 if(!/^\d{1,3}$/.test(data.ward)||Number(data.ward)<1)throw Error('मान्य वडा नं. राख्नुहोस्।');
 if(!/^\+?[0-9 ()-]{7,20}$/.test(data.mobile)||data.mobile.replace(/\D/g,'').length<7)throw Error('मान्य मोबाइल नं. राख्नुहोस्।');
 if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))throw Error('मान्य Email राख्नुहोस्।');
 for(const k of ['students','staff'])if(data[k]&&!/^\d{1,6}$/.test(data[k]))throw Error('संख्या मात्र राख्नुहोस्।');
 return Object.freeze(data);
}
export async function submitSchoolApplication({input,connect}){
 const data=validateSchoolApplication(input);
 const {auth,authSdk,db,api}=await connect();
 if(auth.app.options.projectId!==DEMO_FIREBASE_CONFIG.projectId||db.app.options.projectId!==DEMO_FIREBASE_CONFIG.projectId)throw Error('Wrong registration backend');
 try{
  const result=await authSdk.signInWithPopup(auth,new authSdk.GoogleAuthProvider());
  const user=result.user;
  if(!user?.emailVerified||user.email?.toLowerCase()!==data.email.toLowerCase())throw Error('फाराममा राखेको Email कै Google Account प्रमाणित गर्नुहोस्।');
  const doc=api.doc(db,'school_registration_requests',user.uid);
  await api.setDoc(doc,{...data,email:user.email,applicantUid:user.uid,status:'pending',submittedAt:api.serverTimestamp()});
  return 'आवेदन सुरक्षित भयो। समीक्षा र स्वीकृतिपछि जानकारी दिइनेछ।';
 }finally{await authSdk.signOut(auth).catch(()=>{})}
}
async function connectRegistration(){
 const base='https://www.gstatic.com/firebasejs/11.10.0/';
 const [appSdk,authSdk,api]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 const name='smss-v47-registration-intake';
 const app=appSdk.getApps().find(a=>a.name===name)??appSdk.initializeApp(DEMO_FIREBASE_CONFIG,name);
 const auth=authSdk.getAuth(app);await authSdk.setPersistence(auth,authSdk.inMemoryPersistence);await auth.authStateReady();
 return {auth,authSdk,db:api.getFirestore(app),api};
}
export function mountRegistration({doc,enabled=false}){
 const form=doc.getElementById('schoolRegistrationForm'),status=doc.getElementById('registrationStatus'),submit=doc.getElementById('registrationSubmit');
 if(!form||!status||!submit)return;
 submit.disabled=!enabled;
 if(!enabled)status.textContent='विद्यालय दर्ता फाराम तयार छ। सुरक्षित आवेदन प्रणाली सक्रिय भएपछि मात्र पठाउन मिल्नेछ।';
 let busy=false;
 form.addEventListener('submit',async e=>{
  e.preventDefault();if(busy||!enabled)return;
  busy=true;submit.disabled=true;
  try{
   const input=Object.fromEntries(new FormData(form));
   status.textContent='Email प्रमाणित गरेर आवेदन पठाउँदैछ…';
   status.textContent=await submitSchoolApplication({input,connect:connectRegistration});
   form.reset();
  }catch(e){status.textContent=e.code==='permission-denied'?'आवेदन पठाउन सकिएन। पहिले आवेदन दिएको भए पुनः दर्ता आवश्यक छैन।':String(e.message??'आवेदन असफल।')}
  finally{busy=false;submit.disabled=false}
 });
}
