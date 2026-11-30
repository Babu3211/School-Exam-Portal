import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {once} from 'node:events';
import {createFinanceEmulatorHttpHandler,FINANCE_TEST_ROUTE} from './finance-http-emulator.mjs';
import {createRequire} from 'node:module';
import {initializeApp as initClient,deleteApp as deleteClient} from 'firebase/app';
import {getAuth as clientAuth,connectAuthEmulator,signInWithEmailAndPassword,signOut} from 'firebase/auth';
import {commitVerifiedFinanceEmulator} from './finance-auth-transaction-emulator.mjs';
import {FINANCE_DEMO_PROJECT as projectId} from './finance-transaction-emulator.mjs';
import {financeStoragePaths} from './finance-storage-plan.mjs';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081'||process.env.FIREBASE_AUTH_EMULATOR_HOST!=='127.0.0.1:9099')throw Error('Local Auth and Firestore emulators required');
const requireV47=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
const {initializeApp,deleteApp}=requireV47('firebase-admin/app'),{getAuth}=requireV47('firebase-admin/auth'),{getFirestore}=requireV47('firebase-admin/firestore');
const admin=initializeApp({projectId},'finance-auth-e2e'),auth=getAuth(admin),db=getFirestore(admin);
const schoolId='000000021',fiscalYear='2083/84',scope={schoolId,fiscalYear},p=financeStoragePaths(schoolId,fiscalYear);
const otherId='000000022',other=financeStoragePaths(otherId,fiscalYear);
const clientApps=[],password='Synthetic-only-123!';
let n=0;const ok=x=>{assert.ok(x);n++},reject=async f=>{await assert.rejects(f);n++};
const put=(path,data)=>db.doc(path).set(data),get=async path=>(await db.doc(path).get()).data();
async function login(uid,role,sid=schoolId){
 const email=uid+'@example.test';
 await auth.createUser({uid,email,password});
 if(role)await put(financeStoragePaths(sid,fiscalYear).grants+'/'+uid,{schoolId:sid,uid,role,active:true});
 const app=initClient({projectId,apiKey:'demo-key',authDomain:projectId+'.firebaseapp.com'},uid);clientApps.push(app);
 const a=clientAuth(app);connectAuthEmulator(a,'http://127.0.0.1:9099',{disableWarnings:true});
 const cred=await signInWithEmailAndPassword(a,email,password);
 return {a,token:await cred.user.getIdToken()};
}
const accounts=sid=>[['bank','bank'],['grant','income']].map(([id,type])=>({schoolId:sid,id,name:id,type,active:true}));
const year=sid=>({schoolId:sid,fiscalYear,status:'open',mode:'sandbox',revision:0,recordCount:0,asOf:'2083-04-30',accounts:accounts(sid),parties:[],budgets:[],opening:[]});
const source={type:'transaction',data:{...scope,id:'v1',date:'2083-04-01',kind:'income',reference:'r1',description:'नमुना',amount:'5000',cashAccountId:'bank',otherAccountId:'grant'}};
const request={...scope,command:{action:'create',recordId:'v1',expectedRevision:0,expectedYearRevision:0,source}};
const call=(idToken,req=request)=>commitVerifiedFinanceEmulator({auth,db,idToken,request:req});
try{
 await Promise.all([put(p.school,{id:schoolId,active:true}),put(p.year,year(schoolId)),put(other.school,{id:otherId,active:true}),put(other.year,year(otherId))]);
 const maker=await login('auth-maker','accountant'),head=await login('auth-head','approver'),auditor=await login('auth-audit','auditor'),outsider=await login('auth-outsider','accountant',otherId),ungranted=await login('auth-ungranted',null);
 await reject(()=>call(''));await reject(()=>call('invalid-token'));
 await reject(()=>call(maker.token,{...request,actorUid:'auth-head'}));
 await reject(()=>call(maker.token,{...request,command:{...request.command,actorUid:'auth-head'}}));
 await reject(()=>call(outsider.token));await reject(()=>call(ungranted.token));await reject(()=>call(auditor.token));await reject(()=>call(head.token));
 ok((await get(p.year)).revision===0);
 const a=await call(maker.token);ok(a.record.createdBy==='auth-maker');ok(a.record.status==='draft');ok((await get(p.audit+'/v1-r1')).actorUid==='auth-maker');
 const submit={...scope,command:{action:'submit',recordId:'v1',expectedRevision:1,expectedYearRevision:1}};
 await call(maker.token,submit);
 const approve={...scope,command:{action:'approve',recordId:'v1',expectedRevision:2,expectedYearRevision:2}};
 await reject(()=>call(maker.token,approve));
 await reject(()=>call(auditor.token,approve));
 const b=await call(head.token,approve);ok(b.record.status==='approved');ok(b.approvedProjection.summary.incomePaisa===500000);ok((await get(p.audit+'/v1-r3')).actorUid==='auth-head');
 const newRequest={...request,command:{...request.command,recordId:'v2',expectedYearRevision:3,source:{...source,data:{...source.data,id:'v2',reference:'r2'}}}};
 await put(p.grants+'/auth-maker',{schoolId,uid:'auth-maker',role:'accountant',active:false});await reject(()=>call(maker.token,newRequest));
 await put(p.grants+'/auth-maker',{schoolId,uid:'auth-maker',role:'accountant',active:true});
 await auth.updateUser('auth-maker',{disabled:true});await reject(()=>call(maker.token,newRequest));
 ok((await get(p.year)).revision===3);ok((await get(other.year)).revision===0);
 console.log('PASS '+n+' authenticated finance emulator assertions');
 const fresh=await login('auth-http-maker','accountant');
 const handler=createFinanceEmulatorHttpHandler({auth,db}),server=createServer(handler);
 server.listen(0,'127.0.0.1');await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 let httpChecks=0;const check=x=>{assert.ok(x);httpChecks++};
 async function send({token=fresh.token,method='POST',contentType='application/json',body=JSON.stringify(newRequest),path=FINANCE_TEST_ROUTE,foreignOrigin}={}){
  const headers={'Content-Type':contentType};if(token)headers.Authorization='Bearer '+token;if(foreignOrigin)headers.Origin=foreignOrigin;
  const res=await fetch(origin+path,{method,headers,...(method==='POST'?{body}:{})});
  return {status:res.status,body:await res.json(),cache:res.headers.get('cache-control')};
 }
 try{
  check((await send({token:''})).status===401);
  check((await send({token:'bad'})).status===403);
  check((await send({method:'GET'})).status===405);
  check((await send({contentType:'text/plain'})).status===415);
  check((await send({body:'{broken'})).status===400);
  check((await send({body:'x'.repeat(33000)})).status===413);
  check((await send({foreignOrigin:'https://example.test'})).status===403);
  check((await send({path:'/api/v47/accounting/transaction'})).status===404);
  check((await send({token:outsider.token})).status===403);
  check((await send({body:JSON.stringify({...newRequest,actorUid:'auth-head'})})).status===403);
  check((await get(p.year)).revision===3);
  const response=await send();check(response.status===200);check(response.cache==='no-store');check(response.body.recordId==='v2');check(response.body.status==='draft');check(response.body.yearRevision===4);check(response.body.postingAuthorized===false);check(!('approvedProjection' in response.body));check((await get(p.records+'/v2')).createdBy==='auth-http-maker');
  check((await send()).status===403);check((await get(p.year)).revision===4);check((await get(other.year)).revision===0);
  await put(p.grants+'/auth-http-maker',{schoolId,uid:'auth-http-maker',role:'accountant',active:false});check((await send({body:JSON.stringify({...newRequest,command:{...newRequest.command,expectedYearRevision:4,recordId:'v3',source:{...source,data:{...source.data,id:'v3',reference:'r3'}}}})})).status===403);
  check((await get(p.year)).revision===4);
  console.log('PASS '+httpChecks+' authenticated loopback finance HTTP assertions');
 }finally{await new Promise(resolve=>server.close(resolve));}

}finally{for(const app of clientApps){await signOut(clientAuth(app));await deleteClient(app)}await db.terminate();await deleteApp(admin);}
