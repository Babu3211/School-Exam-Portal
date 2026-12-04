// Authenticated transaction adapter for local demo emulators only.
// No production HTTP endpoint, credentials, deployment or live writes.
import {commitFinanceEmulator,FINANCE_DEMO_PROJECT} from './finance-transaction-emulator.mjs';
export async function commitVerifiedFinanceEmulator({auth,db,idToken,request}){
 const user=await verifyFinanceEmulatorToken({auth,db,idToken});
 if(!request||typeof request!=='object'||Array.isArray(request)||Object.keys(request).some(k=>!['schoolId','fiscalYear','command'].includes(k)))throw Error('Invalid finance request');
 const c=request.command;
 if(!c||typeof c!=='object'||Array.isArray(c)||Object.keys(c).some(k=>!['action','recordId','expectedRevision','expectedYearRevision','source','reason'].includes(k)))throw Error('Invalid command');
 // Auth emulator issues unsigned tokens: the environment guard above must never
 // be relaxed for production. Token claims, not a submitted UID, determine actor.
 return commitFinanceEmulator({db,schoolId:request.schoolId,fiscalYear:request.fiscalYear,actorUid:user.uid,command:c});
}

export async function verifyFinanceEmulatorToken({auth,db,idToken}){
 if(process.env.GCLOUD_PROJECT!==FINANCE_DEMO_PROJECT||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099'||auth?.app?.options?.projectId!==FINANCE_DEMO_PROJECT||db?.projectId!==FINANCE_DEMO_PROJECT)throw Error('Local finance Auth and Firestore emulators required');
 if(typeof idToken!=='string'||!idToken||idToken.length>16384)throw Error('Login required');
 const user=await auth.verifyIdToken(idToken,true);
 if(user.aud!==FINANCE_DEMO_PROJECT||user.iss!=='https://securetoken.google.com/'+FINANCE_DEMO_PROJECT||typeof user.uid!=='string'||!user.uid)throw Error('Invalid identity');
 return user;
}
