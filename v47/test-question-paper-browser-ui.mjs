import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const html=readFileSync(new URL('./question-paper.html',import.meta.url),'utf8');
const js=readFileSync(new URL('./question-paper-console.mjs',import.meta.url),'utf8');
const hub=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const paths=[
 'cdc-source-register-2083.json','cdc-grade8-science-practice-pack-v1.json',
 'cdc-grade10-science-practice-pack-v1.json'
];
for(const p of paths){
 assert.match(html,new RegExp('href="\\./'+p.replace(/\./g,'\\.')+'"'));
 assert.match(js,new RegExp(p.replace(/\./g,'\\.')));
}
for(const id of ['connect','schoolId','email','password','login','logout','resourceArea','grade',
 'sourceStatus','sourceList','preview8','preview10','paperStatus','paperFrame','printPractice','showAnswers','downloadPracticeDocx'])
 assert.match(html,new RegExp('id="'+id+'"'));
assert.match(html,/वास्तविक परीक्षाको प्रश्नपत्र होइन/);
assert.doesNotMatch(html,/V46/);
assert.match(html,/question-paper-console\.mjs/);
assert.match(html,/sandbox="allow-same-origin allow-modals"/);
assert.doesNotMatch(html,/sandbox="[^"]*allow-scripts/);
assert.match(js,/verifySchoolSession\(/);
assert.match(js,/enforceSchoolIdle\(/);
assert.match(js,/assertSame\(/);
assert.match(js,/prepareCdcSourceCatalog\(/);
assert.match(js,/prepareReadOnlyPracticePaper\(/);
assert.match(js,/recommendedPracticeIndices\(/);
assert.match(js,/printReadOnlyPracticePaper\(/);
assert.match(js,/printMathPractice\(/);
assert.match(js,/exportPracticeDocx\(/);
assert.match(js,/target='_blank'/);
assert.match(js,/rel='noopener noreferrer'/);
assert.match(js,/paperFrame/);
assert.match(hub,/href="\.\/question-paper\.html"/);
assert.doesNotMatch(js,/from '\.\.\/cdc-question-paper\.js'|getFirestore\(|setDoc\(|addDoc\(|deleteDoc\(|writeBatch\(/);
assert.doesNotMatch(js,/firebaseConfig|apiKey|password\s*=\s*['"][^'"]+['"]/);
assert.doesNotMatch(js,/grade9-science-practice-pack-v1\.json/);
console.log('PASS V47 read-only school-verified CDC sources/practice question page; no V46 production Firebase writes');

assert.match(js,/\$\('grade9CurriculumMarks'\)\.oninput=\(\)=>\{[^}]*refreshGrade9Capacity\(\)/,'Recheck attainable marks on every full-mark input change');
console.log('PASS Grade 9 capacity refresh wired to full-mark input');

assert.match(js,/if\(auth\.currentUser\)queueMicrotask\(\(\)=>\{if\(active\(\)\)\$\('login'\)\.click\(\)\}\)/);
assert.match(js,/if\(loading\|\|busy\|\|!actor\|\|actor\.role==='viewer'\|\|!permits\(grade,'science'\)\)return;/);

const {practiceKey,verifiedGrant}=await import('./question-practice-duty.mjs');
const member={schoolId:'12345',uid:'teacher',role:'teacher'},duty={schoolId:'12345',uid:'teacher',classId:'9',subjectId:'s',active:true},subject={schoolId:'12345',class:'9',active:true,name:'विज्ञान तथा प्रविधि'};
assert.deepEqual(verifiedGrant(member,duty,subject),{grade:'9',key:'science',subjectId:'s'});
assert.equal(verifiedGrant(member,{...duty,active:false},subject),null);
assert.equal(verifiedGrant(member,duty,{...subject,schoolId:'99999'}),null);
assert.equal(verifiedGrant(member,duty,{...subject,class:'10'}),null);
assert.equal(practiceKey(9,'Additional Mathematics'),'optionalMath');assert.equal(practiceKey(9,'Mathematics'),'math');assert.equal(practiceKey(8,'Mathematics'),'math');assert.equal(practiceKey(5,'Mathematics'),null);
assert.equal(practiceKey(9,'OPT.II COMPUTER SCIENCE (3031)'),'computer');
assert.equal(practiceKey(9,'Unknown Science'),null);
assert.match(js,/verifyAgain\(request,member,paperScope\(selected\)\)/);
console.log('PASS exact teacher practice duty and subject alias guards');

assert.match(js,/connection\?\?await connectSchoolFirebase\(\)/);
assert.match(js,/expectedRole&&access.role!==expectedRole/);
assert.match(js,/!fresh&&!await enforceSchoolIdle\(auth,authSdk\)/);
assert.match(js,/unsubscribe\?\.\(\)/);
