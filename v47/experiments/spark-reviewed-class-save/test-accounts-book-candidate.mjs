// Emulator only: V47 school accounts Rules + store (School Admin only, closed months locked).
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails,assertSucceeds} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {accountsBookCandidateRules} from '../../diagnostics/accounts-book-candidate-rules.mjs';
import {emptyAccountBook,saveAccountSettings,loadAccountYear,addVoucher,editVoucher,cancelVoucher,setCleared,listAccountYears,loadStock,updateStock,addStockMove,cancelStockMove,loadRegisters,saveRegister} from '../../accounts-store.mjs';
import {cleanItem,itemLedger} from '../../accounts-stock.mjs';
import {trialBalance,balanceSheet} from '../../accounts-core.mjs';
if(!process.env.FIRESTORE_EMULATOR_HOST)throw Error('Local emulator required');
const rules=accountsBookCandidateRules();
assert.equal((await import('../../diagnostics/assessment-delete-candidate-rules.mjs')).assessmentDeleteCandidateRules(),readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8'),'canonical Rules must equal the candidate chain head');
const schoolId='300160003',fy='2083-84';
const env=await initializeTestEnvironment({projectId:'demo-v47-accounts',firestore:{rules}});
const ctx=uid=>env.authenticatedContext(uid).firestore();
const adminDb=ctx('admin'),admin2Db=ctx('admin2'),teacherDb=ctx('teacherA'),viewerDb=ctx('viewer'),publicDb=env.unauthenticatedContext().firestore();
const auth=uid=>({currentUser:{uid}});
const A={db:adminDb,api,auth:auth('admin'),schoolId,fy};
let stage='seed';
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{
  const db=c.firestore();
  await api.setDoc(api.doc(db,'schools',schoolId),{id:schoolId,active:true});
  for(const [uid,role] of [['admin','school_admin'],['admin2','school_admin'],['teacherA','teacher'],['viewer','viewer']])
   await api.setDoc(api.doc(db,'schools',schoolId,'members',uid),{uid,schoolId,role,active:true});
 });
 stage='Admin sets up the year';
 const book=emptyAccountBook();book.banks[0].name='बैंक';book.opening.cash=100000;book.opening.banks.main=5000000;book.budget={e_stationery:{internal:1000000}};
 assert.equal((await loadAccountYear(A)).exists,false);
 await assert.rejects(addVoucher({...A,input:{type:'income',date:'2083-04-02',headId:'i_edu',amount:'100'},book}),/Admin ले Save/);
 const s1=await saveAccountSettings({...A,book,expectedVersion:0});assert.equal(s1.version,1);
 assert.deepEqual(await listAccountYears(A),['2083-84']);
 stage='Vouchers: add, number, edit with reason, cancel with reason';
 const r1=await addVoucher({...A,input:{type:'income',date:'2083-04-02',headId:'i_edu',source:'internal',amount:'1500',mode:'bank',party:'अभिभावक'},book:s1.book});
 const r2=await addVoucher({...A,input:{type:'expense',date:'2083-04-05',headId:'e_stationery',source:'internal',amount:'500',mode:'cash',party:'पसल'},book:s1.book});
 assert.equal(r1.no,1);assert.equal(r2.no,2);
 let y=await loadAccountYear(A);assert.equal(y.book.nextNo,3);assert.equal(y.vouchers.length,2);
 const exp=y.vouchers.find(v=>v.no===2);
 await assert.rejects(editVoucher({...A,original:exp,input:{...exp,amount:'600'},book:y.book,reason:''}),/कारण/);
 await editVoucher({...A,original:exp,input:{...exp,amount:'600',date:'2083-04-05'},book:y.book,reason:'बिल अनुसार सच्याइयो'});
 y=await loadAccountYear(A);const edited=y.vouchers.find(v=>v.no===2);assert.equal(edited.amount,60000);assert.equal(edited.history.at(-1).action,'edit');assert.equal(edited.history.at(-1).before.amount,50000);
 await assert.rejects(editVoucher({...A,original:exp,input:{...exp,amount:'700'},book:y.book,reason:'x'}),e=>e.code==='smss/accounts-conflict');
 await cancelVoucher({...A,voucher:y.vouchers.find(v=>v.no===1),reason:'दोहोरो प्रविष्टि'});
 await setCleared({...A,voucher:edited,cleared:true});
 y=await loadAccountYear(A);assert.equal(y.vouchers.find(v=>v.no===1).status,'cancelled');assert.equal(y.vouchers.find(v=>v.no===2).cleared,true);
 const tb=trialBalance(y.book,y.vouchers);assert.equal(tb.dr,tb.cr);const bs=balanceSheet(y.book,y.vouchers);assert.equal(bs.assets.total,bs.liabilities.total);
 console.log('PASS numbered vouchers, edit/cancel with reason and history, balanced reports');

 stage='Closed month is locked';
 const closed=await saveAccountSettings({...A,book:{...y.book,closedMonths:[4]},expectedVersion:y.version});
 await assert.rejects(addVoucher({...A,input:{type:'income',date:'2083-04-20',headId:'i_edu',amount:'10'},book:closed.book}),/बन्द/);
 const mRef=api.doc(adminDb,'schools',schoolId,'account_books',fy,'months','04');
 const cur=(await api.getDoc(mRef)).data();
 await assertFails(api.setDoc(mRef,{...cur,version:cur.version+1,vouchers:[],updatedBy:'admin',updatedAt:api.serverTimestamp()})); // Rules too, not only the app
 await addVoucher({...A,input:{type:'income',date:'2083-05-01',headId:'i_edu',amount:'10',mode:'bank'},book:closed.book});
 console.log('PASS closed month cannot change even by direct writes');

 stage='Only School Admin of this school';
 const bRef=db=>api.doc(db,'schools',schoolId,'account_books',fy);
 for(const db of [teacherDb,viewerDb,publicDb]){await assertFails(api.getDoc(bRef(db)));await assertFails(api.getDoc(api.doc(db,'schools',schoolId,'account_books',fy,'months','05')))}
 await assertFails(api.setDoc(api.doc(teacherDb,'schools',schoolId,'account_books',fy,'months','06'),{schoolId,fiscalYear:fy,month:6,version:1,vouchers:[],updatedBy:'teacherA',updatedAt:api.serverTimestamp()}));
 await assertFails(api.deleteDoc(bRef(adminDb)));
 const bad=(m,mm)=>api.setDoc(api.doc(adminDb,'schools',schoolId,'account_books',fy,'months',mm),{schoolId,fiscalYear:fy,month:m,version:1,vouchers:[],updatedBy:'admin',updatedAt:api.serverTimestamp()});
 await assertFails(bad(6,'07'));await assertSucceeds(bad(6,'06'));
 const b=(await api.getDoc(bRef(adminDb))).data();
 await assertFails(api.setDoc(bRef(adminDb),{...b,version:b.version+1,book:{...b.book,nextNo:1},updatedBy:'admin',updatedAt:api.serverTimestamp()})); // numbers never go back
 console.log('PASS Teacher, Viewer and public blocked; month id must match; voucher numbers never reused');

 stage='Two Admins never overwrite settings silently';
 const a1=await loadAccountYear(A),a2=await loadAccountYear({...A,db:admin2Db});
 await saveAccountSettings({...A,book:{...a1.book,school:{...a1.book.school,name:'X'}},expectedVersion:a1.version});
 await assert.rejects(saveAccountSettings({db:admin2Db,api,auth:auth('admin2'),schoolId,fy,book:a2.book,expectedVersion:a2.version}),e=>e.code==='smss/accounts-conflict');

 stage='Stock registers';
 let st=await loadStock(A);assert.equal(st.version,0);
 st=await updateStock({...A,expectedVersion:0,change:s=>({...s,items:[cleanItem({id:'pen',name:'कलम',unit:'वटा',openingQty:'5',openingRate:'10'})]})});
 st=await addStockMove({...A,expectedVersion:st.version,input:{type:'in',itemId:'pen',date:'2083-04-10',qty:'10',rate:'12',party:'पसल'}});
 await assert.rejects(addStockMove({...A,expectedVersion:st.version,input:{type:'out',itemId:'pen',date:'2083-04-11',qty:'16'}}),/मौज्दातभन्दा बढी/);
 st=await addStockMove({...A,expectedVersion:st.version,input:{type:'out',itemId:'pen',date:'2083-04-11',qty:'15',party:'कक्षा ३'}});
 await assert.rejects(cancelStockMove({...A,expectedVersion:st.version,moveId:st.stock.moves[0].id,reason:'गलत'}),/मौज्दातभन्दा बढी/); // would make stock negative
 assert.equal(itemLedger(st.stock,'pen').qty,0);
 await assert.rejects(addStockMove({...A,expectedVersion:st.version-1,input:{type:'in',itemId:'pen',date:'2083-04-12',qty:'1',rate:'1'}}),e=>e.code==='smss/accounts-conflict');
 const sRef=db=>api.doc(db,'schools',schoolId,'account_books',fy,'stock','register');
 for(const db of [teacherDb,viewerDb,publicDb])await assertFails(api.getDoc(sRef(db)));
 await assertFails(api.setDoc(api.doc(adminDb,'schools',schoolId,'account_books',fy,'stock','other'),{schoolId,fiscalYear:fy,version:1,stock:{items:[],moves:[],nextNo:1,inspection:{}},updatedBy:'admin',updatedAt:api.serverTimestamp()}));
 console.log('PASS stock registers: Admin only, no negative stock, version-checked');

 stage='Other manual registers';
 const reg1=await saveRegister({...A,form:'f22',rows:[{number:'1',date:'2083-04-20',staffName:'राम',destination:'धादिङ',advance:'2000'}],expectedVersion:0});
 assert.equal(reg1.version,1);assert.equal((await loadRegisters(A)).f22.rows[0].advance,200000);
 await assert.rejects(saveRegister({...A,form:'f22',rows:[],expectedVersion:0}),e=>e.code==='smss/accounts-conflict');
 const regDoc=(db,form)=>api.doc(db,'schools',schoolId,'account_books',fy,'registers',form);
 await assertFails(api.setDoc(regDoc(adminDb,'f5'),{schoolId,fiscalYear:fy,form:'f5',version:1,rows:[],updatedBy:'admin',updatedAt:api.serverTimestamp()}));
 await assertFails(api.setDoc(regDoc(adminDb,'f24'),{schoolId,fiscalYear:fy,form:'f22',version:1,rows:[],updatedBy:'admin',updatedAt:api.serverTimestamp()}));
 for(const db of [teacherDb,viewerDb,publicDb])await assertFails(api.getDoc(regDoc(db,'f22')));
 console.log('PASS other 2076 registers: Admin only, allowed forms only, version-checked');
 console.log('PASS V47 school accounts Rules candidate');
}catch(e){console.error('FAILED stage:',stage);throw e}finally{await env.cleanup()}
