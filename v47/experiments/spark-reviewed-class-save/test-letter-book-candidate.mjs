// Darta / Chalani registers under the canonical Rules: numbers without a gap, no delete, School Admin only.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {initializeTestEnvironment,assertFails} from '@firebase/rules-unit-testing';
import * as api from 'firebase/firestore';
import {letterBookCandidateRules} from '../../diagnostics/letter-book-candidate-rules.mjs';
import {streams910CandidateRules} from '../../diagnostics/streams-9-10-candidate-rules.mjs';
import {addLetter,editLetter,cancelLetter,loadLetterYear,listLetterYears} from '../../letters-book.mjs';
const rules=letterBookCandidateRules();
assert.equal(streams910CandidateRules(),readFileSync(new URL('../../firestore.rules',import.meta.url),'utf8'));
const schoolId='33333007',fy='2082-83',env=await initializeTestEnvironment({projectId:'demo-v47-letters',firestore:{rules}});
const as=uid=>({db:env.authenticatedContext(uid).firestore(),api,auth:{currentUser:{uid}},schoolId,fy}),A=as('admin'),B=as('admin2');
const input={date:'2082-09-01',time:'11:20',party:'नमुना नगरपालिका',subject:'तालिम',letterNo:'2082/83',letterDate:'2082-08-29'};
const path=(db,...rest)=>api.doc(db,'schools',schoolId,'letter_books',fy,...rest);
try{
 await env.clearFirestore();
 await env.withSecurityRulesDisabled(async c=>{const db=c.firestore();for(const id of [schoolId,'33333008'])await api.setDoc(api.doc(db,'schools',id),{id,active:true});
  for(const [uid,role] of [['admin','school_admin'],['admin2','school_admin'],['teacher','teacher'],['viewer','viewer']])await api.setDoc(api.doc(db,'schools',schoolId,'members',uid),{uid,schoolId,role,active:true});
  await api.setDoc(api.doc(db,'schools','33333008','members','other'),{uid:'other',schoolId:'33333008',role:'school_admin',active:true})});
 assert.deepEqual(await loadLetterYear(A),{lastIn:0,lastOut:0,letters:[]});
 await assert.rejects(addLetter({...A,kind:'in',input,token:'a'}),/सुरुको नम्बर/);
 const first=await addLetter({...A,kind:'in',input,token:'a',first:146});assert.equal(first.no,146);
 // Two people at once get two numbers, one after the other.
 const both=await Promise.all([A,B].map((x,i)=>addLetter({...x,kind:'in',input,token:'b'+i,first:900})));assert.deepEqual(both.map(l=>l.no).sort(),[147,148]);
 assert.equal((await addLetter({...A,kind:'out',input:{...input,peon:'3'},token:'c',first:1})).no,1);
 const edited=await editLetter({...B,letter:first,input:{...input,subject:'तालिम सम्बन्धमा'}});assert.equal(edited.version,2);assert.deepEqual(edited.history[0].before,{subject:'तालिम'});
 await assert.rejects(editLetter({...A,letter:first,input}),e=>e.code==='smss/letter-conflict');
 assert.throws(()=>cancelLetter({...A,letter:edited,reason:' '}),/कारण/);
 const off=await cancelLetter({...A,letter:edited,reason:'दोहोरियो'});assert.equal(off.status,'cancelled');
 await assert.rejects(editLetter({...A,letter:off,input}),/रद्द/);
 {// The answer is lost once after the write, and somebody else's letter comes in between.
  const lost=(x,between=async()=>{})=>({...x,api:{...api,runTransaction:async(db,run)=>{await api.runTransaction(db,run);await between();return api.runTransaction(db,run)}}});
  const l=await addLetter({...lost(A,()=>addLetter({...B,kind:'out',input,token:'e'})),kind:'out',input,token:'d'});assert.equal(l.no,2);
  const e=await editLetter({...lost(A),letter:l,input:{...input,remark:'ठीक'}});assert.deepEqual([e.version,e.remark],[2,'ठीक']);
 }
 const y=await loadLetterYear(A);assert.deepEqual([y.lastIn,y.lastOut,y.letters.length],[148,3,6]);assert.deepEqual(await listLetterYears(A),[fy]);
 // Past the program: the Rules themselves refuse.
 const {db}=A,stamp={updatedBy:'admin',updatedAt:api.serverTimestamp()},row=(await api.getDoc(path(db,'letters','in_147'))).data(),book=(await api.getDoc(path(db))).data();
 await assertFails(api.deleteDoc(path(db,'letters','in_147')));await assertFails(api.deleteDoc(path(db)));
 await assertFails(api.updateDoc(path(db),{lastIn:149,...stamp}));await assertFails(api.updateDoc(path(db),{lastIn:1,...stamp}));
 const fresh=no=>({...row,no,version:1,history:[],createdBy:'admin',createdAt:api.serverTimestamp(),...stamp});
 await assertFails(api.setDoc(path(db,'letters','in_149'),fresh(149)));
 const jump=api.writeBatch(db);jump.set(path(db),{...book,lastIn:150,...stamp});jump.set(path(db,'letters','in_150'),fresh(150));await assertFails(jump.commit());
 await assertFails(api.updateDoc(path(db,'letters','in_147'),{version:2,no:5,history:[{}],...stamp}));
 await assertFails(api.updateDoc(path(db,'letters','in_147'),{version:2,subject:'x',...stamp}));
 await assertFails(api.updateDoc(path(db,'letters','in_146'),{version:4,status:'active',...stamp}));
 for(const uid of ['teacher','viewer','other']){const x=as(uid);await assertFails(api.getDoc(path(x.db)));await assertFails(api.getDocs(api.collection(x.db,'schools',schoolId,'letter_books',fy,'letters')));await assert.rejects(addLetter({...x,kind:'in',input,token:'z',first:1}))}
 console.log('PASS Darta / Chalani Rules: numbers in order, kept corrections, no delete, School Admin of the school only');
}finally{await env.cleanup()}
