// Private authorized machine only. Read-only activation preflight, not a release.
import {readSync} from 'node:fs';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {requirePrivateIdentityEnvironment} from '../v47/accounting/finance-private-identity-preflight.mjs';
import {previewPrivateProductionSalaryActivation} from '../v47/accounting/finance-private-production-salary-activation-transaction.mjs';
let app,db,buf;
try{
 requirePrivateIdentityEnvironment(process.env);
 if(process.argv.length!==2||process.stdin.isTTY)throw Error('Private input required');
 buf=Buffer.alloc(32769);let n=0;
 while(n<buf.length){const count=readSync(0,buf,n,buf.length-n,null);if(!count)break;n+=count;}
 if(n>=buf.length)throw Error('Input limit');
 const input=JSON.parse(buf.subarray(0,n).toString('utf8'));buf.fill(0);
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).sort().join(',')!=='idToken,request')throw Error('Invalid input');
 app=initializeApp({projectId:'smss-exam-portal-v47',credential:applicationDefault()},'v47-private-salary-activation-preflight');
 db=getFirestore(app);
 console.log(JSON.stringify(await previewPrivateProductionSalaryActivation({auth:getAuth(app),db,idToken:input.idToken,request:input.request,env:process.env})));
}catch{console.error('Private salary activation preflight refused or unavailable; no activation authorized.');process.exitCode=1;}
finally{buf?.fill(0);if(db)await db.terminate();if(app)await deleteApp(app);}
