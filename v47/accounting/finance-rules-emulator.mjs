import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertSucceeds,assertFails} from '@firebase/rules-unit-testing';
import {doc,collection,getDoc,getDocs,setDoc,updateDoc,deleteDoc} from 'firebase/firestore';
// Only execute against an explicit demo emulator project. Never use live Firebase.
const projectId='demo-smss-v47-accounting';
if(process.env.GCLOUD_PROJECT!==projectId||process.env.FIRESTORE_EMULATOR_HOST!=='127.0.0.1:8081')throw Error('Local accounting emulator required');
const base=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8'),fragment=readFileSync(new URL('./finance-access-rules.fragment',import.meta.url),'utf8');
const anchor='    match /schools/{sid} {';
assert.equal(base.split(anchor).length,2);
const rules=base.replace(anchor,anchor+'\n'+fragment);
const env=await initializeTestEnvironment({projectId,firestore:{host:'127.0.0.1',port:8081,rules}});
const a='000000001',b='000000002',inactive='000000003';
const grant=(sid,uid,role,active=true)=>({schoolId:sid,uid,role,active});
const gp=(sid,uid)=>'schools/'+sid+'/accounting_members/'+uid;
const yp=sid=>'schools/'+sid+'/accounting_years/2083-84';
const db=uid=>env.authenticatedContext(uid).firestore();
const payrollRoot=yp(a)+'/auxiliary/payroll';
const privateFundCollections=['fund_identifiers','fund_identifier_refs','fund_identifier_audit'];
let n=0;const yes=async p=>{await assertSucceeds(p);n++},no=async p=>{await assertFails(p);n++};
try{
 await env.withSecurityRulesDisabled(async ctx=>{
  const d=ctx.firestore();
  const seed={
   ['schools/'+a]:{id:a,active:true},['schools/'+b]:{id:b,active:true},['schools/'+inactive]:{id:inactive,active:false},
   [gp(a,'maker-1')]:grant(a,'maker-1','accountant'),
   [gp(a,'head-1')]:grant(a,'head-1','approver'),
   [gp(a,'audit-1')]:grant(a,'audit-1','auditor'),
   [gp(a,'inactive-1')]:grant(a,'inactive-1','accountant',false),
   [gp(a,'wrong-role')]:grant(a,'wrong-role','teacher'),
   [gp(a,'wrong-scope')]:grant(b,'wrong-scope','accountant'),
   [gp(a,'wrong-uid')]:grant(a,'someone-else','accountant'),
   [gp(a,'extra-field')]:{...grant(a,'extra-field','accountant'),extra:true},
   [gp(b,'other-maker')]:grant(b,'other-maker','accountant'),
   [gp(inactive,'inactive-school')]:grant(inactive,'inactive-school','accountant'),
   ['schools/'+a+'/members/admin-1']:grant(a,'admin-1','school_admin'),
   ['schools/'+a+'/members/teacher-1']:grant(a,'teacher-1','teacher'),
   ['schools/'+a+'/members/viewer-1']:grant(a,'viewer-1','viewer'),
   ['schools/'+a+'/classes/1']:{schoolId:a,id:'1'},
   ['v47_super_admins/super-1']:{active:true},
   [yp(a)]:{schoolId:a,mode:'sandbox'},[yp(a)+'/records/r1']:{schoolId:a,amountPaisa:100},
   [yp(a)+'/audit/a1']:{schoolId:a},[yp(a)+'/references/ref-r1']:{schoolId:a},
   [yp(a)+'/private_operator_receipts/r1-r2']:{schoolId:a,syntheticOnly:true,postingAuthorized:false},
   [yp(a)+'/payroll_posting_rehearsal/state']:{schoolId:a,syntheticOnly:true,postingAuthorized:false},
   [yp(a)+'/payroll_posting_receipts/r1']:{schoolId:a,syntheticOnly:true,postingAuthorized:false},
   ['schools/'+a+'/accounting_audit/a1']:{schoolId:a},
   [payrollRoot]:{schoolId:a,module:'payroll'},
   [payrollRoot+'/fund_identifiers/synthetic-record']:{schoolId:a,number:'012345678',status:'approved'},
   [payrollRoot+'/fund_identifier_refs/synthetic-record']:{schoolId:a,staffId:'synthetic-staff'},
   [payrollRoot+'/fund_identifier_audit/synthetic-record']:{schoolId:a,action:'approve'}
  };
  for(const [path,value] of Object.entries(seed))await setDoc(doc(d,path),value);
 });
 for(const uid of ['maker-1','head-1','audit-1'])await yes(getDoc(doc(db(uid),gp(a,uid))));
 await yes(getDoc(doc(db('other-maker'),gp(b,'other-maker'))));
 for(const uid of ['inactive-1','wrong-role','wrong-scope','wrong-uid','extra-field','missing-user'])await no(getDoc(doc(db(uid),gp(a,uid))));
 await no(getDoc(doc(db('inactive-school'),gp(inactive,'inactive-school'))));
 await no(getDoc(doc(env.unauthenticatedContext().firestore(),gp(a,'maker-1'))));
 for(const uid of ['head-1','admin-1','teacher-1','viewer-1','super-1','other-maker'])await no(getDoc(doc(db(uid),gp(a,'maker-1'))));
 await no(getDoc(doc(db('maker-1'),gp(b,'other-maker'))));
 for(const uid of ['maker-1','head-1','audit-1','admin-1','super-1']){
  const d=db(uid);
  await no(getDocs(collection(d,'schools/'+a+'/accounting_members')));
  await no(setDoc(doc(d,gp(a,uid+'-new')),grant(a,uid+'-new','accountant')));
  await no(updateDoc(doc(d,gp(a,'maker-1')),{role:'approver'}));
  await no(deleteDoc(doc(d,gp(a,'maker-1'))));
  for(const path of [yp(a),yp(a)+'/records/r1',yp(a)+'/audit/a1',yp(a)+'/references/ref-r1','schools/'+a+'/accounting_audit/a1']){
   await no(getDoc(doc(d,path)));await no(updateDoc(doc(d,path),{tampered:true}));await no(deleteDoc(doc(d,path)));
  }
  await no(setDoc(doc(d,yp(a)+'/records/new'),{schoolId:a}));
  await no(getDocs(collection(d,yp(a)+'/records')));
 }
 // Nested sensitive identifiers cannot be accessed by any browser identity,
 // including same-school finance users or academic/super administrators.
 for(const uid of ['maker-1','head-1','audit-1','admin-1','teacher-1','viewer-1','super-1','other-maker','inactive-1','missing-user',null]){
  const d=uid===null?env.unauthenticatedContext().firestore():db(uid);
  await no(getDoc(doc(d,payrollRoot)));
  for(const [collectionName,docId] of [['payroll_posting_rehearsal','state'],['payroll_posting_receipts','r1']]){const q=yp(a)+'/'+collectionName;await no(getDoc(doc(d,q+'/'+docId)));await no(getDocs(collection(d,q)));await no(setDoc(doc(d,q+'/new'),{schoolId:a}));await no(updateDoc(doc(d,q+'/'+docId),{tampered:true}));await no(deleteDoc(doc(d,q+'/'+docId)));}
  const receiptRoot=yp(a)+'/private_operator_receipts';
  await no(getDoc(doc(d,receiptRoot+'/r1-r2')));await no(getDocs(collection(d,receiptRoot)));await no(setDoc(doc(d,receiptRoot+'/new'),{schoolId:a}));await no(updateDoc(doc(d,receiptRoot+'/r1-r2'),{tampered:true}));await no(deleteDoc(doc(d,receiptRoot+'/r1-r2')));
  for(const name of privateFundCollections){const p=payrollRoot+'/'+name;
   await no(getDoc(doc(d,p+'/synthetic-record')));await no(getDocs(collection(d,p)));
   await no(setDoc(doc(d,p+'/new'),{schoolId:a,number:'012345678'}));
   await no(updateDoc(doc(d,p+'/synthetic-record'),{tampered:true}));await no(deleteDoc(doc(d,p+'/synthetic-record')));
  }
 }
 // Finance-only identities do not become academic members.
 for(const uid of ['maker-1','head-1','audit-1']){
  await no(getDoc(doc(db(uid),'schools/'+a+'/classes/1')));
  await no(setDoc(doc(db(uid),'schools/'+a+'/classes/2'),{schoolId:a}));
 }
 for(const uid of ['admin-1','teacher-1','viewer-1','super-1'])await yes(getDoc(doc(db(uid),'schools/'+a+'/classes/1')));
 await env.withSecurityRulesDisabled(async ctx=>updateDoc(doc(ctx.firestore(),gp(a,'maker-1')),{active:false}));
 await no(getDoc(doc(db('maker-1'),gp(a,'maker-1'))));
 console.log('PASS '+n+' Firebase emulator finance grant and locked-record assertions');
}finally{await env.cleanup();}
