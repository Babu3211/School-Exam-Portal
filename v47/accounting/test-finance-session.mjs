import {verifyFinanceSession,financeCapabilities} from './finance-session.mjs';
async function test(verify,caps){
 let n=0;const ok=x=>{if(!x)throw Error('assertion '+(n+1));n++},reject=async f=>{let b=false;try{await f()}catch{b=true}ok(b)};
 const schoolId='300160003',uid='finance-user',grant={schoolId,uid,role:'accountant',active:true};
 const base={schoolId,uid,currentUid:()=>uid,readGrant:async path=>{if(path!=='schools/'+schoolId+'/accounting_members/'+uid)throw Error('wrong path');return grant;}};
 const s=await verify(base);ok(s.role==='accountant');ok(Object.isFrozen(s));ok(caps(s).prepare);ok(!caps(s).review);ok(!caps(s).write);ok(!caps(s).post);
 for(const role of ['approver','auditor']){const x=await verify({...base,readGrant:async()=>({...grant,role})});ok(caps(x).read);ok(caps(x)[role==='approver'?'review':'audit']);ok(!caps(x).prepare);}
 for(const g of [null,{...grant,active:false},{...grant,uid:'other-user'},{...grant,schoolId:'300160004'},{...grant,role:'school_admin'},{...grant,role:'teacher'},{...grant,role:'viewer'}])await reject(()=>verify({...base,readGrant:async()=>g}));
 await reject(()=>verify({...base,schoolId:'invalid'}));await reject(()=>verify({...base,currentUid:()=>null}));
 let current=uid;await reject(()=>verify({...base,currentUid:()=>current,readGrant:async()=>{current='other-user';return grant;}}));
 ok(!caps({role:'accountant'}).read);ok(!caps(null).read);
 return n;
}
console.log('PASS '+await test(verifyFinanceSession,financeCapabilities)+' finance identity assertions');
