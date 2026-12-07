import {createModuleActivityTracker} from './module-activity-tracker.mjs';
import {V47_FIREBASE_CONFIG} from './v47-firebase-config.mjs';
export const SCHOOL_APP_NAME='smss-v47-school-session';
const IDLE_LIMIT=60*60*1000;
const ACTIVITY_KEY='smss-v47-last-activity';
const TRUSTED_KEY='smss-v47-trusted-school-session';
let trackingInstalled=false,moduleActivity=null,schoolAuth=null,trustedMode=false;
function readTrusted(){
 try{
  const r=JSON.parse(localStorage.getItem(TRUSTED_KEY)||'null');
  return r&&typeof r.uid==='string'&&r.uid&&/^[0-9]{5,20}$/.test(r.schoolId)&&Number.isFinite(r.lastActivity)?r:null;
 }catch{return null}
}
function matchingTrusted(){const r=readTrusted();return r&&r.uid===schoolAuth?.currentUser?.uid?r:null}
function validActivity(value,now=Date.now()){return Number.isFinite(value)&&value>0&&value<=now+60000&&now-value<IDLE_LIMIT}
export function verifiedSchoolActivity(){
 if(trustedMode)return matchingTrusted()?.lastActivity??0;
 return Number(sessionStorage.getItem(ACTIVITY_KEY));
}
function writeActivity(now){
 if(trustedMode){
  const r=matchingTrusted();if(!r)return false;
  try{localStorage.setItem(TRUSTED_KEY,JSON.stringify({...r,lastActivity:now}))}catch{return false}
 }
 sessionStorage.setItem(ACTIVITY_KEY,String(now));return true;
}
export function clearTrustedSchoolSession(){
 const r=readTrusted();
 if(!r||!schoolAuth?.currentUser||r.uid===schoolAuth.currentUser.uid)try{localStorage.removeItem(TRUSTED_KEY)}catch{}
 sessionStorage.removeItem(ACTIVITY_KEY);
 // Keep trustedMode true until sign-out so missing local state fails closed.
}
export function trustedSchoolHint(){const r=matchingTrusted();return trustedMode&&r&&validActivity(r.lastActivity)?r.schoolId:null}
export async function useTrustedSchoolDevice(auth,authSdk,schoolId,enabled){
 // Call only after the dashboard has verified active school membership.
 if(auth!==schoolAuth||!auth.currentUser||!/^[0-9]{5,20}$/.test(schoolId))throw Error('Verified school session required');
 const uid=auth.currentUser.uid;
 clearTrustedSchoolSession();
 trustedMode=false;
 if(enabled){
  // Use Firebase's own local persistence, never store a password or custom token.
  await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
  if(auth.currentUser?.uid!==uid)throw Error('Login changed');
  localStorage.setItem(TRUSTED_KEY,JSON.stringify({uid,schoolId,lastActivity:Date.now()}));
  trustedMode=true;
 }else await authSdk.setPersistence(auth,authSdk.browserSessionPersistence);
}
export function bindVerifiedModuleActivity(member,isCurrent){
 if(!moduleActivity)return;
 try{moduleActivity.bind(member,isCurrent);void moduleActivity.note()}catch{}
}
export function touchSchoolActivity(){
 const previous=verifiedSchoolActivity(),now=Date.now();
 if(!validActivity(previous,now))return false;
 return writeActivity(now);
}
export function startVerifiedSchoolActivity(){
 if(!writeActivity(Date.now()))throw Error('School session unavailable');
}
export async function enforceSchoolIdle(auth,authSdk){
 if(auth.currentUser&&!validActivity(verifiedSchoolActivity())){
  clearTrustedSchoolSession();
  await authSdk.signOut(auth);
  return false;
 }
 return true;
}
export async function connectSchoolFirebase(){
 if(V47_FIREBASE_CONFIG.projectId!=='smss-exam-portal-v47')throw Error('V47 Firebase project required');
 const base='https://www.gstatic.com/firebasejs/11.10.0/';
 const [appSdk,authSdk,api]=await Promise.all([import(base+'firebase-app.js'),import(base+'firebase-auth.js'),import(base+'firebase-firestore.js')]);
 const app=appSdk.getApps().find(item=>item.name===SCHOOL_APP_NAME)??appSdk.initializeApp(V47_FIREBASE_CONFIG,SCHOOL_APP_NAME);
 if(app.options.projectId!=='smss-exam-portal-v47')throw Error('Unexpected Firebase project');
 const auth=authSdk.getAuth(app);
 schoolAuth=auth;
 await auth.authStateReady();
 const trusted=matchingTrusted();
 trustedMode=!!trusted;
 if(trustedMode){
  if(await enforceSchoolIdle(auth,authSdk)){
   await authSdk.setPersistence(auth,authSdk.browserLocalPersistence);
   sessionStorage.setItem(ACTIVITY_KEY,String(trusted.lastActivity));
  }else trustedMode=false;
 }else{
  await enforceSchoolIdle(auth,authSdk);
  await authSdk.setPersistence(auth,authSdk.browserSessionPersistence);
 }
 let previousUid=auth.currentUser?.uid;
 authSdk.onAuthStateChanged(auth,user=>{
  if(previousUid&&user?.uid!==previousUid){
   if(readTrusted()?.uid===previousUid)try{localStorage.removeItem(TRUSTED_KEY)}catch{}
   sessionStorage.removeItem(ACTIVITY_KEY);trustedMode=false;
  }
  previousUid=user?.uid;
 });
 const db=api.getFirestore(app);
 if(!moduleActivity)moduleActivity=createModuleActivityTracker({db,api,auth,storage:sessionStorage,visible:()=>!document.hidden});
 if(!trackingInstalled){
  trackingInstalled=true;
  for(const eventName of ['pointerdown','keydown'])document.addEventListener(eventName,()=>{
   if(!auth.currentUser)return;
   if(!touchSchoolActivity())void enforceSchoolIdle(auth,authSdk);
   else void moduleActivity?.note();
  },{capture:true,passive:true});
  document.addEventListener('visibilitychange',()=>{if(!document.hidden)void enforceSchoolIdle(auth,authSdk)});
  setInterval(()=>{void enforceSchoolIdle(auth,authSdk)},30*1000);
 }
 return {auth,authSdk,db,api};
}
