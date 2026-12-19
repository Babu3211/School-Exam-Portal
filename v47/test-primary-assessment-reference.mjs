import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {subjectsForGrade,assessmentThemeReference} from './primary-assessment-reference.mjs';
const catalogue=JSON.parse(readFileSync(new URL('./primary-assessment-reference-2083.json',import.meta.url),'utf8'));
// Independent denominator check from CDC Grade 4–5 Student Assessment Guide 2083,
// user-provided 149-page PDF, SHA256 7a648c7411defa4ef940684619373e43c4d3ba1e9e3a45c66fcc660a6c1d29bc.
// Each count comes from the printed 4 × N denominator, not the V46 catalogue.
// Grade 5 arithmetic starts on PDF page 87 and its denominator is on page 88.
// Science is pinned separately in test-primary-assessment-teacher-worksheet.mjs.
const guideDenominators=[
 ['4','nepali',18,Array(15).fill(6)],
 ['5','nepali',33,Array(15).fill(6)],
 ['4','english',48,[7,5,4,5,5,4,5,4,4,5,4,4,4,4,5,4]],
 ['5','english',64,[7,6,5,6,4,5,4,4,5,4,5,4,5,5,5,4,5]],
 ['4','mathematics',81,[4,11,10,3,2]],
 ['5','mathematics',[86,87,89,90,91],[5,10,7,4,4]],
 ['4','socialstudies',92,[4,5,5,3,4,5,6]],
 ['5','socialstudies',99,[4,5,5,4,3,5,6]],
 ['4','healthphysicalcreativeart',123,[5,6,6,10,5,4,10,12,6,7,7,5,3]],
 ['5','healthphysicalcreativeart',136,[5,6,6,10,5,4,10,12,6,7,8,6,3]]
];
for(const [grade,subject,start,counts] of guideDenominators){
 const ref=assessmentThemeReference({catalogue,grade,subject});
 const pages=Array.isArray(start)?start:counts.map((_,i)=>start+i);
 const label='CDC 2083 Grade '+grade+' '+subject;
 assert.deepEqual(ref.rows.map(r=>r.count),counts,label+' counts');
 assert.deepEqual(ref.rows.map(r=>r.fullMarks),counts.map(n=>n*4),label+' full marks');
 assert.deepEqual(ref.rows.map(r=>r.page),pages,label+' start pages');
 assert.equal(ref.rawFullMarks,counts.reduce((sum,n)=>sum+4*n,0),label+' total');
}
console.log('PASS CDC 2083 independent PDF denominators and source pages: 113 non-science upper-primary themes; science tested separately; text certification not implied.');
let themes=0;
for(const grade of ['4','5'])for(const [subject] of subjectsForGrade(grade)){
 const ref=assessmentThemeReference({catalogue,grade,subject});
 themes+=ref.themeCount;
 assert.equal(ref.officialAssessmentApproved,false);assert.equal(ref.writeAuthorized,false);
 if(subject==='hamrodhunibeshi')assert.equal(ref.rawFullMarks,null);
 else assert.equal(ref.rawFullMarks,ref.learningAchievements*4);
 if(subject==='mathematics'){assert.equal(ref.rawFullMarks,120);assert.equal(ref.learningAchievements,30)}
}
assert.equal(themes,129);
for(const grade of ['1','2','3'])for(const subject of ['nepali','english']){
 const ref=assessmentThemeReference({catalogue,grade,subject});
 assert.ok(ref.themeCount>=10);
 assert.equal(ref.rawFullMarks,ref.learningAchievements*4);
 assert.equal(ref.writeAuthorized,false);
 assert.equal(ref.officialAssessmentApproved,false);
 for(const row of ref.rows){
  assert.equal(row.status,'v46WorkingReference');
  if(row.sourceRows){
   assert.equal(row.sourceRows.length,row.count);
   assert.ok(row.sourceRows.every(r=>r.title&&r.aspect));
   if(subject==='nepali')assert.ok(row.sourceRows.every(r=>r.tool));
   else assert.ok(row.sourceRows.every(r=>!/[\u0900-\u097f]/.test(r.title)));
  }
 }
 console.log('Lower language working reference',grade,subject,ref.themeCount,ref.learningAchievements,'mapped themes',ref.rows.filter(r=>r.sourceRows).length);
}
for(const [grade,main,indicators] of [['1',25,108],['2',28,144],['3',24,140]]){
 const ref=assessmentThemeReference({catalogue,grade,subject:'serophero'});
 assert.equal(ref.themeCount,10);assert.equal(ref.learningAchievements,main);assert.equal(ref.rawFullMarks,indicators);assert.equal(ref.scoreBlocks,indicators/4);
}
assert.throws(()=>assessmentThemeReference({catalogue,grade:'2',subject:'serophero',year:'2084'}));
const invalid=structuredClone(catalogue);invalid.rows['2:serophero'][0].fullMarks=999;
assert.throws(()=>assessmentThemeReference({catalogue:invalid,grade:'2',subject:'serophero'}),/Indicator/);
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
assert.match(html,/href="\.\/primary-assessment\.html"/);
console.log('PASS V47 2083 primary assessment reference: 129 upper-primary themes, 30 lower-primary Our Surroundings forms, separate indicator denominators, no official writes');

import {prepareObservationPortfolio,readObservationPortfolio,exportObservationPortfolio,prepareIndicatorPortfolio,readIndicatorPortfolio,exportIndicatorPortfolio,readPortfolioPrintModel,exportPortfolioWord} from './primary-assessment-portfolio.mjs';
const sid='300160003',student={id:'s1',schoolId:sid,class:'1',active:true,section:''};
const obs={schoolId:sid,studentId:'s1',academicYear:'2083',className:'कक्षा १',section:'',subject:'नेपाली',unit:'पठन',topic:'अक्षर चिन्ने',date:'2083-08-01',level:3,stage:'regular'};
const doc=(id,d)=>({id,data:()=>d});
const args={schoolId:sid,grade:'1',student,docs:[doc('a',obs)]};
const portfolio=prepareObservationPortfolio(args);
assert.equal(portfolio.rows[0].level,3);assert.equal(portfolio.rows[0].subject,'नेपाली');assert.equal(portfolio.indicatorBlocksIncluded,false);assert.equal(portfolio.readOnly,true);
assert.equal(prepareObservationPortfolio({...args,docs:[doc('a',{...obs,className:'Class 2'})]}).historical,1);
for(const data of [{...obs,schoolId:'99999'},{...obs,studentId:'s2'},{...obs,academicYear:'2084'},{...obs,level:5}])assert.throws(()=>prepareObservationPortfolio({...args,docs:[doc('a',data)]}));
assert.throws(()=>prepareObservationPortfolio({...args,docs:[doc('a',obs),doc('a',obs)]}),/duplicate/);
const actor={uid:'admin1',schoolId:sid,role:'school_admin',active:true};
let queries=0;
const api={doc:(_db,...parts)=>parts.join('/'),getDocFromServer:async path=>({exists:()=>true,data:()=>path==='schools/'+sid?{id:sid,active:true}:path.endsWith('/members/admin1')?actor:student}),collection:(_db,...parts)=>parts.join('/'),where:(...x)=>x,limit:n=>n,query:(...x)=>x,getDocsFromServer:async q=>{queries++;assert.deepEqual(q,['schools/'+sid+'/cdc_observations',['schoolId','==',sid],['studentId','==','s1'],['academicYear','==','2083'],2001]);return {docs:[doc('a',obs)]}}};
const readArgs={db:{},api,actor,schoolId:sid,grade:'1',studentId:'s1',assertCurrent:()=>{}};
assert.equal((await readObservationPortfolio(readArgs)).rows.length,1);
await assert.rejects(readObservationPortfolio({...readArgs,actor:{...actor,role:'teacher'}}),/Admin or Viewer/);
await assert.rejects(readObservationPortfolio({...readArgs,schoolId:'99999'}),/Admin or Viewer/);
assert.equal(queries,1);
let stale=false;
await assert.rejects(readObservationPortfolio({...readArgs,api:{...api,getDocsFromServer:async()=>{stale=true;return {docs:[doc('a',obs)]}}},assertCurrent:()=>{if(stale)throw Error('Stale selection')}}),/Stale selection/);
console.log('PASS scoped V46 CDC portfolio: exact saved ratings, Admin/Viewer, no cross-school, no stale selection, no publication');

const exported=await exportObservationPortfolio(readArgs);
assert.equal(exported.count,1);
assert.equal(exported.filename,'V47-observations-300160003-s1-2083.xlsx');
assert.equal(exported.blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const bytes=new Uint8Array(await exported.blob.arrayBuffer());
assert.deepEqual([...bytes.slice(0,4)],[80,75,3,4]);
const sheetText=new TextDecoder().decode(bytes);
assert.match(sheetText,/NOT official assessment/);
assert.match(sheetText,/300160003/);
assert.match(sheetText,/नेपाली/);
assert.match(sheetText,/<v>3<\/v>/);
await assert.rejects(exportObservationPortfolio({...readArgs,actor:{...actor,role:'teacher'}}),/Admin or Viewer/);
await assert.rejects(exportObservationPortfolio({...readArgs,schoolId:'99999'}),/Admin or Viewer/);
await assert.rejects(exportObservationPortfolio({...readArgs,api:{...api,getDocsFromServer:async()=>({docs:[]})}}),/No saved observations/);
await assert.rejects(exportObservationPortfolio({...readArgs,api:{...api,getDocsFromServer:async()=>({docs:[doc('a',{...obs,schoolId:'99999'})]})}}),/Foreign/);
let exportStale=false;
await assert.rejects(exportObservationPortfolio({...readArgs,api:{...api,getDocsFromServer:async()=>{exportStale=true;return {docs:[doc('a',obs)]}}},assertCurrent:()=>{if(exportStale)throw Error('Stale export selection')}}),/Stale export selection/);
const exportMarkup=readFileSync(new URL('./primary-assessment.html',import.meta.url),'utf8');
assert.match(exportMarkup,/id="portfolioExport" type="button" disabled/);
console.log('PASS V47 ordinary CDC observation XLSX export, fresh scope and no official assessment claim');

const indicator={schoolId:sid,studentId:'s1',academicYear:'2083',className:'Class 1',section:'',subject:'हाम्रो सेरोफेरो',unit:'म र मेरो परिवार',outcomeId:'cdc2076-g1-1',stage:'regular',date:'2083-08-07',indicators:[false,false,false,false]};
const indArgs={schoolId:sid,grade:'1',student,docs:[doc('i1',indicator),doc('i2',{...indicator,stage:'support',indicators:[true,true,true,true]})]};
const indResult=prepareIndicatorPortfolio(indArgs);
assert.deepEqual(indResult.rows.map(r=>r.score),[0,4]);
assert.equal(indResult.officialAssessmentApproved,false);
for(const bad of [{...indicator,schoolId:'99999'},{...indicator,studentId:'s2'},{...indicator,academicYear:'2084'},{...indicator,indicators:[true,false]},{...indicator,indicators:[1,0,1,0]},{...indicator,date:'2083-13-01'},{...indicator,outcomeId:'cdc2076-g2-1'}])assert.throws(()=>prepareIndicatorPortfolio({...indArgs,docs:[doc('i1',bad)]}));
assert.throws(()=>prepareIndicatorPortfolio({...indArgs,docs:[doc('i1',indicator),doc('i2',indicator)]}),/Duplicate/);
assert.equal(prepareIndicatorPortfolio({...indArgs,docs:[doc('i1',{...indicator,section:'old'})]}).historical,1);
const indRead={...readArgs,api:{...api,getDocsFromServer:async q=>{assert.deepEqual(q,['schools/'+sid+'/cdc_serofero_indicators',['schoolId','==',sid],['studentId','==','s1'],['academicYear','==','2083'],2001]);return {docs:indArgs.docs}}}};
assert.equal((await readIndicatorPortfolio(indRead)).rows.length,2);
await assert.rejects(readIndicatorPortfolio({...indRead,actor:{...actor,role:'teacher'}}),/Admin or Viewer/);
await assert.rejects(readIndicatorPortfolio({...indRead,schoolId:'99999'}),/Admin or Viewer/);
await assert.rejects(readIndicatorPortfolio({...indRead,grade:'4'}),/Admin or Viewer/);
console.log('PASS separate read-only 2083 indicator blocks, exact 0–4 counts and scope');

const indFile=await exportIndicatorPortfolio(indRead);
assert.equal(indFile.count,2);
assert.equal(indFile.filename,'V47-indicators-300160003-s1-2083.xlsx');
assert.equal(indFile.blob.type,'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
const indBytes=new Uint8Array(await indFile.blob.arrayBuffer());
assert.deepEqual([...indBytes.slice(0,4)],[80,75,3,4]);
const indText=new TextDecoder().decode(indBytes);
assert.match(indText,/NOT official assessment/);
assert.match(indText,/cdc2076-g1-1/);
assert.match(indText,/<v>0<\/v>/);
assert.match(indText,/<v>4<\/v>/);
await assert.rejects(exportIndicatorPortfolio({...indRead,grade:'4'}),/Admin or Viewer/);
await assert.rejects(exportIndicatorPortfolio({...indRead,actor:{...actor,role:'teacher'}}),/Admin or Viewer/);
await assert.rejects(exportIndicatorPortfolio({...indRead,schoolId:'99999'}),/Admin or Viewer/);
await assert.rejects(exportIndicatorPortfolio({...indRead,api:{...api,getDocsFromServer:async()=>({docs:[]})}}),/No saved indicator blocks/);
let indStale=false;
await assert.rejects(exportIndicatorPortfolio({...indRead,api:{...api,getDocsFromServer:async()=>{indStale=true;return {docs:indArgs.docs}}},assertCurrent:()=>{if(indStale)throw Error('Stale indicator export')}}),/Stale indicator export/);
assert.match(exportMarkup,/id="indicatorExport" type="button" disabled/);
console.log('PASS V47 scoped indicator XLSX with exact zero and four scores and fresh authorization');

const printOrd=await readPortfolioPrintModel(readArgs,'observations');
assert.equal(printOrd.schoolId,sid);assert.equal(printOrd.studentId,'s1');
assert.equal(printOrd.rows[0][5],3);assert.equal(printOrd.officialAssessmentApproved,false);
const printInd=await readPortfolioPrintModel(indRead,'indicators');
assert.deepEqual(printInd.rows.map(r=>r[9]),[0,4]);assert.match(printInd.notice,/NOT official/);
await assert.rejects(readPortfolioPrintModel(indRead,'unknown'),/Invalid print type/);
await assert.rejects(readPortfolioPrintModel({...readArgs,actor:{...actor,role:'teacher'}},'observations'),/Admin or Viewer/);
await assert.rejects(readPortfolioPrintModel({...indRead,schoolId:'99999'},'indicators'),/Admin or Viewer/);
await assert.rejects(readPortfolioPrintModel({...readArgs,api:{...api,getDocsFromServer:async()=>({docs:[]})}},'observations'),/No saved records/);
assert.match(exportMarkup,/id="portfolioPrintOrdinary" type="button" disabled/);
assert.match(exportMarkup,/id="portfolioPrintIndicators" type="button" disabled/);
assert.match(exportMarkup,/@page\{size:A4 landscape/);
console.log('PASS V47 scoped saved portfolio print models with exact ratings and explicit unofficial status');

for(const [kind,input,count] of [['observations',readArgs,1],['indicators',indRead,2]]){
 const f=await exportPortfolioWord(input,kind);
 assert.equal(f.count,count);assert.equal(f.blob.type,'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
 assert.match(f.filename,/\.docx$/);
 const bytes=new Uint8Array(await f.blob.arrayBuffer());
 assert.deepEqual([...bytes.slice(0,4)],[80,75,3,4]);
 const body=new TextDecoder().decode(bytes);
 assert.match(body,/word\/document\.xml/);assert.match(body,/NOT official assessment/);assert.match(body,/w:orient="landscape"/);
 assert.match(body,/<w:tblHeader\/>/);
 if(kind==='observations')assert.match(body,/नेपाली/);
 else assert.match(body,/<w:t xml:space="preserve">0<\/w:t>/);
 await assert.rejects(exportPortfolioWord({...input,actor:{...actor,role:'teacher'}},kind),/Admin or Viewer/);
 await assert.rejects(exportPortfolioWord({...input,schoolId:'99999'},kind),/Admin or Viewer/);
 await assert.rejects(exportPortfolioWord({...input,api:{...api,getDocsFromServer:async()=>({docs:[]})}},kind),/No saved records/);
}
assert.match(exportMarkup,/id="portfolioWordOrdinary" type="button" disabled/);
assert.match(exportMarkup,/id="portfolioWordIndicators" type="button" disabled/);
console.log('PASS saved assessment Word export: genuine OOXML, scope, zero indicators, unofficial notice');

// CEHRD resource 1279 is a separate, 149-page edition; never silently remap printed page references.
{
 const ref=assessmentThemeReference({catalogue,grade:'2',subject:'english'});
 assert.equal(ref.guide.alternatePdf,"https://nepaknol.org.np/doe/rs103/pages/download.php?direct=1&ext=pdf&k=&noattach=true&ref=1279");
 assert.equal(ref.guide.alternatePdfPages,149);
 assert.ok(ref.rows.every(r=>r.sourceUrl===ref.guide.url));
 const theme=ref.rows.find(r=>r.theme==='Our culture');
 assert.ok(theme);
 assert.equal(theme.count,29);
 assert.deepEqual(['Listening','Speaking','Reading','Writing'].map(skill=>theme.sourceRows.filter(r=>r.aspect===skill).length),[6,6,8,9]);
 assert.equal(ref.officialAssessmentApproved,false);
 assert.equal(assessmentThemeReference({catalogue,grade:'4',subject:'english'}).guide.alternatePdf,undefined);
 assert.match(exportMarkup,/id="alternateGuideArea" hidden/);
 assert.match(exportMarkup,/id="alternateGuideLink" target="_blank" rel="noopener noreferrer"/);
 assert.doesNotMatch(html,/id="alternateGuideArea"/);
 console.log('PASS CEHRD 2076 alternate source and Grade 2 Our Culture PDF page 104 skill counts; no page remap or wording certification');
}

// Independent visual counts from CEHRD PDF pages 99–108, including source duplicate.
{
 const ref=assessmentThemeReference({catalogue,grade:'2',subject:'english'});
 const expected=[["Me and My Family",99,[9,5,7,7]],["My daily life",100,[8,6,9,9]],["My school",101,[7,5,8,8]],["Our environment",102,[7,6,8,8]],["My Belongings",103,[6,6,8,8]],["Our culture",104,[6,6,8,9]],["Communication, technology and market",105,[6,7,8,8]],["Fruits and vegetables",106,[6,6,8,7]],["Hobbies and interests",107,[6,5,8,7]],["Birds and animals",108,[6,6,8,8]]];
 assert.equal(ref.rows.length,10);
 let printed=0,working=0;
 for(const [name,page,counts] of expected){
  const row=ref.rows.find(r=>r.theme===name);assert.ok(row,name);
  assert.equal(row.alternateSourcePage,page);
  assert.equal(row.alternateSourceUrl,ref.guide.alternatePdf+'#page='+page);
  assert.deepEqual(row.printedSkillCounts,counts);
  const groups=['Listening','Speaking','Reading','Writing'].map(skill=>row.sourceRows.filter(r=>r.aspect===skill).length);
  const workingCounts=counts.map((n,i)=>page===100&&i===3?n-1:n);
  assert.deepEqual(groups,workingCounts,name);
  assert.equal(row.count,workingCounts.reduce((n,v)=>n+v,0));
  assert.equal(row.fullMarks,row.count*4);
  assert.equal(row.printedCount,counts.reduce((n,v)=>n+v,0));
  assert.equal(Boolean(row.sourceCountNote),page===100);
  printed+=row.printedCount;working+=row.count;
 }
 assert.equal(printed,284);assert.equal(working,283);
 assert.equal(ref.learningAchievements,283);
 assert.equal(ref.officialAssessmentApproved,false);
 assert.ok(assessmentThemeReference({catalogue,grade:'4',subject:'english'}).rows.every(r=>r.alternateSourcePage===undefined));
 console.log('PASS Grade 2 English ten source forms: 284 printed rows, 283 working distinct rows; duplicate explicitly recorded and no draft changes');
}

// Grade 1/3 English baseline independently checked against every rendered CEHRD page
// (82–92 and 114–123). This verifies skill counts, not individual outcome wording.
{
 const baseline={"1":[["Alphabet",[9,5,5,5]],["Me and my family",[4,5,5,4]],["My daily life",[5,4,5,3]],["My school",[4,4,6,7]],["Our environment",[4,4,7,6]],["My belongings",[5,4,6,6]],["Our culture",[5,4,6,7]],["Communication technology and market",[5,4,6,6]],["Fruits and vegetables",[4,4,6,6]],["Hobbies and interests",[3,3,6,6]],["Birds and animals",[5,5,6,6]]],"3":[["Me and My Family",[7,3,9,7]],["My Daily Life",[7,4,4,8]],["Our School",[5,5,5,7]],["Our Environment",[5,5,6,8]],["My Belongings",[4,4,4,8]],["Our Culture",[6,5,7,7]],["Communication Technology and Market",[6,6,7,8]],["Fruits and Vegetables",[6,5,6,9]],["Hobbies and Interests",[5,4,6,9]],["Birds and Animals",[5,4,6,4]]]};
 const skills=['Listening','Speaking','Reading','Writing'];
 for(const grade of ['1','3']){
  const ref=assessmentThemeReference({catalogue,grade,subject:'english'});
  assert.deepEqual(ref.rows.map(r=>r.theme),baseline[grade].map(([theme])=>theme));
  for(const [i,row] of ref.rows.entries()){
   const [theme,counts]=baseline[grade][i];
   const expectedOrder=counts.flatMap((n,j)=>Array(n).fill(skills[j]));
   assert.ok(row.sourceRows,theme+' source rows missing');
   assert.deepEqual(row.sourceRows.map(r=>r.aspect),expectedOrder,theme+' skill order');
   assert.equal(row.count,expectedOrder.length);
   assert.equal(row.fullMarks,4*expectedOrder.length);
   assert.equal(row.status,'v46WorkingReference');
   const page=(grade==='1'?82:114)+i;
   assert.equal(row.alternateSourcePage,page);
   assert.equal(row.alternateSourceUrl,ref.guide.alternatePdf+'#page='+page);
   assert.deepEqual(row.printedSkillCounts,counts);
   assert.equal(row.printedCount,row.count);
   assert.equal(row.sourceCountNote,null);
   assert.equal(row.sourceUrl,ref.guide.url);
  }
  assert.equal(ref.learningAchievements,grade==='1'?225:236);
  assert.equal(ref.rawFullMarks,grade==='1'?900:944);
  assert.equal(ref.officialAssessmentApproved,false);
  assert.equal(ref.writeAuthorized,false);
 }
 console.log('PASS Grade 1/3 English independent PDF skill counts: 21 themes, 461 slots; wording certification remains pending');
}

// Independent visual counts in the CEHRD PDF, including multi-outcome groups.
{
 const names=["म र मेरो परिवार","मेरो दैनिक जीवन","हाम्रो समुदाय","हाम्रो विद्यालय","हाम्रा वरपरका जीवजन्तु","हाम्रो वातावरण","मेरो सिर्जना","हाम्रो संस्कृति","सञ्चार प्रविधि र बजार","हाम्रो वरपरको संसार"];
 const evidence={"1":[[128,[4,4,4,4,4]],[129,[4,4,4,4]],[130,[4,4,4]],[131,[8,4]],[132,[4,4]],[132,[4,4]],[133,[8,4]],[133,[4]],[134,[4,4]],[134,[4,4]]],"2":[[135,[4,4,4,4,4,4]],[136,[4,8,8,4]],[137,[8,8,8]],[138,[8,4,4]],[139,[4,4]],[139,[4,8]],[140,[8,4]],[140,[4]],[141,[4,4]],[141,[4,4,4]]],"3":[[142,[4,4,12,4]],[143,[4,8,4]],[144,[8,8,8]],[145,[4,4,8]],[146,[8]],[146,[4,4]],[147,[4,8]],[148,[8]],[148,[4,4]],[149,[4,8,4]]]};
 for(const [grade,rows] of Object.entries(evidence)){
  const ref=assessmentThemeReference({catalogue,grade,subject:'serophero'});
  assert.deepEqual(ref.rows.map(r=>r.theme),names);
  let outcomes=0,indicators=0;
  for(const [i,[page,groups]] of rows.entries()){
   const r=ref.rows[i],n=groups.reduce((a,b)=>a+b,0);
   assert.deepEqual(r.groups,groups);
   assert.deepEqual(r.printedIndicatorGroups,groups);
   assert.equal(r.alternateSourcePage,page);
   assert.equal(r.alternateSourceUrl,ref.guide.alternatePdf+'#page='+page);
   assert.equal(r.count,groups.length);
   assert.equal(r.printedCount,groups.length);
   assert.equal(r.indicators,n);
   assert.equal(r.printedIndicators,n);
   assert.equal(r.scoreBlocks,n/4);
   assert.equal(r.printedScoreBlocks,n/4);
   assert.equal(r.fullMarks,n);
   outcomes+=groups.length;indicators+=n;
  }
  assert.equal(ref.learningAchievements,outcomes);
  assert.equal(ref.rawFullMarks,indicators);
  assert.equal(ref.officialAssessmentApproved,false);
  assert.equal(ref.writeAuthorized,false);
 }
 console.log('PASS independent CDC Our Surroundings counts: 30 themes, 77 outcomes, 392 indicators, 98 score blocks; no changes to saved ratings');
}

// Independent visual source counts (PDF pp.54–80), including split forms and missing Grade 3 theme.
{
 const baseline={"1":[["म र मेरो परिवार",54,54,4],["मेरो दैनिक जीवन",55,55,2],["हाम्रो समुदाय",56,57,8],["हाम्रो विद्यालय",58,58,5],["मेरो सिर्जना",59,59,2],["सञ्चार प्रविधि र बजार",60,60,2]],"2":[["म र मेरो परिवार",61,61,2],["मेरो दैनिक जीवन",62,62,2],["हाम्रो समुदाय",63,63,4],["हाम्रो विद्यालय",64,65,5],["मेरो सिर्जना",66,66,3],["सञ्चार प्रविधि र बजार",67,67,4],["सङ्ख्याको ज्ञान",68,68,4],["गणितका आधारभूत क्रिया",69,69,4]],"3":[["मेरो दैनिक जीवन",70,70,3],["हाम्रो समुदाय",71,72,6],["मेरो सिर्जना",73,74,6],["सञ्चार प्रविधि र बजार",75,76,10],["सङ्ख्याको ज्ञान",77,78,6],["गणितका आधारभूत क्रिया",79,79,5],["नाप",80,80,1]]};
 const {v46LowerMathReference}=await import('./primary-assessment-v46-lower-math.mjs');
 for(const grade of ['1','2','3']){
  const ref=assessmentThemeReference({catalogue,grade,subject:'mathematics'}),old=v46LowerMathReference(grade);
  assert.equal(ref.rows.length,baseline[grade].length);
  for(const [i,[name,page,end,count]] of baseline[grade].entries()){
   const r=ref.rows[i];assert.equal(r.theme,name);assert.equal(r.count,count,name);assert.equal(r.fullMarks,count*4);
   assert.equal(r.alternateSourcePage,page);assert.equal(r.alternateSourceEndPage,end);assert.equal(r.printedCount,count);assert.equal(r.printedRubricLevels,4);
   assert.equal(r.alternateSourceUrl,ref.guide.alternatePdf+'#page='+page);
   assert.equal(r.sourceRows.length,count);assert.ok(r.sourceRows.every(row=>row.criteria.length===4));
   if(i<old.length){assert.deepEqual(r.sourceRows,old[i].sourceRows);assert.equal(r.page,old[i].page);assert.equal(r.sourceUrl,ref.guide.url);}
  }
  assert.equal(ref.learningAchievements,{'1':23,'2':28,'3':37}[grade]);
  assert.equal(ref.rawFullMarks,ref.learningAchievements*4);assert.equal(ref.officialAssessmentApproved,false);assert.equal(ref.writeAuthorized,false);
  if(grade==='3'){const last=ref.rows.at(-1);assert.equal(old.length,6);assert.equal(last.theme,'नाप');assert.equal(last.sourceOrigin,'cehrd2076Supplement');assert.equal(last.sourceUrl,ref.guide.alternatePdf+'#page=80');assert.equal(last.printedPage,false);}
 }
 console.log('PASS Grade 1–3 mathematics source counts: 21 themes, 88 outcomes; missing Grade 3 Measurement appended without changing legacy rows');
}

// Grade 1 Nepali: independent visual counts, PDF pp.19–29; measurement kept distinct.
{
 const expected=[["म र मेरो परिवार","म र मेरो परिवार",19,8],["मेरो दैनिक जीवन","मेरो दैनिक जीवन",20,12],["हाम्रो समुदाय","हाम्रो समुदाय",21,13],["मेरो विद्यालय","हाम्रो विद्यालय",22,13],["हाम्रो वातावरण","हाम्रो वातावरण",23,14],["मेरो सिर्जना","मेरो सिर्जना",24,14],["रुचि र बानी","रुचि र बानी",25,15],["हाम्रो संस्कृति","हाम्रो संस्कृति",26,15],["सञ्चार प्रविधि र बजार","सूचना प्रविधि र बजार",27,15],["हाम्रा क्रियाकलाप","हाम्रो क्रियाकलाप",28,15],["हाम्रो वरपरको संसार","हाम्रो वरपरको संसार",29,16]];
 const ref=assessmentThemeReference({catalogue,grade:'1',subject:'nepali'});
 const {v46LowerLanguageReference}=await import('./primary-assessment-v46-lower-language.mjs');
 const old=v46LowerLanguageReference('1','nepali');
 assert.equal(ref.rows.length,11);
 for(const [i,[name,printedTheme,page,count]] of expected.entries()){
  const r=ref.rows[i];assert.equal(r.theme,name);assert.equal(r.printedTheme,printedTheme);assert.equal(r.alternateSourcePage,page);
  assert.equal(r.alternateSourceUrl,ref.guide.alternatePdf+'#page='+page);
  assert.equal(r.printedCount,count);assert.equal(r.count,count);assert.equal(r.printedMeasurementRows,1);assert.equal(r.printedAssessmentRows,count+1);
  assert.equal(r.fullMarks,count*4);assert.deepEqual(r.sourceRows,old[i].sourceRows);assert.equal(r.page,old[i].page);
  assert.match(r.sourceCountNote,/मापन/);
 }
 assert.equal(ref.learningAchievements,150);assert.equal(ref.rawFullMarks,600);
 assert.equal(ref.rows.reduce((n,r)=>n+r.printedAssessmentRows,0),161);
 assert.equal(ref.officialAssessmentApproved,false);assert.equal(ref.writeAuthorized,false);
 assert.ok(assessmentThemeReference({catalogue,grade:'4',subject:'nepali'}).rows.every(r=>r.printedMeasurementRows===undefined));
 console.log('PASS Grade 1 Nepali source counts: 11 themes, 150 learning outcomes and 11 separate measurement rows; no saved rating changes');
}

// Grade 2/3 visual source audit: printed outcome cells, split rating rows, measurement and continuation pages.
{
 const expected={"2":[["म र मेरो परिवार","म र मेरो परिवार",30,30,11,1],["मेरो दैनिक जीवन","मेरो दैनिक जीवन",31,31,12,1],["हाम्रो समुदाय","हाम्रो समुदाय",32,32,13,0],["मेरो विद्यालय","हाम्रो विद्यालय",33,33,14,0],["हाम्रो वातावरण","हाम्रो वातावरण",34,34,15,0],["मेरो सिर्जना","मेरो सिर्जना",35,35,16,0],["रुचि र बानी","रुचि र बानी",36,36,16,0],["हाम्रो संस्कृति","हाम्रो संस्कृति",37,37,16,0],["सञ्चार प्रविधि र बजार","सञ्चार प्रविधि र बजार",38,38,17,0],["हाम्रा क्रियाकलाप","हाम्रो क्रियाकलाप",39,39,17,0],["हाम्रो वरपरको संसार","हाम्रो वरपरको संसार",40,40,18,0]],"3":[["म र मेरो परिवार","म र मेरो परिवार",42,42,11,0],["मेरो दैनिक जीवन","मेरो दैनिक जीवन",43,43,13,0],["हाम्रो समुदाय","हाम्रो समुदाय",44,44,15,0],["मेरो विद्यालय","हाम्रो विद्यालय",45,45,17,0],["हाम्रो वातावरण","हाम्रो वातावरण",46,46,18,0],["मेरो सिर्जना","मेरो सिर्जना",47,47,19,0],["रुचि र बानी","रुचि र बानी",48,49,20,0],["हाम्रो संस्कृति","हाम्रो संस्कृति",49,50,22,0],["सञ्चार प्रविधि र बजार","सञ्चार प्रविधि र बजार",50,51,22,0],["हाम्रा क्रियाकलाप","हाम्रो क्रियाकलाप",51,52,23,0],["हाम्रो वरपरको संसार","हाम्रो वरपरको संसार",52,53,23,0]]};
 const {v46LowerLanguageReference}=await import('./primary-assessment-v46-lower-language.mjs');
 for(const grade of ['2','3']){
  const ref=assessmentThemeReference({catalogue,grade,subject:'nepali'}),old=v46LowerLanguageReference(grade,'nepali');
  assert.equal(ref.rows.length,11);
  for(const [i,[name,printedTheme,page,end,count,extra]] of expected[grade].entries()){
   const r=ref.rows[i];assert.equal(r.theme,name);assert.equal(r.printedTheme,printedTheme);assert.equal(r.alternateSourcePage,page);assert.equal(r.alternateSourceEndPage,end);assert.equal(r.alternateSourceUrl,ref.guide.alternatePdf+'#page='+page);
   assert.equal(r.printedCount,count);assert.equal(r.printedOutcomeRatingRows,count+extra);assert.equal(r.printedAssessmentRows,count+extra+1);assert.equal(r.printedMeasurementRows,1);
   assert.equal(r.count,grade==='3'&&i>=9?22:count);assert.equal(r.fullMarks,r.count*4);assert.deepEqual(r.sourceRows,old[i].sourceRows);assert.equal(r.page,old[i].page);assert.match(r.sourceCountNote,/मापन/);
   if(r.count!==count)assert.match(r.sourceCountNote,/मिलान बाँकी/);
  }
  assert.equal(ref.learningAchievements,grade==='2'?165:201);assert.equal(ref.rawFullMarks,ref.learningAchievements*4);
  assert.equal(ref.rows.reduce((n,r)=>n+r.printedCount,0),grade==='2'?165:203);
  assert.equal(ref.rows.reduce((n,r)=>n+r.printedAssessmentRows,0),grade==='2'?178:214);
  assert.equal(ref.officialAssessmentApproved,false);assert.equal(ref.writeAuthorized,false);
 }
 console.log('PASS Grade 2/3 Nepali visual source evidence: 22 forms, 368 printed outcome cells; distinct rating and measurement rows, preserve draft identity');
}
