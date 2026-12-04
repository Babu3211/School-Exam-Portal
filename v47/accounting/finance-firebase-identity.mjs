import {V47_FIREBASE_CONFIG} from '../v47-firebase-config.mjs';
import {verifyFinanceSession} from './finance-session.mjs';
// Separate named Firebase Auth instance; does not replace the school/teacher session.
// No account creation, grants, financial reads/writes or role changes here.
export async function connectFinanceIdentity(){
 if(V47_FIREBASE_CONFIG.projectId!=='smss-exam-portal-v47')throw Error('V47 project required');
 const base='https://www.gstatic.com/firebasejs/11.10.0/';
 const [appSdk,authSdk,api]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 const name='smss-v47-finance-identity';
 const app=appSdk.getApps().find(a=>a.name===name)??appSdk.initializeApp(V47_FIREBASE_CONFIG,name);
 if(app.options.projectId!=='smss-exam-portal-v47')throw Error('Unexpected Firebase project');
 const auth=authSdk.getAuth(app);await authSdk.setPersistence(auth,authSdk.inMemoryPersistence);await auth.authStateReady();
 const db=api.getFirestore(app);
 let epoch=0,verified=null,lastActivity=0;
 const logout=async()=>{epoch++;verified=null;lastActivity=0;await authSdk.signOut(auth);};
 const verify=async schoolId=>{
  const request=epoch,uid=auth.currentUser?.uid;
  const result=await verifyFinanceSession({schoolId,uid,currentUid:()=>auth.currentUser?.uid,readGrant:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null;}});
  if(request!==epoch||auth.currentUser?.uid!==uid)throw Error('Login changed');
  return result;
 };
 async function login({schoolId,email,password}){
  if(!/^\d{9}$/.test(schoolId)||typeof email!=='string'||typeof password!=='string'||!email.trim()||!password)throw Error('विद्यालय ID, Email र Password लेख्नुहोस्।');
  await logout();const request=epoch;
  try{
   await authSdk.signInWithEmailAndPassword(auth,email.trim(),password);
   if(request!==epoch)throw Error('Login changed');
   const s=await verify(schoolId);
   if(request!==epoch)throw Error('Login changed');
   verified=s;lastActivity=Date.now();return s;
  }catch(e){await logout();throw e;}
 }
 async function reverify(){
  if(!verified||Date.now()-lastActivity>=3600000){await logout();throw Error('Login session expired');}
  const s=await verify(verified.schoolId);
  if(!verified||s.uid!==verified.uid||s.role!==verified.role){await logout();throw Error('Finance role changed');}
  return s;
 }
 const touch=()=>{if(verified&&Date.now()-lastActivity<3600000)lastActivity=Date.now();};
 async function verifiedToken(){
  const s=await reverify(),request=epoch,user=auth.currentUser;
  const token=await user.getIdToken();
  if(request!==epoch||!verified||verified.uid!==s.uid||auth.currentUser?.uid!==s.uid)throw Error('Login changed');
  return token;
 }
 return {login,logout,reverify,verifiedToken,touch,isExpired:()=>!verified||Date.now()-lastActivity>=3600000,observe:fn=>authSdk.onAuthStateChanged(auth,user=>{if(!user){verified=null;lastActivity=0;fn(null);}})};
}
