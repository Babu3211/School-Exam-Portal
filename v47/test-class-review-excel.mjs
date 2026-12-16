import assert from 'node:assert/strict';
import {buildClassReviewExcel} from './class-review-excel.mjs';
const review={format:'smss-v47-class-mark-review-v1',schoolId:'12345',classId:'9',subjectId:'computer',examId:'final',rosterCount:2,componentLimits:[{key:'theory',name:'Theory',fullMarks:36},{key:'practical',name:'Practical',fullMarks:10}],entries:[{studentId:'s1',isAbsent:false,values:{theory:34,practical:9},totalObtained:43},{studentId:'s2',isAbsent:true,values:null,totalObtained:0}],writeAuthorized:false,publicationAllowed:false};
const workbook=buildClassReviewExcel({json:JSON.stringify(review),studentNames:{s1:'Student One',s2:'Student Two'}});
assert.equal(workbook.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const bytes=new Uint8Array(await workbook.arrayBuffer());
assert.equal(String.fromCharCode(...bytes.slice(0,4)),'PK\u0003\u0004');
assert.ok(bytes.length>500);
assert.throws(()=>buildClassReviewExcel({json:JSON.stringify({...review,publicationAllowed:true})}),/read-only review/);
assert.throws(()=>buildClassReviewExcel({json:JSON.stringify({...review,entries:[review.entries[0],review.entries[0]]})}),/duplicate review student/);
assert.throws(()=>buildClassReviewExcel({json:JSON.stringify({...review,entries:[{...review.entries[0],values:{theory:37,practical:9},totalObtained:46},review.entries[1]]})}),/exceed configured limits/);
assert.throws(()=>buildClassReviewExcel({json:JSON.stringify({...review,entries:[review.entries[0],{...review.entries[1],totalObtained:null}]})}),/Invalid absent student/);
assert.throws(()=>buildClassReviewExcel({json:JSON.stringify({...review,entries:[{...review.entries[0],totalObtained:44},review.entries[1]]})}),/total mismatch/);
console.log('V47 class marks review exports genuine XLSX with dynamic limits, absence, duplicates and totals validated');

 // The persisted v1 review total remains the sum of component fields for
 // compatibility/integrity. The human-facing primary obtained mark is the
 // score alone, never count + score. No persisted record is rewritten.
 {
  const {teacherDraftReviewExcel}=await import('./teacher-draft-review-excel.mjs');
  const parts=[{key:'custom_count',name:'No. of Learning Achievement',fullMarks:33},{key:'custom_score',name:'Obtained Learning Achievement',fullMarks:132}];
  const row={studentId:'s1',isAbsent:false,values:{custom_count:5,custom_score:17},totalObtained:22};
  for(const classId of ['1','2','3','4','5']){
   const primary={...review,classId,componentLimits:parts,entries:[row,review.entries[1]]};
   const xml=new TextDecoder().decode(await buildClassReviewExcel({json:JSON.stringify(primary)}).arrayBuffer());
   assert.match(xml,/<c r="H2"><v>17<\/v><\/c>/);
   assert.match(xml,/<c r="H3"><v>0<\/v><\/c>/);
   const teacher={schoolId:'12345',classId,subjectId:'math',examId:'1st',teacherUid:'teacher',revision:1,rosterCount:2,components:parts,entries:[{...row,studentName:'Student One'},{...review.entries[1],studentName:'Student Two'}],found:true,reviewOnly:true,publicationAllowed:false,officialMarksWritten:false};
   const x=new TextDecoder().decode(await teacherDraftReviewExcel(teacher).blob.arrayBuffer());
   assert.match(x,/<c r="L2"><v>17<\/v><\/c>/);
   const invalid={...row,values:{custom_count:5,custom_score:21},totalObtained:26};
   assert.throws(()=>buildClassReviewExcel({json:JSON.stringify({...primary,entries:[invalid,review.entries[1]]})}),/within count/);
   assert.throws(()=>teacherDraftReviewExcel({...teacher,entries:[{...invalid,studentName:'Student One'},teacher.entries[1]]}),/within count/);
   assert.throws(()=>buildClassReviewExcel({json:JSON.stringify({...primary,entries:[{...row,totalObtained:17},review.entries[1]]})}),/total mismatch/);
  }
  assert.equal(row.totalObtained,22);
  console.log('PASS primary Classes 1–5 Admin and Teacher review XLSX: score only, count×4 validation, persisted total unchanged');
 }

const metadataXml=new TextDecoder().decode(await buildClassReviewExcel({json:JSON.stringify(review),termLabel:'Final Term'}).arrayBuffer());
assert.match(metadataXml,/Term ID/);assert.match(metadataXml,/Term Label/);assert.match(metadataXml,/final/);assert.match(metadataXml,/Final Term/);
const customReview={...review,examId:'custom_123456789abc'};
const customXml=new TextDecoder().decode(await buildClassReviewExcel({json:JSON.stringify(customReview),termLabel:'Unit Test'}).arrayBuffer());
assert.match(customXml,/custom_123456789abc/);assert.match(customXml,/Unit Test/);
assert.throws(()=>buildClassReviewExcel({json:JSON.stringify(customReview)}),/Verified custom exam term label/);
console.log('PASS class review XLSX exports selected Term ID and verified label, including custom terms');
