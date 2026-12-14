// Run privately with short-lived tokens supplied through protected stdin.
import {readSync} from 'node:fs';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {requirePrivateIdentityEnvironment} from '../v47/accounting/finance-private-identity-preflight.mjs';
import {inspectFinanceBootstrap} from '../v47/accounting/finance-private-bootstrap-readiness.mjs';
let app,buf;
try{
 requirePrivateIdentityEnvironment(process.env);
 if(process.argv.length!==2||process.stdin.isTTY)throw Error('Private input required');
 buf=Buffer.alloc(65537);let n=0;
 while(n<buf.length){const count=readSync(0,buf,n,buf.length-n,null);if(!count)break;n+=count;}
 if(n>=buf.length)throw Error('Input limit');
 const input=JSON.parse(buf.subarray(0,n).toString('utf8'));buf.fill(0);
 app=initializeApp({projectId:'smss-exam-portal-v47',credential:applicationDefault()},'v47-private-finance-bootstrap-readiness');
 console.log(JSON.stringify(await inspectFinanceBootstrap({auth:getAuth(app),db:getFirestore(app),input,env:process.env})));
}catch{console.error('Private finance bootstrap readiness stopped; no writes or authorization.');process.exitCode=1;}
finally{buf?.fill(0);if(app)await deleteApp(app);}
