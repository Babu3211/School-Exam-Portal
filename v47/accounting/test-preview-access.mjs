import {checkAccountingAccess,createPreviewVerificationGate} from './preview-access.mjs';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
function test(fn){let n=0;const ok=x=>{if(!x)throw Error("assertion");n++},reject=f=>{let b=false;try{f()}catch{b=true}ok(b)};
const base={requestedSchool:"300160003",selectedSchool:"300160003",uid:"test-admin",currentUid:"test-admin",session:{schoolId:"300160003",uid:"test-admin",role:"school_admin",authorization:"firestore-verified-read"}};
ok(fn(base));for(const role of ["teacher","viewer","accountant","super_admin"])reject(()=>fn({...base,session:{...base.session,role}}));reject(()=>fn({...base,session:null}));reject(()=>fn({...base,selectedSchool:"300160004"}));reject(()=>fn({...base,currentUid:"other"}));reject(()=>fn({...base,session:{...base.session,schoolId:"300160004"}}));reject(()=>fn({...base,session:{...base.session,uid:"other"}}));reject(()=>fn({...base,session:{...base.session,authorization:"unverified"}}));reject(()=>fn({...base,requestedSchool:null}));return n;}
console.log('PASS '+test(checkAccountingAccess)+' preview access assertions');

let calls=0,release;
let hold=new Promise(resolve=>{release=resolve});
const verify=createPreviewVerificationGate(async()=>{calls++;return hold});
const first=verify(),second=verify(),third=verify();
assert.equal(first,second);assert.equal(second,third);
await Promise.resolve();assert.equal(calls,1);
release(true);assert.deepEqual(await Promise.all([first,second,third]),[true,true,true]);
hold=Promise.resolve(false);assert.equal(await verify(),false);assert.equal(calls,2);
let fails=true;
const retry=createPreviewVerificationGate(()=>{if(fails)throw Error('Denied');return true});
await assert.rejects(retry(),/Denied/);fails=false;assert.equal(await retry(),true);
assert.throws(()=>createPreviewVerificationGate(null),/verifier/);
const gate=readFileSync(new URL('./dashboard-gate.mjs',import.meta.url),'utf8');
assert.match(gate,/verifySchoolSession\(/);
assert.match(gate,/getDocFromServer/);
assert.match(gate,/if\(!await verify\(\)\)throw Error\('School session no longer valid'\)/);
assert.match(gate,/\|\|!await verify\(\)\)throw Error\('School session changed'\)/);
assert.match(gate,/if\(!allowed\|\|closed\|\|auth\?\.currentUser\?\.uid!==actor\|\|sessionStorage\.getItem\(key\)!==requestedSchool\)/);
assert.match(gate,/onAuthStateChanged/);
assert.match(gate,/setInterval\(\(\)=>\{if\(!document.hidden\)void verify\(\);\},300000\)/);
console.log('PASS preview single-flight verification: concurrent requests share one fresh server check, no permission cache, denial and retry preserved');
