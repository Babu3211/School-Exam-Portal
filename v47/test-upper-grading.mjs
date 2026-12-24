import assert from 'node:assert/strict';
import {upperSummary,upperGpa} from './upper-grading.mjs';
import {nebParts,nebSubject,NEB_SUBJECT_GROUPS} from './neb-subject-catalog.mjs';
import {wallStatements} from './wall-statement.mjs';
const parts=(t,i)=>[{key:'t',name:'Theory',fullMarks:t},{key:'i',name:'Internal / Practical',fullMarks:i}],s=(t,i,T=75,I=25)=>upperSummary(parts(T,I),{isAbsent:false,values:{t,i}});
// The lowest passing marks and just below them.
assert.equal(s(26.25,10).totalGrade.grade!=='NG',true);
assert.equal(s(26,25).totalGrade.grade,'NG');assert.equal(s(75,9).totalGrade.grade,'NG');assert.equal(s(75,9).inGrade.grade,'D');
assert.equal(s(17.5,20,50,50).totalGrade.grade!=='NG',true);assert.equal(s(50,19.5,50,50).totalGrade.grade,'NG');
assert.ok(Math.abs(s(54,23).effectivePoint-(.75*3.2+.25*4))<1e-9);assert.equal(s(75,25).totalGrade.grade,'A+');
assert.equal(upperGpa([{summary:s(75,25),creditHour:3},{summary:s(26,25),creditHour:5}]),null);
assert.equal(upperGpa([{summary:upperSummary(parts(75,25),{isAbsent:true,values:null}),creditHour:3}]),null);
assert.equal(upperGpa([{summary:upperSummary(parts(75,25),undefined),creditHour:3}]),null);
assert.equal(upperGpa([{summary:s(75,25),creditHour:3},{summary:s(60,20),creditHour:1}]),(3*4+3.6)/4);
// A term with Theory only.
assert.equal(upperSummary([{key:'t',name:'TH (Theory)',fullMarks:50}],{isAbsent:false,values:{t:40}}).totalGrade.grade,'A');
for(const g of NEB_SUBJECT_GROUPS)for(const x of g.subjects)assert.equal(x.theory+x.internal,100);
assert.deepEqual(nebParts('Computer Science').map(p=>p.fullMarks),[50,50]);assert.deepEqual(nebParts('Physics').map(p=>p.fullMarks),[75,25]);assert.equal(nebSubject('Comp. English').creditHour,4);
for(const term of ['1st','2nd','3rd','final'])for(const [l,n] of [['ne',1],['en',1],['both',2]])assert.equal(wallStatements({term,classNo:'12',language:l}).length,n);
assert.match(wallStatements({term:'final',classNo:'12',language:'ne'})[0][1],/२०८३ को वार्षिक परीक्षामा सम्मिलित कक्षा १२/);
console.log('PASS Classes 11/12 grades: 35% Theory, 40% Internal, credit-weighted GPA; subject list; wall statements');
