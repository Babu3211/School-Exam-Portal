import assert from 'node:assert/strict';
import {renderIemisGradeSheetPrint,createIemisGradeSheetPrinter,combineTerminalGradeSheets,schoolWatermarkTile} from './iemis-grade-sheet-print-preview.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';
import {previewIemisGradeSheet} from './iemis-grade-sheet-preview.mjs';
const students=[{id:'s1',nameEnglish:'<script>alert(1)</script>'}];
const subjects=[{id:'english',name:'English & <Science>',creditHour:4}];
const schema=iemisEntrySchema('1','first','English & <Science>');
const draft={values:Object.fromEntries(schema.filter(x=>!x.readonly).map(x=>[x.key,x.key==='count'?'10':x.key==='obtained'?'35':String(x.max)])),isAbsent:false,incompatible:false};
const args={school:{nameEnglish:'<img src=x onerror=alert(1)>',addressEnglish:'Main & School Road'},classNo:'1',term:'1st',students,subjects,draftsBySubject:{english:{s1:draft}},studentId:'s1'};
const result=renderIemisGradeSheetPrint(args);
assert.equal(result.ready,true);
for(const scope of [{academicYear:'2082'},{academicYear:'2083',term:'3rd'}]){
 const html=renderIemisGradeSheetPrint({...args,...scope}).html;
 assert.ok(html.includes('<td>English &amp; &lt;Science&gt;</td><td>4</td>'));
 assert.doesNotMatch(html,/Total Credit Hours/);
}
const sheet=previewIemisGradeSheet(args).student;
const summary=sheet.subjects[0].summary;
const sourceGrade=summary.totalGrade.grade;
// Class I–V uses the V46 2083 primary layout: Subjects | CH | GP | Grade | Remarks.
assert.match(result.html,/<th>S\.N\.<\/th><th>Subjects<\/th><th>CH<\/th><th>Grade Point \(GP\)<\/th><th>Grade<\/th><th>Remarks<\/th>/);
assert.match(result.html,new RegExp('<td>'+summary.totalGrade.point.toFixed(1)+'</td><td><b>'+sourceGrade.replace('+','\\+')+'</b></td><td>'+summary.totalGrade.remark.toUpperCase()+'</td>'));
assert.match(result.html,new RegExp('GRADE POINT AVERAGE \\(GPA\\): '+(Number.isFinite(sheet.gpa)?sheet.gpa.toFixed(2):'Missing')));
assert.match(result.html,/One Credit Hour equals 26 hours/);
assert.doesNotMatch(result.html,/Internal Grade|Theory Grade/);
assert.doesNotMatch(result.html,/PREVIEW ONLY/);
// IEMIS-style background: the school name from School Settings, repeated across the sheet.
assert.match(result.html,/<div class="wm" aria-hidden="true"><div>/);assert.match(result.html,/\.sheet \.wm\{position:absolute;inset:0;z-index:-1/);
assert.match(result.html,/<main class="sheet" data-watermark="[^"]+" data-term="[^"]+">/);
{const tile=schoolWatermarkTile('A & B <School>');assert.match(tile.svg,/A &amp; B &lt;School&gt;/);assert.ok(tile.width>60&&tile.height===26);}
assert.match(result.html,/NOT VALID FOR OFFICIAL USE/);assert.match(result.html,/@page/);
assert.match(result.html,/Grade Point/);assert.match(result.html,/Remarks/);
assert.match(result.html,/noindex,nofollow/);
assert.doesNotMatch(result.html,/background-repeat:repeat|data:image\/svg\+xml/,'Text watermark prints identically in phone PDF viewers');
assert.match(result.html,/&lt;script&gt;/);assert.match(result.html,/&lt;img/);assert.match(result.html,/English &amp; &lt;Science&gt;/);
assert.doesNotMatch(result.html,/<script>|<img/);
const incomplete=renderIemisGradeSheetPrint({...args,draftsBySubject:{english:{}}});assert.equal(incomplete.ready,true);assert.match(incomplete.html,/INCOMPLETE MARKS/);assert.match(incomplete.html,/GRADE POINT AVERAGE \(GPA\): Missing/);assert.match(incomplete.html,/Missing/);
assert.throws(()=>renderIemisGradeSheetPrint({...args,school:{nameEnglish:''}}),/school name/);
assert.throws(()=>renderIemisGradeSheetPrint({...args,school:{...args.school,addressEnglish:'x'.repeat(251)}}),/Invalid school address/);
assert.throws(()=>renderIemisGradeSheetPrint({...args,school:{...args.school,addressEnglish:42}}),/Invalid school address/);
assert.throws(()=>renderIemisGradeSheetPrint({...args,school:{...args.school,nameEnglish:'x'.repeat(161)}}),/Valid school name/);

for(const classNo of ['1','2','3','4','5','6','7','8','9','10'])for(const [term,v46term] of [['1st','first'],['2nd','second'],['3rd','third'],['final','annual']]){
 const name='English',schema=iemisEntrySchema(classNo,v46term,name);
 const values=Object.fromEntries(schema.filter(field=>!field.readonly).map(field=>[field.key,field.key==='count'?'10':field.key==='obtained'?'35':String(field.max)]));
 const candidate={...args,classNo,term,subjects:[{id:'english',name,creditHour:4}],draftsBySubject:{english:{s1:{values,isAbsent:false,incompatible:false}}}};
 const calculated=previewIemisGradeSheet(candidate);
 const printed=renderIemisGradeSheetPrint(candidate);
 const expectedReady=true;
 assert.equal(calculated.ready,expectedReady,'grade sheet remains visible for class '+classNo+' term '+term);
 assert.equal(printed.ready,expectedReady,'print readiness parity for class '+classNo+' term '+term);
 assert.equal(calculated.complete,true);
 const gpaPrefix=Number(classNo)<=5?'GRADE POINT AVERAGE (GPA): ':'GPA: ';
 if(Number.isFinite(calculated.student.gpa))assert.ok(printed.html.includes(gpaPrefix+calculated.student.gpa.toFixed(2)));
 else assert.ok(printed.html.includes(gpaPrefix+'Missing'),'unavailable GPA must be labelled Missing for class '+classNo+' term '+term);
 assert.ok(printed.html.includes(term==='final'?'@page{size:A4 portrait;margin:10mm}':'@page{size:A5 portrait;margin:6mm}'));
 assert.ok(printed.html.includes(term==='final'?'width:190mm;min-height:276mm':'width:136mm;min-height:197mm'));
 assert.match(printed.html,/border:1\.4mm solid #1000cc/);
 assert.match(printed.html,/border:\.55mm solid #1000cc/);
 assert.match(printed.html,/border-color:#1000cc/);
 assert.match(printed.html,/<div class="wm" aria-hidden="true">/);
 assert.match(printed.html,/NOT VALID FOR OFFICIAL USE/);
 const subject=calculated.student.subjects[0].summary;
 if(Number(classNo)<=5){
  assert.ok(printed.html.includes('<td>'+subject.totalGrade.point.toFixed(1)+'</td><td><b>'+subject.totalGrade.grade+'</b></td>'));
 }else{
 assert.match(printed.html,new RegExp('<td>'+subject.obtained+' / '+subject.full+'</td>'));
 assert.ok(printed.html.includes('<td>'+subject.inGrade.grade+'</td>'));
 assert.ok(printed.html.includes('<td>'+(subject.theoryGrade?.grade??'—')+'</td>'));
 assert.ok(printed.html.includes('<td>'+subject.totalGrade.grade+'</td>'));
 assert.ok(printed.html.includes('<td>'+subject.totalGrade.point+'</td>'));
 }
 {const pre=Number(classNo)<=5?'GRADE POINT AVERAGE (GPA): ':'GPA: ';if(Number.isFinite(calculated.student.gpa))assert.ok(printed.html.includes(pre+calculated.student.gpa.toFixed(2)));else assert.ok(printed.html.includes(pre+'Missing'));}
}



// Class I–V: one marks table (S.N. + 5 columns) plus the V46 grade details table (5 columns).
const bodyRows=result.html.split('<tbody>');
assert.equal(bodyRows.length,3);
assert.equal((bodyRows[1].split('</tbody>')[0].split('</tr>')[0].match(/<td>/g)||[]).length,6,'each printed subject row must match all six headers');
assert.equal((result.html.match(/<th>/g)||[]).length,11,'six subject headers and five grade-details headers');
assert.equal((result.html.match(/\x3ctd>—\x3c\/td>/g)||[]).length,0,'a complete primary sheet has no blank grade');

const bilingual=renderIemisGradeSheetPrint({...args,school:{...args.school,nameNepali:'विद्यालय & <script>',addressNepali:'काठमाडौं & <img>'}});
assert.equal(bilingual.ready,true);
assert.match(bilingual.html,/lang="ne"/);
assert.doesNotMatch(bilingual.html,/विद्यालय &amp; &lt;script&gt;/,'Grade Sheet shows only the English school name');
assert.match(bilingual.html,/काठमाडौं &amp; &lt;img&gt;/);
assert.doesNotMatch(bilingual.html,/<script>|<img>/);
assert.throws(()=>renderIemisGradeSheetPrint({...args,school:{...args.school,nameNepali:123}}),/Invalid Nepali school name/);
assert.throws(()=>renderIemisGradeSheetPrint({...args,school:{...args.school,addressNepali:'x'.repeat(251)}}),/Invalid Nepali school address/);

console.log('V47 offline A4 grade sheet preview escaping, watermark and incomplete-class tests passed');

const cachedArgs=structuredClone(args);
cachedArgs.students[0].studentIemisNo='0000123';
cachedArgs.students[0].symbolNo='SYM<1>';
cachedArgs.students[0].dob='2080-01-01';
const printer=createIemisGradeSheetPrinter(cachedArgs);
const initial=printer('s1');
// Terminal Progress Report Card head: dotted NAME/GRADE/SYMBOL NO./REG. NO. lines.
assert.match(initial.html,/PROGRESS REPORT CARD/);
assert.match(initial.html,/IEMIS REG\. NO\.:<\/td><td class="fill">0000123</);
assert.match(initial.html,/ROLL NO\.:<\/td><td class="fill"><\/td>/);
// Terminal sheets omit Date of Birth; the Final sheet keeps it. Both carry the exam title and issue date.
assert.doesNotMatch(initial.html,/Date of Birth/);
assert.match(initial.html,/FIRST TERMINAL EXAMINATION/);
assert.match(initial.html,/Date of Issue: (?:\d{4}-\d{2}-\d{2} B\.S\.|\.+)/);
assert.match(createIemisGradeSheetPrinter({...structuredClone(cachedArgs),term:'final',issueDate:'2083-12-30'})('s1').html,/Date of Birth: 2080-01-01[\s\S]*Date of Issue: 2083-12-30 B\.S\./);
assert.match(initial.html,/GPA\)?: 3\.60/);
assert.match(initial.html,/print-color-adjust:exact/);
cachedArgs.draftsBySubject.english.s1.values.obtained='0';
cachedArgs.students[0].nameEnglish='Changed after snapshot';
assert.deepEqual(printer('s1'),initial,'Cached print must retain the verified snapshot');
assert.throws(()=>printer('other'),/not in selected class/);
const incompleteCached=createIemisGradeSheetPrinter({...args,draftsBySubject:{english:{}}})('s1');assert.equal(incompleteCached.ready,true);assert.match(incompleteCached.html,/Missing/);assert.match(incompleteCached.html,/GPA\)?: Missing/);
console.log('PASS cached grade-sheet printing: verified roster, immutable snapshot, escaped identifiers, two-decimal GPA and print watermark');

{
 const pairArgs=structuredClone(args);
 pairArgs.students.push({id:'s2',nameEnglish:'Second & Student'});
 pairArgs.draftsBySubject.english.s2=structuredClone(draft);
 const print=createIemisGradeSheetPrinter(pairArgs);
 const pair=combineTerminalGradeSheets(print,['s1','s2'],'1st');
 assert.equal(pair.ready,true);
 assert.match(pair.html,/@page\{size:A4 landscape;margin:6mm\}/);
 assert.match(pair.html,/grid-template-columns:136mm 136mm;gap:8mm/);
 assert.equal((pair.html.match(/<main class="sheet"[^>]*>/g)||[]).length,2);
 assert.equal((pair.html.match(/NOT VALID FOR OFFICIAL USE/g)||[]).length,2);
 for(const id of ['s1','s2']){
  const original=print(id).html.split('<body>')[1].split('</body>')[0];
  assert.ok(pair.html.includes(original),'Original student data and markup unchanged');
 }
 assert.throws(()=>combineTerminalGradeSheets(print,['s1','s1'],'1st'),/distinct/);
 assert.throws(()=>combineTerminalGradeSheets(print,['s1','s2'],'final'),/terminal/);
 assert.throws(()=>combineTerminalGradeSheets(print,['s1','s2'],'2nd'),/Original terminal/);
 assert.equal(combineTerminalGradeSheets(()=>({ready:false}),['s1','s2'],'1st').ready,false);
 console.log('PASS two terminal cards per A4 landscape: original student markup and watermark unchanged');
}

import {renderGradeSheetLayoutSample} from './iemis-grade-sheet-print-preview.mjs';
for(const term of ['1st','final']){
 const sample=renderGradeSheetLayoutSample(term);
 assert.equal(sample.ready,true);assert.match(sample.html,/SAMPLE DESIGN ONLY/);assert.match(sample.html,/NOT VALID FOR OFFICIAL USE/);assert.match(sample.html,/GPA\)?: Missing/);assert.match(sample.html,/Blank layout only/);assert.match(sample.html,/<div class="wm" aria-hidden="true">/);
 assert.ok(sample.html.includes(term==='final'?'@page{size:A4 portrait':'@page{size:A5 portrait'));
 assert.doesNotMatch(sample.html,/GPA: [0-9]|<script/);
}
assert.throws(()=>renderGradeSheetLayoutSample('monthly'));
console.log('PASS blank Terminal and Final design previews reuse the existing renderer, no marks or GPA');

 // Live IEMIS 2083 Grade IX First Term structure, verified 2026-12-06.
 // Synthetic configured annual credits; no real student or source marks embedded.
 {
 const roster=[{id:'fake',nameEnglish:'Synthetic Student'}];
 const subjects=[{id:'opt2',name:'OPT.II COMPUTER SCIENCE',creditHour:4},{id:'eng',name:'English',creditHour:5},{id:'opt1',name:'OPT.I ENVIRONMENT SCIENCE',creditHour:4},{id:'social',name:'Social Studies',creditHour:4},{id:'nep',name:'Nepali',creditHour:5},{id:'science',name:'Science and Technology',creditHour:5},{id:'math',name:'Mathematics',creditHour:5}];
 const draftsBySubject=Object.fromEntries(subjects.map(s=>[s.id,{fake:{values:Object.fromEntries(iemisEntrySchema('9','first',s.name).map(c=>[c.key,String(c.max)])),isAbsent:false,incompatible:false}}]));
 const candidate={school:{nameEnglish:'Synthetic School'},classNo:'9',term:'1st',academicYear:'2083',students:roster,subjects,draftsBySubject,studentId:'fake'};
 const printed=renderIemisGradeSheetPrint(candidate),projection=previewIemisGradeSheet(candidate);
 assert.equal(printed.ready,true);
 const main=printed.html.split('<table class="marks-table">')[1].split('</table>')[0];
 assert.match(main,/<th>S\.N\.<\/th><th>Subjects<\/th><th>CH<\/th><th>Grade<\/th><th>Grade Point\(GP\)<\/th>/);
 assert.match(main,/<td>Nepali<\/td><td>1\.25<\/td><td>A\+<\/td><td>4\.0<\/td>/);
 assert.match(main,/<td>OPT\.II COMPUTER SCIENCE<\/td><td>2\.00<\/td>/);
 assert.doesNotMatch(main,/<b>Total<\/b>/,'No total credit row');assert.match(printed.html,/<div class="remark-box"><b>REMARKS:<\/b>/);
 assert.ok(main.indexOf('Nepali')<main.indexOf('English')&&main.indexOf('OPT.I ENVIRONMENT SCIENCE')<main.indexOf('OPT.II COMPUTER SCIENCE'));
 assert.doesNotMatch(main,/Obtained \/ Full|Internal Grade|Theory Grade/);
 if(Number.isFinite(projection.student.gpa))assert.ok(printed.html.includes('GPA: '+projection.student.gpa.toFixed(2)));else assert.ok(printed.html.includes('GPA: Missing'));
 assert.match(printed.html,/One Credit Hour equals 32 hours/);assert.match(printed.html,/Details of Grade Sheet/);
 assert.match(printed.html,/0 to below 35<\/td><td>NG<\/td><td>Not Graded<\/td><td><\/td>/);
 assert.match(printed.html,/NOT VALID FOR OFFICIAL USE/);
 console.log('PASS IEMIS 2083 Grade IX First Term observed four-column grade sheet, effective credit, subject order and unchanged GPA');
 }
