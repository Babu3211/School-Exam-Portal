import assert from 'node:assert/strict';
import {resultCodeBase,normalizeResultCode,sealGradeSheet,openSealedSheet} from './online-result-seal.mjs';
import {nextCatalog,nextResultVersion,resultScopeId,planResultCodes,resultCodeName,ensureResultCodes} from './online-result-publish.mjs';
assert.equal(resultCodeBase('Babukrishna Khanal','10'),'BAKH-10');
assert.equal(resultCodeBase('Sita Kumari Shrestha','9'),'SISH-9');
assert.equal(resultCodeBase('Ram','3'),'RA-3');
for(const n of ['Sarita B.K','Sarita B. K.','Sarita BK','sarita b.k.'])assert.equal(resultCodeBase(n,'8'),'SABK-8');
assert.equal(resultCodeBase('Ram K.C.','5'),'RAKC-5');
assert.throws(()=>resultCodeBase('राम','3'));assert.throws(()=>resultCodeBase('Ram Thapa','11'));
for(const [a,b] of [['bakh 10','BAKH-10'],['BAKH10','BAKH-10'],[' Bakh-10-2 ','BAKH-10-2'],['sish-9','SISH-9']])assert.equal(normalizeResultCode(a),b);
for(const bad of ['','BAKH','BAKH-11','BAKHA-10','12-10'])assert.throws(()=>normalizeResultCode(bad));
const roster=[{id:'a',nameEnglish:'Babukrishna Khanal',rollNo:2},{id:'b',nameEnglish:'Bal Bahadur Khatri',rollNo:1},{id:'c',nameEnglish:'Gita Rai',rollNo:3}];
const plan=planResultCodes({classId:'10',students:roster});
assert.deepEqual(Object.fromEntries(plan),{b:'BAKH-10',a:'BAKH-10-2',c:'GIRA-10'});
// Stored codes stay stable; promotion to a new class rebuilds them.
assert.deepEqual(Object.fromEntries(planResultCodes({classId:'10',students:roster,stored:new Map([['a','BAKH-10'],['b','BAKH-10-2']])})),{a:'BAKH-10',b:'BAKH-10-2',c:'GIRA-10'});
assert.equal(planResultCodes({classId:'9',students:roster,stored:new Map([['c','GIRA-10']])}).get('c'),'GIRA-9');
// One-word and Nepali-only names: any stored English spelling is used; a student with none
// gets no code and is reported, without blocking classmates.
assert.equal(resultCodeName({name:'सीता राई',nameEn:'Sita Rai'}),'Sita Rai');
assert.equal(resultCodeName({name:'सीता राई',nameNepali:'सीता राई'}),null);
{
 let saved=null;
 const args={db:{},auth:{currentUser:{uid:'a1'}},actor:{uid:'a1',role:'school_admin',active:true,schoolId:'300160003'},schoolId:'300160003',classId:'7',
  api:{doc:()=>({}),getDocFromServer:async()=>({exists:()=>false}),writeBatch:()=>{let next;return {set:(_,d)=>{next=d},commit:async()=>{saved=next}}},serverTimestamp:()=>0}};
 const r=await ensureResultCodes({...args,students:[{id:'x',nameEnglish:'Ram'},{id:'y',name:'सीता राई'},{id:'z',name:'गीता',nameEn:'Gita Rai'}]});
 assert.deepEqual(saved.codes,{x:'RA-7',z:'GIRA-7'});assert.deepEqual(r.unnamed.map(s=>s.id),['y']);
 await assert.rejects(ensureResultCodes({...args,students:[{id:'y',name:'सीता राई'}]}),/अङ्ग्रेजी नाम/);
}
const exam={schoolId:'300160003',year:'2083',classId:'7',id:'2083_7_1st',version:'v1'};
const html='<!doctype html><html><body>Student X</body></html>';
const code='BAKH-10',exp=new Date(Date.now()+86400000);
const {documentId,record}=await sealGradeSheet(exam,code,html,{expiresAt:exp});
assert.match(documentId,/^[a-f0-9]{64}$/);
assert.ok(!JSON.stringify({...record,iv:[...record.iv],ciphertext:[...record.ciphertext]}).includes('Student X'));
const read=async(sid,col,id)=>id===documentId&&col==='released_sheets'&&sid===exam.schoolId?record:null;
assert.deepEqual(await openSealedSheet(exam,'bakh 10',read),{kind:'html',html});
await assert.rejects(openSealedSheet(exam,'BAKH-10-2',read));
await assert.rejects(openSealedSheet({...exam,version:'v2'},code,read));
record.ciphertext[3]^=1;await assert.rejects(openSealedSheet(exam,code,read));
await assert.rejects(sealGradeSheet(exam,code,'not html',{expiresAt:exp}));
assert.equal(resultScopeId({year:'2083',classId:'10',term:'final'}),'2083_10_final');
assert.throws(()=>resultScopeId({year:'2083',classId:'11',term:'final'}));
assert.equal(nextResultVersion(undefined),'v1');assert.equal(nextResultVersion('v9'),'v10');
const c1=nextCatalog({schoolId:'s',prior:null,scopeId:'a',exam:{id:'a',version:'v1',active:true,schoolId:'s'},expiresAt:exp,uid:'u',timestamp:1});
assert.deepEqual([c1.active,c1.versions],[true,{a:'v1'}]);
const c2=nextCatalog({schoolId:'s',prior:c1,scopeId:'a',exam:null,expiresAt:exp,uid:'u',timestamp:1});
assert.deepEqual([c2.active,c2.exams.length,c2.versions],[false,0,{}]);
console.log('PASS name+class Result Codes (BAKH-10, clash -2, stable, class change),  sealing round trip, wrong code/version/tamper rejection, catalog versions');
