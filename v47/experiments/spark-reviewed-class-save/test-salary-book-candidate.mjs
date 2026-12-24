// Emulator only: V47 Salary Book Rules + client store (School Admin only, version CAS).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {accountsBookCandidateRules} from '../../diagnostics/accounts-book-candidate-rules.mjs';
import {emptyBook,cleanStaff,loadSalaryBook,saveSalaryBook,listSalaryYears,fiscalYearKey} from '../../salary-book-store.mjs';
import {calculateBook} from '../../salary-calc.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const rules=accountsBookCandidateRules();
assert.equal((await import('../../diagnostics/assessment-delete-candidate-rules.mjs')).assessmentDeleteCandidateRules(),readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8'),'canonical Rules must equal the candidate chain head');
const schoolId='300160003',other='300160004',fyKey=fiscalYearKey('२०८३/०८४');
assert.equal(fyKey,'2083-84');
const env=await initializeTestEnvironment({projectId:'demo-v47-salary-book',firestore:{rules}});
const ctx=uid=>env.authenticatedContext(uid).firestore();
const adminDb=ctx('admin'),admin2Db=ctx('admin2'),teacherDb=ctx('teacherA'),viewerDb=ctx('viewer'),otherAdminDb=ctx('otherAdmin'),publicDb=env.unauthenticatedContext().firestore();
const auth=uid=>({currentUser:{uid}});
const ref=(db,sid=schoolId,fy=fyKey)=>api.doc(db,'schools',sid,'salary_books',fy);
let stage='seed';
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  for(const sid of [schoolId,other])await api.setDoc(api.doc(db,'schools',sid),{id:sid,active:true});
  for(const [uid,role] of [['admin','school_admin'],['admin2','school_admin'],['teacherA','teacher'],['viewer','viewer']])
   await api.setDoc(api.doc(db,'schools',schoolId,'members',uid),{uid,schoolId,role,active:true});
  await api.setDoc(api.doc(db,'schools',other,'members','otherAdmin'),{uid:'otherAdmin',schoolId:other,role:'school_admin',active:true});
 });
 stage='Admin creates the book (version 1)';
 const book=emptyBook('२०८३/०८४');
 book.staff=[cleanStaff({name:'राम',scale:48058,gradeCount:2,gradeRate:1602,appType:'स्थायी',epfPercent:20}),cleanStaff({name:'सीता',gender:'महिला',scale:38203})];
 assert.equal((await loadSalaryBook({db:adminDb,api,schoolId,fyKey})).exists,false);
 const first=await saveSalaryBook({db:adminDb,api,auth:auth('admin'),schoolId,fyKey,book,expectedVersion:0});
 assert.equal(first.version,1);
 const loaded=await loadSalaryBook({db:adminDb,api,schoolId,fyKey});
 assert.equal(loaded.version,1);assert.equal(loaded.book.staff.length,2);
 assert.equal(calculateBook(loaded.book).totals.netPayable,calculateBook(book).totals.netPayable);
 assert.deepEqual(await listSalaryYears({db:adminDb,api,schoolId}),['2083-84']);
 console.log('PASS School Admin creates and reopens the salary book (1 read)');

 stage='Nobody else can read or write';
 for(const db of [teacherDb,viewerDb,otherAdminDb,publicDb])await assertFails(api.getDoc(ref(db)));
 await assertFails(api.getDocs(api.collection(teacherDb,'schools',schoolId,'salary_books')));
 const doc=(v,uid='admin',extra={})=>({schoolId,fiscalYear:fyKey,version:v,book:{settings:{},scales:{},staff:[],bank:{},school:{}},updatedBy:uid,updatedAt:api.serverTimestamp(),...extra});
 await assertFails(api.setDoc(ref(teacherDb),doc(2,'teacherA')));
 await assertFails(api.setDoc(ref(otherAdminDb),doc(2,'otherAdmin')));
 await assertFails(api.setDoc(ref(otherAdminDb,other),{...doc(1,'otherAdmin'),schoolId}));  // wrong school id
 await assertSucceeds(api.setDoc(ref(otherAdminDb,other),{...doc(1,'otherAdmin'),schoolId:other}));
 await assertFails(api.deleteDoc(ref(adminDb)));
 console.log('PASS Teacher, Viewer, other school and public are blocked; no delete');

 stage='Shape and version rules';
 await assertFails(api.setDoc(ref(adminDb),doc(1)));                       // must be version+1
 await assertFails(api.setDoc(ref(adminDb),doc(3)));
 await assertFails(api.setDoc(ref(adminDb),doc(2,'admin2')));              // updatedBy must be caller
 await assertFails(api.setDoc(ref(adminDb),{...doc(2),extra:1}));
 await assertFails(api.setDoc(ref(adminDb,schoolId,'2083-84'),{...doc(2),fiscalYear:'2084-85'}));
 await assertFails(api.setDoc(ref(adminDb,schoolId,'abc'),{...doc(1),fiscalYear:'abc'}));
 await assertFails(api.setDoc(ref(adminDb),doc(2,'admin',{book:{settings:{},scales:{},staff:Array(201).fill({}),bank:{},school:{}}})));
 await assertFails(api.setDoc(ref(adminDb),doc(2,'admin',{book:{settings:{},scales:{},staff:[],bank:{},school:{},hack:1}})));
 console.log('PASS version must increase by one; bounded shape');

 stage='Two Admins: the second stale Save is refused, nothing lost';
 const a=await loadSalaryBook({db:adminDb,api,schoolId,fyKey}),b=await loadSalaryBook({db:admin2Db,api,schoolId,fyKey});
 a.book.staff[0].advanceDed=1000;
 assert.equal((await saveSalaryBook({db:adminDb,api,auth:auth('admin'),schoolId,fyKey,book:a.book,expectedVersion:a.version})).version,2);
 b.book.staff[1].partialDays=15;
 await assert.rejects(saveSalaryBook({db:admin2Db,api,auth:auth('admin2'),schoolId,fyKey,book:b.book,expectedVersion:b.version}),e=>e.code==='smss/salary-book-conflict');
 const now=await loadSalaryBook({db:admin2Db,api,schoolId,fyKey});
 assert.equal(now.version,2);assert.equal(now.book.staff[0].advanceDed,1000);assert.equal(now.book.staff[1].partialDays,30);
 console.log('PASS concurrent Saves never overwrite silently');
 console.log('PASS V47 Salary Book Rules candidate');
}catch(e){console.error('FAILED stage:',stage);throw e}finally{await env.cleanup()}
