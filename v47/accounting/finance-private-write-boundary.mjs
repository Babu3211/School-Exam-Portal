// Private production finance write boundary. No runtime or environment bypass.
import {requirePrivateIdentityEnvironment} from './finance-private-identity-preflight.mjs';
const PROJECT='smss-exam-portal-v47';
const RELEASE_ENABLED=false;
const fail=()=>{throw Error('Private finance write refused');};
export function requirePrivateFinanceWriteRelease(env){
 if(!RELEASE_ENABLED)fail();
 requirePrivateIdentityEnvironment(env);
}
export async function verifyPrivateFinanceActor({auth,db,idToken,env}){
 requirePrivateIdentityEnvironment(env);
 if(auth?.app?.options?.projectId!==PROJECT||db?.projectId!==PROJECT||typeof idToken!=='string'||idToken.length>16384||!(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+$/).test(idToken))fail();
 const user=await auth.verifyIdToken(idToken,true);
 if(typeof user?.uid!=='string'||!(/^[A-Za-z0-9_-]{1,128}$/).test(user.uid)||user.sub!==user.uid||user.aud!==PROJECT||user.iss!=='https://securetoken.google.com/'+PROJECT||typeof user.firebase?.sign_in_provider!=='string'||!user.firebase.sign_in_provider||user.firebase.sign_in_provider==='anonymous'||user.firebase.tenant!==undefined)fail();
 return {uid:user.uid};
}
