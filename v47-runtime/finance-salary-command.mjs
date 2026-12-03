// Explicit private local operator. Never invoke with real data in CI.
import {readSync} from 'node:fs';
import {initializeApp,applicationDefault,deleteApp} from 'firebase-admin/app';
import {getAuth} from 'firebase-admin/auth';
import {getFirestore} from 'firebase-admin/firestore';
import {requirePrivateFinanceWriteRelease} from '../v47/accounting/finance-private-write-boundary.mjs';
import {validatePrivateSalaryCommand,runPrivateSalaryCommand} from '../v47/accounting/finance-private-salary-command.mjs';
let app,buf,db;
try{
 // Refuse before reading private input or initializing credentials.
 requirePrivateFinanceWriteRelease(process.env);
 if(process.argv.length!==2||process.stdin.isTTY)throw Error('Private input required');
 buf=Buffer.alloc(98305);let n=0;
 while(n<buf.length){const count=readSync(0,buf,n,buf.length-n,null);if(!count)break;n+=count;}
 if(n>=buf.length)throw Error('Input limit');
 const input=validatePrivateSalaryCommand(JSON.parse(buf.subarray(0,n).toString('utf8')));buf.fill(0);
 app=initializeApp({projectId:'smss-exam-portal-v47',credential:applicationDefault()},'v47-private-salary-command');
 db=getFirestore(app);
 console.log(JSON.stringify(await runPrivateSalaryCommand({auth:getAuth(app),db,input,env:process.env})));
}catch{console.error('Private salary command stopped; verify receipt privately before any retry.');process.exitCode=1;}
finally{buf?.fill(0);if(db)await db.terminate();if(app)await deleteApp(app);}
