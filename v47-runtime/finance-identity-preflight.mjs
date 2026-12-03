// Explicit local invocation only; secrets through private stdin, never argv.
import {readSync} from 'node:fs';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {requirePrivateIdentityEnvironment,inspectPrivateFinanceIdentities} from '../v47/accounting/finance-private-identity-preflight.mjs';
let app;
try{
 requirePrivateIdentityEnvironment(process.env);
 if(process.argv.length!==2||process.stdin.isTTY)throw Error('Private input required');
 const buf=Buffer.alloc(65537);let n=0;
 while(n<buf.length){const r=readSync(0,buf,n,buf.length-n,null);if(!r)break;n+=r;}
 if(n>=buf.length)throw Error('Input limit');
 const input=JSON.parse(buf.subarray(0,n).toString('utf8'));buf.fill(0);
 app=initializeApp({projectId:'smss-exam-portal-v47',credential:applicationDefault()},'v47-private-finance-preflight');
 const result=await inspectPrivateFinanceIdentities({auth:getAuth(app),db:getFirestore(app),input,env:process.env});
 console.log(JSON.stringify(result));
}catch{console.error('Private finance identity check stopped; no write or authorization.');process.exitCode=1;}
finally{if(app)await deleteApp(app);}
