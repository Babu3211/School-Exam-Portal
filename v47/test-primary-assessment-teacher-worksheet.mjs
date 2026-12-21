import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {primarySubjectKey,draftThemeSlots,loadPrimaryTeacherWorksheet,loadAssignedPrimarySubjects} from './primary-assessment-teacher-worksheet.mjs';
import {parseLocalAssessmentSource} from './primary-assessment-local-source.mjs';
import {v46SeroferoThemeRows,scoreSeroferoDraft,v46SeroferoPrintedNumber} from './primary-assessment-v46-serofero-text.mjs';
import {v46LanguageHealthThemeRows} from './primary-assessment-v46-language-health-text.mjs';
import {v46SocialThemeRows} from './primary-assessment-v46-social-text.mjs';
import {v46ScienceThemeRows} from './primary-assessment-v46-science-text.mjs';
import {v46MathThemeRows} from './primary-assessment-v46-math-text.mjs';
import {assessmentThemeReference} from './primary-assessment-reference.mjs';
const catalogue=JSON.parse(readFileSync(new URL('./primary-assessment-reference-2083.json',import.meta.url)));
for(const [grade,expected] of [['1',27],['2',36],['3',35]]){
 let total=0;
 for(const t of catalogue.rows[grade+':serophero']){
  const rows=v46SeroferoThemeRows(grade,t.theme,t.scoreBlocks);
  assert.equal(rows.length,t.scoreBlocks);total+=rows.length;
  assert.equal(v46SeroferoThemeRows(grade,t.theme,t.scoreBlocks+1),null);
  const slots=draftThemeSlots({writeAuthorized:false,officialAssessmentApproved:false,key:'serophero',themes:[{...t,sourceRows:rows}]},0);
  assert.equal(slots.length,t.scoreBlocks);assert.ok(slots.every(s=>s.sourceText.indicators.length===4));
 }
 assert.equal(total,expected);
}
assert.deepEqual(scoreSeroferoDraft('00001111_101'),{blocks:[0,4,null],completed:2,total:4});
assert.throws(()=>scoreSeroferoDraft('0123'));
assert.throws(()=>scoreSeroferoDraft('111'));
assert.equal(primarySubjectKey('नेपाली'),'nepali');assert.equal(primarySubjectKey('Mathematics'),'mathematics');assert.equal(primarySubjectKey('Optional Mathematics'),null);
for(const name of ['सेरोफेरो','हाम्रो सेरोफेरो'])assert.equal(primarySubjectKey(name),'serophero');
for(const name of ['हाम्रो धुनिबेँशी','स्थानीय','Our Dhunibeshi','मातृभाषा वा स्थानीय विषय'])assert.equal(primarySubjectKey(name),'hamrodhunibeshi');
for(const grade of ['4','5']){
 let count=0;
 for(const theme of catalogue.rows[grade+':mathematics']){
  const rows=v46MathThemeRows(grade,theme.theme,theme.count);
  assert.ok(rows,'V46 text missing or count mismatch: '+grade+' '+theme.theme);
  assert.equal(rows.length,theme.count);count+=rows.length;
  const slots=draftThemeSlots({writeAuthorized:false,officialAssessmentApproved:false,key:'mathematics',themes:[{...theme,sourceRows:rows}]},0);
  assert.equal(slots.length,theme.count);assert.equal(slots[0].sourceText.achievement,rows[0].achievement);
  assert.equal(v46MathThemeRows(grade,theme.theme,theme.count+1),null);
 }
 assert.equal(count,30);
}
assert.equal(v46MathThemeRows('3','ज्यामिति',4),null);
for(const grade of ['4','5']){
 let count=0;
 const themes=catalogue.rows[grade+':science'];
 // Independently checked against CDC 2083 Grade 4–5 guide, Annex 3(e),
 // printed pages 105–121 (PDF pages 106–122). Grade 4 Matter spans two pages.
 // Pin each theme, not just the 49-outcome total, so compensating errors fail.
 const expectedCounts=grade==='4'?[5,5,3,6,3,14,8,5]:[6,6,4,3,3,10,13,4];
 const expectedPages=grade==='4'?[106,107,108,109,110,111,113,114]:[115,116,117,118,119,120,121,122];
 assert.deepEqual(themes.map(t=>t.count),expectedCounts);
 assert.deepEqual(themes.map(t=>t.fullMarks),expectedCounts.map(n=>4*n));
 assert.deepEqual(themes.map(t=>t.page),expectedPages);
 assert.equal(themes.reduce((sum,t)=>sum+t.fullMarks,0),196);
 assert.equal(themes.length,8);
 for(const theme of themes){
  const rows=v46ScienceThemeRows(grade,theme.theme,theme.count);
  assert.ok(rows,'V46 Science text mismatch '+grade+' '+theme.theme);
  count+=rows.length;
  const slots=draftThemeSlots({writeAuthorized:false,officialAssessmentApproved:false,key:'science',themes:[{...theme,sourceRows:rows}]},0);
  assert.equal(slots.length,theme.count);
  assert.ok(slots.every(s=>s.sourceText.achievement&&s.sourceText.titleEn));
  assert.equal(v46ScienceThemeRows(grade,theme.theme,theme.count+1),null);
 }
 assert.equal(count,49);
}
assert.equal(v46ScienceThemeRows('3','वैज्ञानिक सिकाइ',5),null);
for(const grade of ['4','5']){
 let count=0;
 const themes=catalogue.rows[grade+':socialstudies'];
 assert.equal(themes.length,7);
 for(const theme of themes){
  const rows=v46SocialThemeRows(grade,theme.theme,theme.count);
  assert.ok(rows,'V46 Social text mismatch '+grade+' '+theme.theme);
  count+=rows.length;
  assert.ok(rows.every(r=>Object.keys(r).length===1&&/[\u0900-\u097f]/.test(r.title)));
  const slots=draftThemeSlots({writeAuthorized:false,officialAssessmentApproved:false,key:'socialstudies',themes:[{...theme,sourceRows:rows}]},0);
  assert.equal(slots.length,theme.count);
  assert.equal(slots[0].sourceText.title,rows[0].title);
  assert.equal(v46SocialThemeRows(grade,theme.theme,theme.count+1),null);
 }
 assert.equal(count,32);
}
assert.equal(v46SocialThemeRows('3','हामी र हाम्रो समुदाय',4),null);
for(const [grade,subject,total] of [['4','nepali',90],['5','nepali',90],['4','english',73],['5','english',83],['4','healthphysicalcreativeart',86],['5','healthphysicalcreativeart',88]]){
 let count=0;
 for(const theme of catalogue.rows[grade+':'+subject]){
  const rows=v46LanguageHealthThemeRows(grade,subject,theme.theme,theme.count);
  assert.ok(rows,'V46 source mismatch '+grade+' '+subject+' '+theme.theme);
  count+=rows.length;
  for(const row of rows){
   if(subject==='english'){assert.doesNotMatch(row.title,/[\u0900-\u097f]/);assert.equal(row.titleEn,undefined);}
   else {assert.match(row.title,/[\u0900-\u097f]/);if(subject==='healthphysicalcreativeart')assert.ok(row.titleEn);else assert.equal(row.titleEn,undefined);}
  }
  const slots=draftThemeSlots({writeAuthorized:false,officialAssessmentApproved:false,key:subject,themes:[{...theme,sourceRows:rows}]},0);
  assert.equal(slots.length,theme.count);
  assert.equal(slots[0].sourceText.title,rows[0].title);
  assert.equal(v46LanguageHealthThemeRows(grade,subject,theme.theme,theme.count+1),null);
 }
 assert.equal(count,total);
}
assert.equal(v46LanguageHealthThemeRows('3','english','Unit 1',7),null);
for(const grade of ['1','2','3']){
 const ref=assessmentThemeReference({catalogue,grade,subject:'mathematics'});
 assert.ok(ref.themeCount>0);
 assert.equal(ref.writeAuthorized,false);
 assert.equal(ref.rawFullMarks,ref.learningAchievements*4);
 for(const theme of ref.rows){
  assert.equal(theme.status,'v46WorkingReference');
  assert.equal(theme.printedPage,theme.sourceOrigin!=='cehrd2076Supplement');
  assert.equal(theme.sourceRows.length,theme.count);
  const slots=draftThemeSlots({writeAuthorized:false,officialAssessmentApproved:false,key:'mathematics',themes:[theme]},0);
  assert.equal(slots[0].sourceText.criteria.length,4);
 }
 console.log('V46 lower math reference grade '+grade+': '+ref.themeCount+' themes, '+ref.learningAchievements+' working rows');
}
const sid='300160003',actor={schoolId:sid,uid:'teacher1',role:'teacher',active:true},grade='4';
let active=true,role='teacher',foreign=false,studentForeign=false,revoked=false;
const school='schools/'+sid;
const subject={schoolId:sid,class:grade,name:'नेपाली',active:true};
const assignment={schoolId:sid,classId:grade,subjectId:'nep',uid:actor.uid};
const doc=(id,data)=>({id,data:()=>data,exists:()=>true});
const api={doc:(_,...p)=>p.join('/'),collection:(_,...p)=>p.join('/'),query:(path,...constraints)=>({path,constraints}),where:(...p)=>p,orderBy:(...p)=>p,limit:(...p)=>p,startAfter:(...p)=>p,
 getDocFromServer:async p=>{if(p===school)return doc(sid,{id:sid,active:true});if(p===school+'/members/'+actor.uid)return doc(actor.uid,{uid:actor.uid,schoolId:sid,role,active:true});if(p===school+'/subjects/nep')return doc('nep',subject);if(p===school+'/teacher_assignments/'+sid+':teacher1:4:nep')return doc('a',{...assignment,active,schoolId:foreign?'99999':sid});throw Error('Unexpected document read')},
 getDocsFromServer:async q=>{if(q.path===school+'/subjects')return {docs:[doc('nep',subject)]};if(q.path===school+'/students')return {docs:[doc('s1',{schoolId:studentForeign?'99999':sid,class:grade,name:'Student',active:true})]};throw Error('Unexpected collection')}}
const args={db:{},api,actor,schoolId:sid,grade,catalogue,subjectId:'nep',assertCurrent:()=>{if(revoked)throw Error('Stale')}};
assert.equal((await loadAssignedPrimarySubjects(args)).length,1);
const extraSubjects=['art','robotics','unassigned','z-inactive'].map(id=>doc(id,{schoolId:sid,class:grade,name:'Custom '+id,active:id!=='z-inactive'}));
const dynamicApi={...api,getDocsFromServer:async q=>{
 if(q.path===school+'/subjects')return {docs:[extraSubjects[0],doc('nep',subject),...extraSubjects.slice(1)]};
 if(q.path===school+'/teacher_assignments'){
  assert.deepEqual(q.constraints[0],['uid','==',actor.uid]);
  return {docs:['art','nep','robotics','z-inactive'].map(id=>doc([sid,actor.uid,grade,id].join(':'),{...assignment,subjectId:id,active:true}))};
 }
 return api.getDocsFromServer(q);
 },
 getDocFromServer:async p=>{
  for(const id of ['art','robotics','unassigned','z-inactive']){
   if(p===school+'/teacher_assignments/'+sid+':teacher1:4:'+id)return id==='unassigned'?{exists:()=>false}:doc(id,{...assignment,subjectId:id,active:true});
   if(p===school+'/subjects/'+id)return extraSubjects.find(d=>d.id===id);
  }
  return api.getDocFromServer(p);
 }};
const dynamicArgs={...args,api:dynamicApi};
assert.deepEqual((await loadAssignedPrimarySubjects(dynamicArgs)).map(s=>s.id),['nep']);
assert.deepEqual((await loadAssignedPrimarySubjects({...dynamicArgs,includeUnavailable:true})).map(s=>[s.id,s.sourceReady]),[['art',false],['nep',true],['robotics',false]]);
await assert.rejects(loadPrimaryTeacherWorksheet({...dynamicArgs,subjectId:'art'}),/Subject reference not verified/);
console.log('PASS custom assigned subjects remain visible with explicit source status; unassigned/inactive subjects excluded; unverified worksheet blocked');

const model=await loadPrimaryTeacherWorksheet(args);assert.equal(model.students.length,1);assert.equal(model.writeAuthorized,false);assert.equal(model.officialAssessmentApproved,false);
assert.equal(draftThemeSlots(model,0).length,6);assert.equal(draftThemeSlots(model,0)[0].min,1);
assert.equal(draftThemeSlots({writeAuthorized:false,officialAssessmentApproved:false,key:'serophero',themes:[{scoreBlocks:2,fullMarks:8}]},0)[0].min,0);
assert.throws(()=>draftThemeSlots({...model,writeAuthorized:true},0));
active=false;assert.equal((await loadAssignedPrimarySubjects(args)).length,0);await assert.rejects(loadPrimaryTeacherWorksheet(args),/inactive/);active=true;
foreign=true;await assert.rejects(loadAssignedPrimarySubjects(args),/identity mismatch/);await assert.rejects(loadPrimaryTeacherWorksheet(args),/mismatched/);foreign=false;
studentForeign=true;await assert.rejects(loadPrimaryTeacherWorksheet(args),/Cross-school/);studentForeign=false;
role='viewer';await assert.rejects(loadPrimaryTeacherWorksheet(args),/membership changed/);role='teacher';
await assert.rejects(loadPrimaryTeacherWorksheet({...args,actor:{...actor,role:'viewer'}}),/Verified primary teacher/);
await assert.rejects(loadPrimaryTeacherWorksheet({...args,schoolId:'99999'}),/Verified primary teacher/);
revoked=true;await assert.rejects(loadPrimaryTeacherWorksheet(args),/Stale/);
console.log('PASS primary teacher worksheet: verified assignments, source counts, active roster, stale and tenant rejection, no persistence');

const localRows=parseLocalAssessmentSource('# स्थानीय थिम\nउपलब्धि एक\nउपलब्धि दुई\n# अर्को थिम\nअर्को उपलब्धि','विद्यालयको स्थानीय पाठ्यक्रम २०८३');assert.equal(localRows.length,2);assert.equal(localRows[0].fullMarks,8);assert.equal(localRows[1].fullMarks,4);assert.throws(()=>parseLocalAssessmentSource('# थिम\n# अर्को\nउपलब्धि','Source'));assert.throws(()=>parseLocalAssessmentSource('# थिम\nउपलब्धि\nउपलब्धि','Source'));assert.throws(()=>parseLocalAssessmentSource('उपलब्धि','Source'));

// Display numbers are distinct from stable source-row identities. Repeated printed 5 is intentional.
for(const grade of ['1','2','3']){
 const ref=assessmentThemeReference({catalogue,grade,subject:'serophero'});
 let previous=0,total=0;
 for(const t of ref.rows){const rows=v46SeroferoThemeRows(grade,t.theme,t.scoreBlocks);const outcomes=[...new Set(rows.map(r=>r.outcome))];for(const ordinal of outcomes){const n=v46SeroferoPrintedNumber(grade,t.theme,ordinal);assert.ok(n>=previous);previous=n;total++;}assert.ok(rows.every(r=>!Object.hasOwn(r,'printedNumber')));}
 assert.equal(total,grade==='1'?25:grade==='2'?28:24);assert.equal(previous,Number(grade==='1'?25:grade==='2'?28:24));
}
assert.equal(v46SeroferoPrintedNumber('2','म र मेरो परिवार',5),5);assert.equal(v46SeroferoPrintedNumber('2','म र मेरो परिवार',6),5);assert.equal(v46SeroferoPrintedNumber('2','मेरो दैनिक जीवन',1),7);assert.throws(()=>v46SeroferoPrintedNumber('2','Unknown',1));

import {assessmentStagePercentage,formatAssessmentStagePercentage} from './primary-assessment-percentage.mjs';
assert.deepEqual(assessmentStagePercentage('43__'),{sum:7,count:2,expected:4,denominator:8,percentage:87.5});assert.equal(assessmentStagePercentage('____').percentage,null);assert.equal(assessmentStagePercentage('1234').percentage,62.5);assert.equal(assessmentStagePercentage('4444').percentage,100);assert.throws(()=>assessmentStagePercentage('0_'));assert.match(formatAssessmentStagePercentage(assessmentStagePercentage('43__')),/87\.50%/);

import {reviewCombinedAchievement,upperAssessmentGrade} from './primary-assessment-percentage.mjs';
assert.deepEqual(reviewCombinedAchievement('4321','_2_4'),{sum:12,count:4,expected:4,denominator:16,percentage:75,complete:true,grade:{letter:'B+',point:3.2}});assert.equal(reviewCombinedAchievement('4___','_3__').grade,null);assert.equal(reviewCombinedAchievement('____','____').percentage,null);assert.equal(reviewCombinedAchievement('____','____').grade,null);assert.throws(()=>reviewCombinedAchievement('4','44'));
for(const [p,letter,point] of [[100,'A+',4],[90,'A+',4],[89.99,'A',3.6],[80,'A',3.6],[70,'B+',3.2],[60,'B',2.8],[50,'C+',2.4],[40,'C',2],[35,'D',1.6],[34.99,'NG',null],[0,'NG',null]])assert.deepEqual(upperAssessmentGrade(p),{letter,point});

import {reviewAnnualAchievement} from './primary-assessment-percentage.mjs';
const regularAnnual={ratings:'4321',date:'2083-08-11',rowDates:'2083-08-112083-08-132083-08-112083-08-11'},supportAnnual={ratings:'_2_4',date:'2083-08-12'};
assert.deepEqual(reviewAnnualAchievement(regularAnnual,supportAnnual,4),{sum:13,count:4,expected:4,denominator:16,percentage:81.25,conflicts:0,different:1,complete:true,grade:{letter:'A',point:3.6}});
assert.equal(reviewAnnualAchievement({ratings:'4',date:'2083-08-11'},{ratings:'2',date:'2083-08-11'},1).grade,null);assert.equal(reviewAnnualAchievement({ratings:'4',date:'2083-08-11'},{ratings:'2',date:'2083-08-11'},1).conflicts,1);assert.equal(reviewAnnualAchievement(null,null,3).percentage,null);assert.equal(reviewAnnualAchievement({ratings:'4',date:'2083-08-11'},{ratings:'4',date:'2083-08-11'},1).percentage,100);

import {lowerAssessmentGrade,reviewLowerAchievement,summarizeLowerAchievement} from './primary-assessment-percentage.mjs';
for(const [sum,grade] of [[0,'E'],[11,'E'],[12,'D'],[18,'C'],[24,'B'],[30,'A'],[35,'A'],[36,'A*'],[37,'A*'],[40,'A*']])assert.equal(lowerAssessmentGrade(sum,10),grade);
const lowerReview=(r,s,count,binary=false)=>reviewLowerAchievement(r===null?null:{ratings:r,date:'2083-08-11'},s===null?null:{ratings:s,date:'2083-08-12'},count,binary);
const lowerSummary=(review,expected)=>summarizeLowerAchievement([{expected,review}]);
assert.equal(lowerSummary(lowerReview('0000',null,1,true),1).grade,'E');
assert.equal(lowerSummary(lowerReview('1111',null,1,true),1).grade,'A*');
assert.equal(lowerSummary(lowerReview('11__','__11',1,true),1).count,0);
assert.equal(lowerSummary(lowerReview('1111','1___',1,true),1).grade,null);
assert.equal(lowerSummary(lowerReview('1234',null,4),4).grade,'B');
assert.equal(lowerSummary(lowerReview('1111','4444',4),4).grade,'A*');
assert.equal(lowerSummary(reviewLowerAchievement({ratings:'4',date:'2083-08-13'},{ratings:'1',date:'2083-08-12'},1),1).grade,null);
assert.equal(lowerSummary(reviewLowerAchievement({ratings:'4',date:'2083-08-12'},{ratings:'1',date:'2083-08-12'},1),1).conflicts,1);
assert.equal(summarizeLowerAchievement([{expected:1,review:lowerReview('4',null,1)},{expected:2,review:null}]).grade,null);
assert.equal(summarizeLowerAchievement([{expected:1,review:lowerReview('4',null,1)},{expected:3,review:lowerReview('111',null,3)}]).percentage,43.75);
console.log('PASS CDC 2076 lower annual review: boundaries, weighted totals, binary zero, partial and conflicting evidence');

import {summarizeAnnualAttendance} from './primary-assessment-annual-review.mjs';
const attendanceDoc=(date,present,grade='1',schoolId='11111001')=>({id:date+'_student',data:()=>({schoolId,studentId:'student',class:grade,date,present})});
const attendanceArgs={schoolId:'11111001',grade:'1',studentId:'student',asOf:'2026-11-27'};
assert.deepEqual(summarizeAnnualAttendance({...attendanceArgs,docs:[attendanceDoc('2026-04-14',true),attendanceDoc('2026-04-15',false),attendanceDoc('2026-04-13',true),attendanceDoc('2026-04-16',true,'2'),attendanceDoc('2026-12-01',true)]}),{present:1,absent:1,leave:0,recorded:2,excluded:3,duplicates:0,conflicts:0});
assert.equal(summarizeAnnualAttendance({...attendanceArgs,docs:[]}).recorded,0);
assert.throws(()=>summarizeAnnualAttendance({...attendanceArgs,docs:[attendanceDoc('2026-04-15',true,'1','22222002')]}),/identity mismatch/);
assert.throws(()=>summarizeAnnualAttendance({...attendanceArgs,docs:[attendanceDoc('2026-04-15',true),attendanceDoc('2026-04-15',false)]}),/identity mismatch/);

const legacyDaily=(id,date,status,extra={})=>({id,data:()=>({schoolId:'11111001',date,className:'कक्षा १',academicYear:'2083',section:'',attendanceType:'daily',subject:null,students:[{studentId:'student',studentName:'Synthetic Student',status,remark:''}],totalStudents:1,presentCount:Number(status==='present'),absentCount:Number(status==='absent'),leaveCount:Number(status==='leave'),...extra})});
const mergedAttendance=summarizeAnnualAttendance({...attendanceArgs,docs:[attendanceDoc('2026-04-14',true),attendanceDoc('2026-04-15',false)],legacyDocs:[legacyDaily('a','2026-04-14','present'),legacyDaily('b','2026-04-15','leave'),legacyDaily('c','2026-04-16','leave'),legacyDaily('d','2026-04-17','absent'),legacyDaily('e','2026-04-18','present',{attendanceType:'subject',subject:'Math'}),legacyDaily('f','2026-04-19','present',{section:'B'}),legacyDaily('g','2026-04-20','present',{academicYear:'2082'})]});
assert.deepEqual(mergedAttendance,{present:1,absent:1,leave:1,recorded:3,excluded:0,duplicates:1,conflicts:1});
assert.throws(()=>summarizeAnnualAttendance({...attendanceArgs,docs:[],legacyDocs:[legacyDaily('bad','2026-04-16','leave',{schoolId:'22222002'})]}),/identity mismatch/);
assert.throws(()=>summarizeAnnualAttendance({...attendanceArgs,docs:[],legacyDocs:[legacyDaily('bad','2026-04-16','leave',{leaveCount:0})]}),/totals mismatch/);
console.log('PASS annual attendance review: native and legacy daily merge, leave, date conflicts, duplicate deduplication, tenant isolation');

import {reviewOperatingDays,annualOperatingDaysText} from './primary-assessment-annual-review.mjs';
const fullDaily={present:18,absent:1,leave:1,recorded:20,conflicts:0};
assert.equal(reviewOperatingDays(fullDaily,'20','Register p. 12','2026-11-27').percentage,90);
assert.equal(reviewOperatingDays(fullDaily,'21','Register p. 12','2026-11-27').percentage,null);
assert.equal(reviewOperatingDays({...fullDaily,conflicts:1},'20','Register p. 12','2026-11-27').percentage,null);
assert.equal(reviewOperatingDays(fullDaily,'','','2026-11-27'),null);
assert.throws(()=>reviewOperatingDays(fullDaily,'20','','2026-11-27'),/Invalid operating/);
assert.throws(()=>reviewOperatingDays(fullDaily,'366','Register','2026-11-27'),/Invalid operating/);
assert.throws(()=>reviewOperatingDays(fullDaily,'20','Register','2026-04-15'),/Invalid operating/);
assert.throws(()=>reviewOperatingDays(fullDaily,'2.5','Register','2026-11-27'),/Invalid operating/);
assert.match(annualOperatingDaysText(reviewOperatingDays(fullDaily,'20','Register p. 12','2026-11-27')),/90\.00%/);

import {reviewLocalAnnualGrade} from './primary-assessment-annual-review.mjs';
const localAnnualRow=(total,entered,scoreSum,sourceAvailable=true)=>({stage:'assessment',total,entered,scoreSum,sourceAvailable});
assert.equal(reviewLocalAnnualGrade({grade:'1',expected:2,rows:[localAnnualRow(2,2,7)]}).grade,'A');
assert.equal(reviewLocalAnnualGrade({grade:'5',expected:2,rows:[localAnnualRow(2,2,7)]}).grade,'A (3.6)');
// Exactly 90% in Classes 1–3 is A* (V46 rule ≥90%).
assert.equal(reviewLocalAnnualGrade({grade:'2',expected:10,rows:[localAnnualRow(10,10,36)]}).grade,'A*');
assert.equal(reviewLocalAnnualGrade({grade:'4',expected:10,rows:[localAnnualRow(10,10,36)]}).grade,'A+ (4.0)');
assert.equal(reviewLocalAnnualGrade({grade:'4',expected:2,rows:[localAnnualRow(2,1,4)]}).grade,'');
assert.equal(reviewLocalAnnualGrade({grade:'4',expected:2,rows:[localAnnualRow(2,0,null,false)]}).grade,'');
assert.throws(()=>reviewLocalAnnualGrade({grade:'4',expected:3,rows:[localAnnualRow(2,2,8)]}),/count mismatch/);
assert.throws(()=>reviewLocalAnnualGrade({grade:'4',expected:2,rows:[localAnnualRow(2,2,9)]}),/score/);
for(const label of ['मातृभाषा/स्थानीय विषय','मातृभाषा वा स्थानीय विषय वा अन्य','Mother Tongue or Local Subject or Other'])assert.equal(primarySubjectKey(label),'hamrodhunibeshi');
assert.equal(primarySubjectKey('सामाजिक अध्ययन तथा मानवमूल्य शिक्षा'),'socialstudies');
assert.equal(primarySubjectKey('नेपाली भाषा'),'nepali');
assert.equal(primarySubjectKey('Health, Physical and Creative Arts'),'healthphysicalcreativeart');

import {annualAnnexPrintModel} from './primary-assessment-annual-review.mjs';
const mockAnnex={grade:'1',schoolId:'11111001',schoolProfile:{nameNepali:'नमुना विद्यालय',addressNepali:'नमुना ठेगाना'},studentName:'Synthetic Student',rollNo:'12',year:'2083',attendance:{present:2,absent:0,leave:0,recorded:2,conflicts:0,duplicates:0},operating:{operatingDays:2,source:'Register',percentage:100},officialAssessmentApproved:false,rows:Array.from({length:5},(_,i)=>[i+1,'subject',160,10,'10 / 10','A','review'])};
const annex2=annualAnnexPrintModel(mockAnnex);assert.equal(annex2.headers.length,4);assert.equal(annex2.rows.length,5);assert.equal(annex2.rows[3][1],'हाम्रो सेरोफेरो');assert.ok(annex2.metadataLines.join(' ').includes('नमुना ठेगाना'));assert.ok(annex2.metadataLines.join(' ').includes('१००.००%'));assert.ok(annex2.footerLines.join(' ').includes('प्रधानाध्यापक'));
const annex4=annualAnnexPrintModel({...mockAnnex,grade:'5',rows:Array.from({length:7},(_,i)=>[i+1,'subject',5,30,'30 / 30','A (3.6)','review'])});assert.equal(annex4.headers.length,6);assert.equal(annex4.rows.length,7);assert.equal(annex4.rows[6][1],'मातृभाषा वा स्थानीय विषय वा अन्य');assert.equal(annex4.rows[0][3],'३०');assert.throws(()=>annualAnnexPrintModel({...mockAnnex,officialAssessmentApproved:true}));

import {summarizeClassDraftCoverage} from './primary-assessment-draft-export.mjs';
const mkCoverage=(studentId,saved,completed)=>({studentId,officialAssessmentApproved:false,stageCoverage:[{stage:'assessment',expected:2,completed,saved}]});
const coverageBatch={studentCount:3,officialAssessmentApproved:false,reports:[mkCoverage('a',true,2),mkCoverage('b',true,1),mkCoverage('c',false,0)]};
assert.deepEqual(summarizeClassDraftCoverage(coverageBatch)[0],{stage:'assessment',students:3,saved:2,complete:1,partial:1,blank:1,entered:3,expected:6,coveragePercent:50});
assert.throws(()=>summarizeClassDraftCoverage({...coverageBatch,reports:[mkCoverage('a',true,2),mkCoverage('a',true,1),mkCoverage('c',false,0)]}),/identity/);
assert.throws(()=>summarizeClassDraftCoverage({...coverageBatch,reports:[mkCoverage('a',true,2),mkCoverage('b',false,1),mkCoverage('c',false,0)]}),/coverage/);

import {subjectCoveragePlan,classSubjectCoverageWorkbook} from './primary-assessment-draft-export.mjs';
const coverageModel={key:'hamrodhunibeshi',grade:'1',schoolId:'11111001',subjectId:'local',subjectName:'Local',writeAuthorized:false,officialAssessmentApproved:false,themes:[{theme:'One',count:2,fullMarks:8,sourceRows:[{title:'A'},{title:'B'}]},{theme:'Two',count:1,fullMarks:4}]};
const plan=subjectCoveragePlan(coverageModel,2);assert.equal(plan.plannedReads,2);assert.equal(plan.themes[1].available,false);assert.equal(plan.themes[1].expected,1);
assert.throws(()=>subjectCoveragePlan({...coverageModel,themes:Array.from({length:10},()=>coverageModel.themes[0])},1500),/12000/);
assert.throws(()=>subjectCoveragePlan(coverageModel,0),/scope/);
const coverageFile=classSubjectCoverageWorkbook({officialAssessmentApproved:false,rows:[{theme:'Two',stage:'assessment',students:2,available:false,expected:2}]},coverageModel);assert.match(coverageFile.filename,/\.xlsx$/);assert.match(new TextDecoder().decode(await coverageFile.blob.arrayBuffer()),/Source unavailable/);

import {summarizeMigratedAssessmentEvidence,migratedAssessmentEvidenceText} from './primary-assessment-annual-review.mjs';
{
 const scope={schoolId:'11111001',grade:'1',studentId:'student'};
 const ordinary={...scope,year:'2083',readOnly:true,officialAssessmentApproved:false,historical:2,rows:[{subject:'गणित',stage:''},{subject:'गणित',stage:'regular'},{subject:'नेपाली',stage:'support'}]};
 const indicators={...ordinary,historical:1,rows:[{subject:'हाम्रो सेरोफेरो',stage:'regular'}]};
 const evidence=summarizeMigratedAssessmentEvidence({...scope,ordinary,indicators});
 assert.equal(evidence.observations,3);assert.equal(evidence.indicatorBlocks,1);assert.equal(evidence.excludedHistorical,3);assert.equal(evidence.includedInGrade,false);
 assert.deepEqual(evidence.rows[0],{kind:'observations',subject:'गणित',regular:1,support:0,unspecified:1});
 assert.match(migratedAssessmentEvidenceText(evidence),/not graded/);
 assert.throws(()=>summarizeMigratedAssessmentEvidence({...scope,ordinary,indicators:{...indicators,schoolId:'22222002'}}),/identity/);
 assert.throws(()=>summarizeMigratedAssessmentEvidence({...scope,ordinary,indicators:null}),/scope/);
 const upper={...scope,grade:'4'};
 assert.equal(summarizeMigratedAssessmentEvidence({...upper,ordinary:{...ordinary,grade:'4'},indicators:null}).indicatorBlocks,null);
}

// Exact CDC reference is read-only and does not replace working source rows or draft identity.
{
 let total=0;
 for(const theme of catalogue.rows['4:english']){
  const rows=v46LanguageHealthThemeRows('4','english',theme.theme,theme.count);
  const model={grade:'4',key:'english',writeAuthorized:false,officialAssessmentApproved:false,themes:[{...theme,sourceRows:rows}]};
  const before=JSON.stringify(model.themes[0].sourceRows);
  const slots=draftThemeSlots(model,0);
  assert.equal(slots.length,theme.count);
  assert.ok(slots.every((s,i)=>s.cdcReference?.page===theme.page&&s.cdcReference.text&&s.sourceText===rows[i]));
  assert.equal(JSON.stringify(model.themes[0].sourceRows),before);
  assert.ok(draftThemeSlots({...model,themes:[{...model.themes[0],sourceRows:rows.map((r,i)=>i===0?{...r,title:'Changed legacy row'}:r)}]},0).every(s=>!s.cdcReference));
  if(theme.page===48)assert.equal(slots[0].cdcReference.text,'Recognise familiar words and basic phrases, and expressions related to themselves.');
  total+=slots.length;
 }
 assert.equal(total,73);
 console.log('PASS CDC Grade 4 English 73 read-only reference indicators, unchanged draft source identity');
}

{
 let total=0;
 for(const theme of catalogue.rows['5:english']){
  const rows=v46LanguageHealthThemeRows('5','english',theme.theme,theme.count);
  const model={grade:'5',key:'english',writeAuthorized:false,officialAssessmentApproved:false,themes:[{...theme,sourceRows:rows}]};
  const before=JSON.stringify(model.themes[0].sourceRows);
  const slots=draftThemeSlots(model,0);
  assert.equal(slots.length,theme.count);
  assert.ok(slots.every((s,i)=>s.cdcReference?.page===theme.page&&s.cdcReference.text&&s.sourceText===rows[i]));
  assert.equal(JSON.stringify(model.themes[0].sourceRows),before);
  assert.ok(draftThemeSlots({...model,themes:[{...model.themes[0],sourceRows:rows.map((r,i)=>i===0?{...r,title:'Changed legacy row'}:r)}]},0).every(s=>!s.cdcReference));
  if(theme.page===64)assert.equal(slots[0].cdcReference.text,'Respond to simple questions in areas of immediate needs or on familiar topics.');
  if(theme.page===65)assert.equal(slots[4].cdcReference.skill,'Reading');
  if(theme.page===79)assert.equal(slots[3].cdcReference.text,'rite paragraph expressing argument.');
  total+=slots.length;
 }
 assert.equal(total,83);
 console.log('PASS CDC Grade 5 English 83 read-only reference indicators, unchanged draft source identity');
}

// The Nepali comparison layer must not mutate sourceRows or change rating identities.
for(const grade of ['4','5']){
 let total=0;
 for(const theme of catalogue.rows[grade+':nepali']){
  const rows=v46LanguageHealthThemeRows(grade,'nepali',theme.theme,theme.count);
  const model={grade,key:'nepali',writeAuthorized:false,officialAssessmentApproved:false,themes:[{...theme,sourceRows:rows}]};
  const before=JSON.stringify(model.themes[0].sourceRows);
  const slots=draftThemeSlots(model,0);
  assert.equal(slots.length,6);
  assert.deepEqual(slots.map(s=>s.cdcReference?.skill),['सुनाइ','बोलाइ','पढाइ','लेखाइ','शब्दभण्डार','भाषिक संरचना']);
  assert.ok(slots.every((s,i)=>s.sourceText===rows[i]&&s.cdcReference.page===theme.page&&s.cdcReference.text));
  assert.equal(JSON.stringify(model.themes[0].sourceRows),before);
  assert.ok(draftThemeSlots({...model,themes:[{...model.themes[0],sourceRows:rows.map((r,i)=>i===0?{...r,title:'Changed row'}:r)}]},0).every(s=>!s.cdcReference));
  if(theme.page===18)assert.equal(slots[0].cdcReference.text,'सुनाइ पाठका आधारमा छलफल गर्न');
  if(theme.page===47)assert.equal(slots[5].cdcReference.text,'पुरुष र आदर सङ्गतियुक्त वाक्य पहिचान र प्रयोग गर्न');
  total+=slots.length;
 }
 assert.equal(total,90);
}
console.log('PASS upper-primary Nepali 180 CDC source comparisons, stable draft identities');

for(const grade of ['4','5']){
 let total=0;
 for(const theme of catalogue.rows[grade+':mathematics']){
  const rows=v46MathThemeRows(grade,theme.theme,theme.count);
  const model={grade,key:'mathematics',writeAuthorized:false,officialAssessmentApproved:false,themes:[{...theme,sourceRows:rows}]};
  const before=JSON.stringify(rows),slots=draftThemeSlots(model,0);
  assert.equal(slots.length,theme.count);
  assert.ok(slots.every((s,i)=>s.sourceText===rows[i]&&s.cdcReference?.text));
  assert.equal(JSON.stringify(rows),before);
  assert.ok(draftThemeSlots({...model,themes:[{...model.themes[0],sourceRows:rows.map((r,i)=>i===0?{...r,achievement:'Changed row'}:r)}]},0).every(s=>!s.cdcReference));
  if(theme.theme==='ज्यामिति')assert.match(slots.at(-1).cdcReference.text,/षड्मुखा/);
  if(grade==='5'&&theme.theme==='अङ्कगणित'){assert.equal(slots[7].cdcReference.page,87);assert.equal(slots[8].cdcReference.page,88);assert.ok(slots[0].cdcReference.sourceNote);}
  total+=slots.length;
 }
 assert.equal(total,30);
}
console.log('PASS upper-primary math 60 CDC source comparisons with unchanged working rows and source page exception');

for(const grade of ['4','5']){
 let total=0;
 for(const theme of catalogue.rows[grade+':socialstudies']){
  const rows=v46SocialThemeRows(grade,theme.theme,theme.count);
  const model={grade,key:'socialstudies',writeAuthorized:false,officialAssessmentApproved:false,themes:[{...theme,sourceRows:rows}]};
  const before=JSON.stringify(rows),slots=draftThemeSlots(model,0);
  assert.equal(slots.length,theme.count);
  assert.ok(slots.every((s,i)=>s.sourceText===rows[i]&&s.cdcReference?.page===theme.page&&s.cdcReference.text&&!/[a-zA-Z]/.test(s.cdcReference.text)));
  assert.equal(JSON.stringify(rows),before);
  assert.ok(draftThemeSlots({...model,themes:[{...model.themes[0],sourceRows:rows.map((r,i)=>i===0?{...r,title:'Changed row'}:r)}]},0).every(s=>!s.cdcReference));
  if(theme.page===92)assert.equal(slots[0].cdcReference.text,'निकट छिमेकीहरूको सम्बन्ध पहिचान गरी सहयोग आदानप्रदान गर्न');
  if(theme.page===105)assert.equal(slots.at(-1).cdcReference.text,'नेपालको नक्सा अध्ययन र प्रयोग गर्न');
  total+=slots.length;
 }
 assert.equal(total,32);
}
console.log('PASS upper-primary social studies 64 Nepali CDC source comparisons and stable draft rows');

for(const grade of ['4','5']){
 let total=0;
 for(const theme of catalogue.rows[grade+':science']){
  const rows=v46ScienceThemeRows(grade,theme.theme,theme.count);
  const model={grade,key:'science',writeAuthorized:false,officialAssessmentApproved:false,themes:[{...theme,sourceRows:rows}]};
  const before=JSON.stringify(rows),slots=draftThemeSlots(model,0);
  assert.equal(slots.length,theme.count);
  assert.ok(slots.every((s,i)=>s.sourceText===rows[i]&&s.cdcReference?.text));
  assert.equal(JSON.stringify(rows),before);
  assert.ok(draftThemeSlots({...model,themes:[{...model.themes[0],sourceRows:rows.map((r,i)=>i===0?{...r,achievement:'Changed row'}:r)}]},0).every(s=>!s.cdcReference));
  if(grade==='4'&&theme.theme==='पदार्थ'){assert.equal(slots[12].cdcReference.page,111);assert.equal(slots[13].cdcReference.page,112);}
  if(grade==='5'&&theme.theme==='दैनिक जीवनमा शक्ति'){assert.match(slots[1].cdcReference.text,/दीप्त र अदीप्त/);assert.equal(slots[1].cdcReference.reviewRequired,true);assert.match(slots[1].sourceText.achievement,/दृश्य र अदृश्य/);}
  total+=slots.length;
 }
 assert.equal(total,49);
}
console.log('PASS upper-primary science 98 CDC comparison rows, split source page and light-outcome review warning, unchanged draft identity');

for(const grade of ['4','5']){
 let total=0;
 for(const theme of catalogue.rows[grade+':healthphysicalcreativeart']){
  const rows=v46LanguageHealthThemeRows(grade,'healthphysicalcreativeart',theme.theme,theme.count);
  const model={grade,key:'healthphysicalcreativeart',writeAuthorized:false,officialAssessmentApproved:false,themes:[{...theme,sourceRows:rows}]};
  const before=JSON.stringify(rows),slots=draftThemeSlots(model,0);
  assert.equal(slots.length,theme.count);
  assert.ok(slots.every((s,i)=>s.sourceText===rows[i]&&s.cdcReference?.page===theme.page&&s.cdcReference.text));
  assert.equal(JSON.stringify(rows),before);
  assert.ok(draftThemeSlots({...model,themes:[{...model.themes[0],sourceRows:rows.map((r,i)=>i===0?{...r,title:'Changed row'}:r)}]},0).every(s=>!s.cdcReference));
  if(theme.page===123)assert.equal(slots[0].cdcReference.text,'शरीरको हेरचाह र सरसफाइको आवश्यकता बताउन');
  if(theme.page===129){assert.match(slots[6].cdcReference.text,/झुन्डिने/);assert.equal(slots[6].cdcReference.reviewRequired,true);}
  if(theme.page===148)assert.match(slots.at(-1).cdcReference.text,/एकल तथा समूहमा/);
  total+=slots.length;
 }
 assert.equal(total,grade==='4'?86:88);
}
console.log('PASS upper-primary health and arts 174 source comparison rows; unchanged working draft identities');

// Independently inspected CDC 2076 PDF page 60 (printed 7); no old rubric changes.
{
 const ref=assessmentThemeReference({catalogue,grade:'1',subject:'mathematics'});
 const theme=ref.rows.find(r=>r.theme==='सञ्चार प्रविधि र बजार');
 assert.equal(theme.count,2);assert.equal(theme.fullMarks,8);
 const model={grade:'1',key:'mathematics',writeAuthorized:false,officialAssessmentApproved:false,themes:[theme]};
 const before=JSON.stringify(theme.sourceRows),slots=draftThemeSlots(model,0);
 assert.equal(slots.length,2);assert.ok(slots.every((s,i)=>s.sourceText===theme.sourceRows[i]&&s.cdcReference?.edition==='2076'&&s.cdcReference.page===60&&s.cdcReference.criteria.length===4));
 assert.match(slots[0].cdcReference.criteria[1],/रुपियाँका सबै/);
 assert.match(slots[1].cdcReference.criteria[3],/शिक्षकको सहयोगमा/);
 assert.equal(JSON.stringify(theme.sourceRows),before);
 const changed=theme.sourceRows.map((r,i)=>i===0?{...r,criteria:r.criteria.map((c,j)=>j===0?['Changed','Changed']:c)}:r);
 assert.ok(draftThemeSlots({...model,themes:[{...theme,sourceRows:changed}]},0).every(s=>!s.cdcReference));
 console.log('PASS grade 1 math market source comparison: 2 outcomes and 8 level descriptors; original draft rows unchanged');
}

// Teacher sees source audit notes through the same verified-assignment worksheet.
// Metadata must not change persisted outcome identities or rating slots.
{
 const grade='3';const subject={schoolId:sid,class:grade,name:'नेपाली',active:true};
 const assignment={schoolId:sid,classId:grade,subjectId:'nep',uid:actor.uid,active:true};
 const lowerApi={...api,getDocFromServer:async p=>{if(p===school)return doc(sid,{id:sid,active:true});if(p===school+'/members/'+actor.uid)return doc(actor.uid,{uid:actor.uid,schoolId:sid,role:'teacher',active:true});if(p===school+'/subjects/nep')return doc('nep',subject);if(p===school+'/teacher_assignments/'+sid+':teacher1:3:nep')return doc('a',assignment);throw Error('Unexpected document read '+p)},getDocsFromServer:async q=>{if(q.path===school+'/subjects')return {docs:[doc('nep',subject)]};if(q.path===school+'/students')return {docs:[doc('s1',{schoolId:sid,class:grade,name:'Student',active:true})]};throw Error('Unexpected collection')}};
 const ref=assessmentThemeReference({catalogue,grade,subject:'nepali'});
 const lower=await loadPrimaryTeacherWorksheet({...args,grade,api:lowerApi,assertCurrent:()=>{}});
 for(const [i,theme] of lower.themes.entries()){
  assert.equal(theme.alternateSourceUrl,ref.rows[i].alternateSourceUrl);assert.equal(theme.alternateSourcePage,ref.rows[i].alternateSourcePage);assert.equal(theme.sourceCountNote,ref.rows[i].sourceCountNote);assert.deepEqual(theme.sourceRows,ref.rows[i].sourceRows);
  assert.equal(draftThemeSlots(lower,i).length,theme.count);
 }
 assert.match(lower.themes.at(-1).sourceCountNote,/मिलान बाँकी/);
 assert.equal(lower.themes.at(-1).count,22);
 assert.equal(lower.officialAssessmentApproved,false);
 const markup=readFileSync(new URL('./primary-assessment.html',import.meta.url),'utf8');
 assert.match(markup,/id="teacherAlternateSource" hidden/);assert.match(markup,/id="teacherSourceNote" class="note" role="status" hidden/);
 console.log('PASS verified teacher worksheet carries CDC source page and discrepancy notes without modifying existing draft rows');
}

// V46 actual registered English subject labels (ops/v46-mobile-10133-update-notice,
// 214f24423d93ef2c70612aa9dffb9b41323d1151 index.html ledgerSubjectOrder and local alias).
// Preserve exact registered names and IDs: only select the known assessment form.
for(const [name,key] of [['Serophero','serophero'],['Hamro Serofero','serophero'],['Hamro Dhunibeshi','hamrodhunibeshi'],['Hamro Dhunibesi','hamrodhunibeshi'],['Science & Technology','science'],['Social Studies & Human Value Education','socialstudies'],['Health Physical & Creative Art','healthphysicalcreativeart']])assert.equal(primarySubjectKey(name),key,name);
assert.equal(primarySubjectKey('Computer Science'),null,'Never substitute a different CDC subject');
assert.equal(primarySubjectKey('Environment Science'),null,'Never invent an assessment source');
console.log('PASS V46 registered subject spelling parity, no guessed curriculum');
