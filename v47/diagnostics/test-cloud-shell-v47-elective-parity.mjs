// Offline self-test for cloud-shell-v47-elective-parity.mjs (no network).
import assert from 'node:assert/strict';
import {analyze,slotOf,v46Choice} from './cloud-shell-v47-elective-parity.mjs';
import {enc,subjectKey,subjectDocId,SID} from './cloud-shell-v46-to-v47-migrate.mjs';
const F=o=>Object.fromEntries(Object.entries(o).map(([k,v])=>[k,enc(v)]));
const D=(id,o)=>({id,fields:F(o)});
export function selfTest(){
 assert.equal(slotOf('ऐच्छिक प्रथम: अतिरिक्त गणित'),'optionalSubject1');
 assert.equal(slotOf('ऐच्छिक द्वितीय: कम्प्युटर'),'optionalSubject2');
 assert.equal(slotOf('Science'),'');
 assert.equal(v46Choice({optionalI:'X'},'optionalSubject1'),'X');
 const OM='ऐच्छिक प्रथम: अतिरिक्त गणित',ENV='ऐच्छिक प्रथम: वातावरण विज्ञान',SCI='Science';
 const om=subjectDocId('10',subjectKey(OM)),sci=subjectDocId('10',subjectKey(SCI)),env=subjectDocId('10',subjectKey(ENV));
 const comp=[{name:'Theory',fullMarks:75},{name:'Internal',fullMarks:25}];
 const v46={
  students:[D('s1',{studentName:'A',class:'10',rollNo:1,optionalSubject1:OM}),D('s2',{studentName:'B',class:'10',rollNo:2,optionalSubject1:ENV}),D('s3',{studentName:'C',class:'10',rollNo:3,optionalI:ENV})],
  classes:[D('c1',{className:'10',subject:OM,creditHour:4,active:true}),D('c2',{className:'10',subject:ENV,creditHour:4,active:true}),D('c3',{className:'10',subject:SCI,creditHour:5,active:true})],
  mark_settings:[D('m1',{classGroup:'9-10',subject:OM,components:comp}),D('m2',{classGroup:'9-10',subject:ENV,components:comp}),D('m3',{classGroup:'9-10',subject:SCI,components:comp})],
  exams:[D('e1',{className:'10',termKey:'first',academicYear:'2083'})],
  marks:[D('k1',{studentId:'s1',examId:'e1',className:'10',termKey:'first',academicYear:'2083',subject:SCI,assessmentType:'marks',scores:[{name:'Theory',obtained:50}]}),
         D('k2',{studentId:'s2',examId:'e1',className:'10',termKey:'first',academicYear:'2083',subject:ENV,assessmentType:'marks',scores:[{name:'Theory',obtained:40}]})]
 };
 const v47={
  students:[D('s1',{name:'A',class:'10',schoolId:SID,optionalSubject1:OM}),D('s2',{name:'B',class:'10',schoolId:SID,optionalSubject1:ENV}),D('s3',{name:'C',class:'10',schoolId:SID})],
  subjects:[D(om,{schoolId:SID,class:'10',name:OM,active:true}),D(sci,{schoolId:SID,class:'10',name:SCI,active:true})],
  mark_settings:[D('10_'+om+'_1st',{id:'10_'+om+'_1st',schoolId:SID,classId:'10',subjectId:om,examId:'1st',active:true,components:[]})],
  exams:[D('e1',{class:'10',term:'1st'})],
  marks:[D('k1',{studentId:'s1',examId:'e1',class:'10',term:'1st',subject:SCI,subjectId:sci,scores:[{name:'Theory',obtained:50}]})]
 };
 const a=analyze({v46,v47});
 const names=[...a.writes.keys()].map(n=>n.split('/schools/'+SID+'/')[1]);
 assert.ok(names.includes('subjects/'+env),'creates missing elective subject');
 assert.ok(names.includes('mark_settings/10_'+env+'_1st'),'creates elective setting');
 assert.ok(names.includes('mark_settings/10_'+sci+'_1st'),'creates science setting');
 assert.ok(!names.includes('mark_settings/10_'+om+'_1st'),'keeps existing setting');
 assert.ok(names.includes('marks/k2'),'creates missing mark');
 assert.equal(a.writes.get([...a.writes.keys()].find(n=>n.endsWith('marks/k2'))).fields.subjectId.stringValue,env);
 assert.ok(!names.includes('marks/k1'),'does not touch existing mark');
 assert.ok(a.report.some(l=>l.includes('STUDENT CHOICE DIFFERS')),'reports s3 choice (optionalI) missing in V47');
 console.log('SELF-TEST PASS',names.length,'planned creates');
}
