// Authorized private operator only. Never invoke with real credentials in CI.
import {readSync} from 'node:fs';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {requirePrivateIdentityEnvironment} from '../v47/accounting/finance-private-identity-preflight.mjs';
import {inspectFinanceReleaseReadiness} from '../v47/accounting/finance-private-release-readiness.mjs';
let app,db,buf;
try{
 requirePrivateIdentityEnvironment(process.env);
 if(process.argv.length!==2||process.stdin.isTTY)throw Error('Private stdin required');
 buf=Buffer.alloc(327681);let n=0;
 while(n<buf.length){const count=readSync(0,buf,n,buf.length-n,null);if(!count)break;n+=count;}
 if(n>=buf.length)throw Error('Input limit');
 const input=JSON.parse(buf.subarray(0,n).toString('utf8'));buf.fill(0);
 app=initializeApp({projectId:'smss-exam-portal-v47',credential:applicationDefault()},'v47-private-finance-release-readiness');
 db=getFirestore(app);
 const result=await inspectFinanceReleaseReadiness({auth:getAuth(app),db,input,env:process.env,now:new Date().toISOString()});
 console.log(JSON.stringify(result));
 process.exitCode=result.preflightChecksPassed?0:2;
}catch{console.error('Private finance release preflight stopped; no writes or authorization.');process.exitCode=1;}
finally{buf?.fill(0);if(db)await db.terminate();if(app)await deleteApp(app);}
