// Synthetic-only Chromium print regression. No Firebase or live student data.
import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {ARCHIVE_CERTIFICATE_STYLE,renderArchivedCertificate} from '../archive-certificate-layout.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';
import {createIemisGradeSheetPrinter,combineTerminalGradeSheets} from '../iemis-grade-sheet-print-preview.mjs';
import {renderNebPrivateComponentSheet} from '../neb-grade-sheet-review.mjs';
const browser=await chromium.launch({headless:true});
try{
 const context=await browser.newContext({viewport:{width:1200,height:1000},offline:true});
 const page=await context.newPage();
 const subjects=['Nepali','English','Mathematics','Science and Technology','Social Studies','Health and Physical Education','Computer','Local Subject'].map((name,i)=>({id:'sub'+i,name,creditHour:4}));
 const students=[{id:'s1',nameEnglish:'Synthetic Student Alpha',studentIemisNo:'0000001',symbolNo:'TEST-001',dob:'2070-01-01'},{id:'s2',nameEnglish:'Synthetic Student Beta',studentIemisNo:'0000002',symbolNo:'TEST-002',dob:'2070-02-01'}];
 for(const classNo of ['1','2','3','4','5','6','7','8','9','10'])for(const [term,v46term] of [['1st','first'],['2nd','second'],['3rd','third'],['final','annual']]){
  const draftsBySubject=Object.fromEntries(subjects.map(s=>{
   const schema=iemisEntrySchema(classNo,v46term,s.name);
   const values=Object.fromEntries(schema.filter(f=>!f.readonly).map(f=>[f.key,f.key==='count'?'10':f.key==='obtained'?'35':String(f.max)]));
   return [s.id,Object.fromEntries(students.map(st=>[st.id,{values:{...values},isAbsent:false,incompatible:false}]))];
  }));
  const printer=createIemisGradeSheetPrinter({school:{nameEnglish:'Synthetic Secondary School',nameNepali:'नमुना माध्यमिक विद्यालय',addressEnglish:'Municipality, Nepal',addressNepali:'नगरपालिका, नेपाल'},classNo,term,academicYear:'2083',students,subjects,draftsBySubject});
  const final=term==='final';
  const result=final?printer('s1'):combineTerminalGradeSheets(printer,['s1','s2'],term);
  // Secondary third-term GPA is not calculable from the available internal-only
  // assessment components. Keep the real marks visible, but never invent a GPA.
  if(Number(classNo)>=6&&term==='3rd'){
   const preview=printer('s1');
   assert.equal(preview.ready,true,'Third-term marks remain visible');
   assert.equal(preview.student.gpa,null,'Secondary third-term GPA stays explicitly unavailable');
   assert.match(preview.html,/GPA: Missing/,'Unavailable GPA must be labelled Missing');
   assert.equal(result.ready,true,'A terminal print may show marks while GPA remains unavailable');
   assert.match(result.html,/GPA: Missing/,'Combined terminal sheets must preserve the Missing GPA notice');
   console.log('PASS secondary third-term marks visible with Missing GPA: class '+classNo);
   continue;
  }
  assert.equal(result.ready,true,'Ready '+classNo+' '+term+': '+result.reason);
  await page.setContent(result.html);
  await page.emulateMedia({media:'print'});
  await page.evaluate(()=>document.fonts.ready);
  if(classNo==='9'&&term==='1st'){assert.deepEqual(await page.locator('.marks-table').first().locator('thead th').allTextContents(),['Subjects','Credit Hour(CH)','Grade','Grade Point(GP)']);assert.equal(await page.locator('.grade-scale').first().locator('tbody tr').count(),8);assert.equal(await page.locator('.preview-signatures').count(),2);}
  const cards=await page.locator('.sheet').evaluateAll(nodes=>nodes.map(n=>{const r=n.getBoundingClientRect(),style=getComputedStyle(n);return {width:r.width,height:r.height,border:style.borderTopColor,inner:getComputedStyle(n,'::after').borderTopColor,scroll:n.scrollWidth,client:n.clientWidth,text:n.textContent,x:r.x,y:r.y}}));
  assert.equal(cards.length,final?1:2);
  const mm=96/25.4;
  for(const c of cards){
   assert.ok(Math.abs(c.width-(final?190:136)*mm)<2,'Card width');
   assert.ok(c.height<=(final?277:198)*mm+1,'Card height fits print page '+classNo+' '+term+' '+c.height/mm);
   assert.equal(c.border,'rgb(16, 0, 204)');assert.equal(c.inner,c.border);
   assert.ok(c.scroll<=c.client+1,'No horizontal overflow');
   assert.match(c.text,/NOT VALID FOR OFFICIAL USE/);
  }
  if(!final){assert.ok(cards[1].x>cards[0].x+cards[0].width);assert.ok(Math.abs(cards[1].y-cards[0].y)<1);assert.match(cards[1].text,/Synthetic Student Beta/)}
  const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
  const body=pdf.toString('latin1');
  assert.equal((body.match(/\/Type\s*\/Page\b/g)||[]).length,1,'Exactly one physical PDF page: '+classNo+' '+term);
  console.log('PASS printed single page: class '+classNo+' '+term+' '+(final?'A4 portrait':'A4 landscape pair'));
 }
 // NEB private student review: real PDF, all four terms and both classes.
 for(const classNo of ['11','12'])for(const term of ['1st','2nd','3rd','final']){
  const rows=['Nepali','English','Mathematics','Computer','Economics','Social Studies'].map(subject=>term==='final'?['s1','Synthetic Student',subject,45,75,'B',20,25,'A','D/C minimum met']:['s1','Synthetic Student',subject,'Project: 10 / 20; Written: 24 / 30',34,50,68,'B','School term review only']);
  const sheet=renderNebPrivateComponentSheet({school:{nameEnglish:'Synthetic School'},classNo,term,student:{id:'s1',nameEnglish:'Synthetic Student'},rows});
  assert.equal(sheet.privatePrintAllowed,true);
  await page.setContent(sheet.html);await page.emulateMedia({media:'print'});
  assert.equal(await page.locator('body').isVisible(),true);
  assert.match(await page.locator('.notice').textContent(),/NOT VALID FOR OFFICIAL USE/);
  assert.equal(await page.locator('table').last().locator('tbody tr').count(),8);
  const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
  const bytes=pdf.toString('latin1'),media=bytes.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  assert.ok(media&&Math.abs(Number(media[1])-595.28)<3&&Math.abs(Number(media[2])-841.89)<3,'NEB A4 portrait');
  assert.equal((bytes.match(/\/Type\s*\/Page\b/g)||[]).length,1,'Six-subject NEB private review fits A4');
  console.log('PASS NEB private A4 PDF '+classNo+' '+term);
 }
 // Physical A4 landscape certificate, not merely a mocked print-dialog call.
 const logo='data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=';
 const cases=[
  {certificateType:'Character Certificate',schoolName:'Synthetic Secondary School',schoolLogo:logo},
  {certificateType:'Transfer Certificate',schoolName:'Synthetic Community Secondary School and Learning Centre',schoolLogo:logo},
  {certificateType:'Study Certificate',schoolName:'Synthetic Basic School',schoolLogo:''}
 ];
 for(const sample of cases){
  const school={schoolName:sample.schoolName,schoolAddress:'Municipality, District, Nepal',schoolLogo:sample.schoolLogo};
  const record={certificateType:sample.certificateType,studentName:'Synthetic Student Example',fatherName:'Synthetic Guardian',className:'10',academicYear:'2083',certificateNumber:'TEST-2083-001',issueDate:'2083-08-20',address:'Synthetic Municipality, Nepal',dob:'2070-01-01',remarks:'Archived synthetic record for layout verification only.'};
  await page.setViewportSize({width:1200,height:1000});
  await page.setContent('<!doctype html><html><head><style>@page{size:A4 landscape;margin:10mm}body{margin:0}'+ARCHIVE_CERTIFICATE_STYLE+'</style></head><body><article id="cert" class="certificate"></article></body></html>');
  await page.evaluate(({render,school,record})=>{const fn=new Function('return ('+render+')')();fn(document.getElementById('cert'),school,record)},{render:renderArchivedCertificate.toString(),school,record});
  await page.emulateMedia({media:'print'});
  await page.evaluate(async()=>{await document.fonts.ready;await Promise.all([...document.images].map(img=>img.decode()))});
  const physical=await page.locator('#cert').evaluate(el=>{const r=el.getBoundingClientRect(),notice=el.querySelector('.archive-copy-notice').getBoundingClientRect();return {height:r.height,width:r.width,scrollWidth:el.scrollWidth,clientWidth:el.clientWidth,noticeBottom:notice.bottom,bottom:r.bottom,border:getComputedStyle(el).borderTopStyle}});
  assert.equal(physical.border,'double');
  assert.ok(physical.height<=190*96/25.4+2,'Certificate height fits A4 landscape');
  assert.ok(physical.scrollWidth<=physical.clientWidth+1,'Certificate has no horizontal overflow');
  assert.ok(physical.noticeBottom<physical.bottom,'Archived notice remains visible');
  assert.equal(await page.locator('.archive-watermarks span').count(),36);
  assert.equal(await page.locator('.archive-watermarks span').last().textContent(),school.schoolName);
  assert.equal(await page.locator('.archive-logo').count(),school.schoolLogo?1:0);
  assert.equal(await page.locator('.archive-logo-watermark').count(),school.schoolLogo?1:0);
  assert.equal(await page.locator('.archive-ornament').count(),1);
  const narrative=await page.locator('.archive-narrative').textContent();assert.match(narrative,/This is to certify that Synthetic Student Example/);assert.match(narrative,/Synthetic Municipality, Nepal/);assert.match(narrative,/2070-01-01/);
  assert.match(await page.locator('.archive-record-limit').textContent(),/not separately verified/);assert.equal(await page.locator('.archive-signatures span').count(),2);assert.match(await page.locator('.archive-metadata').textContent(),/Registration No\.: Not recorded/);
  const pdf=await page.pdf({preferCSSPageSize:true,printBackground:true});
  const pdfBody=pdf.toString('latin1');
  assert.equal((pdfBody.match(/\/Type\s*\/Page\b/g)||[]).length,1,'Exactly one physical certificate PDF page');
  const media=pdfBody.match(/\/MediaBox\s*\[\s*0\s+0\s+([\d.]+)\s+([\d.]+)\s*\]/);
  assert.ok(media&&Math.abs(Number(media[1])-841.89)<3&&Math.abs(Number(media[2])-595.28)<3,'A4 landscape media dimensions');
  await page.emulateMedia({media:'screen'});
  await page.setViewportSize({width:390,height:844});
  const mobile=await page.locator('#cert').evaluate(el=>({scroll:el.scrollWidth,client:el.clientWidth,width:el.getBoundingClientRect().width,viewport:innerWidth}));
  assert.ok(mobile.width<=mobile.viewport+1&&mobile.scroll<=mobile.client+1,'Mobile certificate fits viewport');
  console.log('PASS physical A4 landscape and mobile archive certificate: '+sample.certificateType);
 }
 await context.close();
}finally{await browser.close()}
