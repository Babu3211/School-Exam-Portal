// 100-student per-class limit: one value for Student Add/Import, roster,
// Admin/Teacher Mark Entry, Draft, Review, Ledger and Firestore Rules.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MAX_CLASS_STUDENTS,assertClassSize,classLimitMessage} from './class-size-limit.mjs';
import {recheckDraftRosterTransaction} from './draft-roster-source.mjs';
import {validateCompleteClassMarks} from './class-mark-completeness.mjs';

assert.equal(MAX_CLASS_STUDENTS,100);
for(const n of [1,70,99,100])assert.equal(assertClassSize(n),n,n+' students must be accepted');
assert.throws(()=>assertClassSize(101),/अधिकतम १००/,'101st student must be rejected');
assert.equal(assertClassSize(99,{adding:1}),100);
assert.throws(()=>assertClassSize(100,{adding:1}),RangeError,'Adding to a full class must be rejected');
assert.throws(()=>assertClassSize(0,{adding:101}),RangeError,'An Excel batch of 101 for one class must be rejected');
assert.match(classLimitMessage(),/कुनै परिवर्तन सुरक्षित गरिएको छैन/);

// Complete-class mark validation follows the same limit by default.
const args={schoolId:'12345678',classId:'9',term:'1st',subjectId:'math'};
const ids=n=>Array.from({length:n},(_,i)=>'s'+String(i+1).padStart(4,'0'));
const entry=studentId=>({studentId,theory:50,practical:20});
for(const n of [1,70,99,100]){
 const expected=ids(n);
 try{validateCompleteClassMarks({...args,expectedStudentIds:expected,entries:expected.map(entry)});}
 catch(e){assert.doesNotMatch(String(e.message),/Class roster required|Mark entries required/,n+' rows must pass the size gate')}
}
assert.throws(()=>validateCompleteClassMarks({...args,expectedStudentIds:ids(101),entries:ids(101).map(entry)}),/Class roster required|Mark entries required/);

// Regression: the legacy transactional roster recheck used limit(71), so a
// 72–100 student class could never commit a Draft. It must read 101 rows.
function legacyTx(n,schoolId='12345678',classId='9'){
 let limit=null;
 const docs=ids(n).map(id=>({id,data:()=>({schoolId,class:classId,active:true,name:id})}));
 // Server roster query (the browser SDK cannot query inside a transaction), then each student is read in the transaction.
 const api={collection:(...p)=>({p}),query:(...a)=>a,where:(...w)=>({w}),orderBy:x=>({o:x}),limit:x=>{limit=x;return {limit:x}},doc:(...p)=>({p}),getDocsFromServer:async q=>({docs:docs.slice(0,q.find(x=>x&&'limit' in x).limit)})};
 const byId=new Map(docs.map(d=>[d.id,d]));
 const tx={get:async ref=>{const d=byId.get(ref.p.at(-1));return {exists:()=>!!d,data:()=>d?.data()}}};
 const school={exists:()=>true,data:()=>({id:schoolId,active:true,rosterManifestMode:'legacy'})};
 return {api,tx,school,schoolId,classId,roster:{mode:'legacy',studentIds:ids(Math.min(n,MAX_CLASS_STUDENTS))},limit:()=>limit};
}
for(const n of [1,70,72,99,100]){
 const f=legacyTx(n);
 await recheckDraftRosterTransaction({tx:f.tx,api:f.api,db:{},school:f.school,schoolId:f.schoolId,classId:f.classId,roster:f.roster});
 assert.equal(f.limit(),101,'Server roster recheck must read up to 101 rows');
}
{const f=legacyTx(101);await assert.rejects(recheckDraftRosterTransaction({tx:f.tx,api:f.api,db:{},school:f.school,schoolId:f.schoolId,classId:f.classId,roster:f.roster}),/100-student class limit/);}
// A class's count is its own: 100 in Class 9 never affects Class 10.
{const f=legacyTx(100,'12345678','10');await recheckDraftRosterTransaction({tx:f.tx,api:f.api,db:{},school:f.school,schoolId:f.schoolId,classId:f.classId,roster:f.roster});}

// Source-level gates: every write path uses the shared constant, none keeps 70/71/1500 caps.
const src=f=>readFileSync(new URL('./'+f,import.meta.url),'utf8');
const writePaths=['save-ready-class-draft.mjs','save-verified-class-draft.mjs','save-verified-teacher-class-draft.mjs','private-class-draft-review.mjs','complete-class-roster.mjs','draft-roster-source.mjs','class-mark-completeness.mjs','large-class-mark-plan.mjs','teacher-v46-grid-workspace.mjs','teacher-assigned-class-console.mjs','marks-entry-console.mjs','student-roster-transaction.mjs','server-atomic-student-import.mjs','named-roster-bootstrap.mjs','spark-reviewed-class-save.mjs','teacher-internal-ledger-plan.mjs'];
for(const f of writePaths){
 const s=src(f);
 assert.match(s,/from '\.\/class-size-limit\.mjs'/,f+' must import the shared class limit');
 assert.doesNotMatch(s,/(?:length|count|size\(\)|ids\.length)\s*>=?\s*(?:70|1500)\b|limit\(71\)|maxStudents=70|७० भन्दा/,f+' must not keep a 70 or 1500 write cap');
}
assert.match(src('student-roster-transaction.mjs'),/r\.ids\.length>=MAX_CLASS_STUDENTS/,'Single Student Add rejects the 101st student');
assert.match(src('server-atomic-student-import.mjs'),/active\.length\+added\.length>MAX_CLASS_STUDENTS/,'Excel bulk import rejects a class above 100');
assert.doesNotMatch(src('server-atomic-student-import.mjs'),/>1500\)throw Error\('Class roster exceeds 1500/);

// Firestore Rules: roster append, Teacher Draft, Admin Draft and Ledger all cap at 100.
const rules=src('firestore.rules');
assert.equal((rules.match(/newIds\.size\(\)<=100/g)||[]).length,1,'Roster append <=100');
assert.equal((rules.match(/d\.rosterCount <= 100/g)||[]).length,2,'Teacher and Admin Draft <=100');
assert.equal((rules.match(/r\.ids\.size\(\)<=100/g)||[]).length,2,'Admin and Teacher Ledger roster <=100');
assert.doesNotMatch(rules,/<=\s?70\b|<=\s?1500\b/,'No 70 or 1500 class cap may remain in canonical Rules');
console.log('PASS 100-student class limit: 1/70/99/100 accepted, 101 rejected (Add, Excel, roster, Draft, Rules); legacy transactional roster reads 101 rows');
// A student withdrawn or moved after the roster was read must abort the Draft commit (transactional per-student read).
{const f=legacyTx(5);const tx={get:async ref=>({exists:()=>true,data:()=>({schoolId:f.schoolId,class:ref.p.at(-1)==='s0003'?'8':f.classId,active:true})})};
 await assert.rejects(recheckDraftRosterTransaction({tx,api:f.api,db:{},school:f.school,schoolId:f.schoolId,classId:f.classId,roster:f.roster}),/Class roster changed before Draft commit/);
 console.log('PASS legacy Draft commit re-reads each rostered student in the transaction');}
