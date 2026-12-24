// Offline, unapproved grade-sheet HTML print preview. Never fetches or writes school data.
import {createIemisGradeSheetPreview,previewIemisGradeSheet} from './iemis-grade-sheet-preview.mjs';
import {iemisGrade,iemisSubjectKey} from './iemis-ledger.js';
import {todayAssessmentDate2083} from './assessment-date-2083.mjs';
const esc=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
// IEMIS-style background: the school's English name (School Settings), small light text repeated
// row by row (alternate rows shifted half a tile) across the whole Grade Sheet, under the content.
export function schoolWatermarkTile(name){
 const text=String(name??'').replace(/\s+/g,' ').trim().slice(0,160)||'SCHOOL';
 const w=Math.max(60,Math.round(text.length*5.4+8)),h=26;
 const x=v=>v.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
 const t=(px,py)=>'<text x="'+px+'" y="'+py+'" font-family="Arial,sans-serif" font-size="10.5" fill="#5a5a5a">'+x(text)+'</text>';
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'">'+t(4,10)+t(4-w/2,23)+t(4+w/2,23)+'</svg>';
 return {svg,width:w,height:h,text};
}
function schoolWatermarkCss(){
 return '.sheet .wm{position:absolute;inset:0;z-index:-1;overflow:hidden;pointer-events:none;user-select:none;-webkit-print-color-adjust:exact;print-color-adjust:exact;color:#000;opacity:.045;font:8pt/16px Arial,sans-serif;white-space:nowrap}.sheet .wm div:nth-child(even){margin-left:-28mm}';
}
function watermarkLayer(name){
 const text=esc(String(name??'').replace(/\s+/g,' ').trim().slice(0,160)||'SCHOOL');
 const line='<div>'+Array(10).fill(text).join(' &nbsp; &nbsp; ')+'</div>';
 return '<div class="wm" aria-hidden="true">'+line.repeat(80)+'</div>';
}
export function renderIemisGradeSheetPrint({school,...args}){
 if(!school||typeof school.nameEnglish!=='string'||!school.nameEnglish.trim()||school.nameEnglish.length>160)throw Error('Valid school name required');
 return renderResolvedGradeSheet(school,args,previewIemisGradeSheet(args));
}
// Lazily validate the complete snapshot once, then render each requested student.
export function createIemisGradeSheetPrinter({school,...args}){
 const snapshot=structuredClone({school,...args});
 let preview;
 return studentId=>{
  if(!preview)preview=createIemisGradeSheetPreview(snapshot);
  return renderResolvedGradeSheet(snapshot.school,{...snapshot,studentId},preview(studentId));
 };
}
// Only used by the separately verified configured-grade review. Same design and warning.
export function renderConfiguredGradeSheetPreview({school,students,subjects,student,academicYear,published=false}){
 if(!student||student.gpa!==null&&(!Number.isFinite(student.gpa)||student.gpa<0||student.gpa>4))throw Error('Valid preview GPA or explicitly missing GPA required');
 // Online Result publication: complete marks only; same layout without preview watermark.
 if(published===true&&(student.incomplete===true||!Array.isArray(student.subjects)||!student.subjects.length))throw Error('Complete marks required to publish a Grade Sheet');
 return renderResolvedGradeSheet(school,{students,subjects,academicYear},{ready:true,student},false,published===true);
}
// Blank design only: no real identity, grades, GPA, Firebase access or records.
export function renderGradeSheetLayoutSample(term){
 if(!['1st','final'].includes(term))throw Error('Sample layout must be Terminal or Final');
 const subjects=['Nepali','English','Mathematics','Science and Technology','Social Studies','Health and Physical Education','Optional Subject'].map((name,i)=>({id:'sample'+i,name}));
 const students=[{id:'sample',nameEnglish:'Sample Student'}];
 return renderResolvedGradeSheet({nameEnglish:'SAMPLE SCHOOL',nameNepali:'नमुना विद्यालय',addressEnglish:'School Address'},{students,subjects},{ready:true,student:{studentId:'sample',studentName:'Sample Student',classNo:'—',term,subjects:subjects.map(s=>({subjectId:s.id,creditHour:'—',summary:{}})),gpa:null}},true);
}
function renderResolvedGradeSheet(school,args,result,layoutOnly=false,published=false){
 if(!school||typeof school.nameEnglish!=='string'||!school.nameEnglish.trim()||school.nameEnglish.length>160)throw Error('Valid school name required');
 if(!result.ready)return {ready:false,reason:result.reason,html:null};
 const student=result.student;
 const identity=args.students.find(s=>s.id===student.studentId);
 const reg=identity?.studentIemisNo||identity?.studentIemisId||identity?.iemisStudentNo||identity?.studentIemisCode||identity?.studentIemisNumber||identity?.registrationNo||identity?.iemisNumber||identity?.iemisNo||'';
 const symbol=identity?.symbolNo||identity?.symbolNumber||identity?.examSymbolNo||'';
 const dob=identity?.dob||identity?.dateOfBirth||'';
 // Terminal (1st/2nd/3rd) sheets carry no Date of Birth; the Final sheet keeps it.
 const finalTerm=student.term==='final';
 const roll=[identity?.rollNo,identity?.roll,identity?.rollNumber].find(v=>v!==undefined&&v!==null&&String(v).trim()!=='')??'';
 const detail=[['Roll No.',roll],['Registration No.',reg],['Symbol No.',symbol],...(finalTerm?[['Date of Birth',dob]]:[])].filter(([,value])=>value!==''&&value!=null).map(([label,value])=>esc(label)+': '+esc(value)).join(' | ');
 if(school.addressEnglish!==undefined&&(typeof school.addressEnglish!=='string'||school.addressEnglish.length>250))throw Error('Invalid school address');
 // Live IEMIS observation 2026-12-06: Grade IX, First Term, 2083 only.
 // Keep other classes/terms and custom configured maxima unchanged. The
 // configured reader may pass 2083 only after exact IEMIS schema comparison.
 const observedIX=!layoutOnly&&String(student.classNo)==='9'&&student.term==='1st'&&args.academicYear==='2083';
 // V46 2083 Class I–V Grade Sheet layout: Subjects | CH | GP | Grade | Remarks, GPA row in the table,
 // 26-hour credit note and the grade details table (school-approved V46 policy).
 const primarySheet=!layoutOnly&&!observedIX&&/^[1-5]$/.test(String(student.classNo));
 // Classes 11/12, as on the NEB sheet: Theory and Internal/Practical on their own lines.
 const upperSheet=!layoutOnly&&/^1[12]$/.test(String(student.classNo));
 const anyAbsent=!layoutOnly&&student.subjects.some(item=>item.summary?.absent===true);
 const sourceName=item=>args.subjects.find(s=>s.id===item.subjectId)?.name??item.subjectId;
 const order=['nepali','english','mathematics','science & technology','social studies','opt.i environment science','opt.ii computer science'];
 const orderKey=item=>{const key=iemisSubjectKey(sourceName(item));if(key==='environment science'||key==='environmental science'||key==='opt.i environmental science')return 'opt.i environment science';if(key==='computer'||key==='computer science')return 'opt.ii computer science';return key};
 const rank=item=>{const i=order.indexOf(orderKey(item));return i<0?order.length:i};
 const ordered=observedIX?[...student.subjects].sort((a,b)=>rank(a)-rank(b)):student.subjects;
 // The catalogue stores annual credits. The 2083 First and Second Term
 // sheets use half of each annual credit through Class VIII. In IX–X the
 // internal full marks determine the credit used in the existing ledger GPA.
 const terminalCredits=args.academicYear==='2083'&&['1st','2nd'].includes(student.term)&&/^(?:[1-9]|10)$/.test(String(student.classNo));
 const credit=item=>{
  if(!terminalCredits)return item.creditHour;
  return Number(student.classNo)<=8?item.creditHour/2:item.summary?.inFull?item.creditHour*item.summary.inFull/100:null;
 };
 const tableHead=upperSheet?'<th>S.N.</th><th>Subjects</th><th>Credit Hour (CH)</th><th>Grade Point (GP)</th><th>Grade</th><th>Final Grade (FG)</th><th>Remarks</th>':primarySheet?'<th>S.N.</th><th>Subjects</th><th>CH</th><th>Grade Point (GP)</th><th>Grade</th><th>Remarks</th>':observedIX?'<th>S.N.</th><th>Subjects</th><th>CH</th><th>Grade</th><th>Grade Point(GP)</th>':'<th>S.N.</th><th>Subject</th><th>CH</th><th>Obtained / Full</th><th>Internal Grade</th><th>Theory Grade</th><th>Total Grade</th><th>Grade Point</th>';
 const subjects=ordered.map((item,index)=>{
  const summary=item.summary??{};
  if(upperSheet){
   const parts=[['TH','theoryFull','theoryGrade'],['IN','inFull','inGrade']].filter(([,k])=>summary[k]>0),span=parts.length>1?' rowspan="'+parts.length+'"':'';
   const num=n=>Number.isFinite(n)?String(Number(n.toFixed(2))):'—';
   return parts.map(([label,fk,gk],i)=>{
    const g=summary.absent?null:summary[gk],ch=Number.isFinite(item.creditHour)?item.creditHour*summary[fk]/summary.full:null;
    return '<tr><td>'+(i?'':index+1)+'</td><td>'+esc(sourceName(item)+' ('+label+')')+'</td><td>'+esc(num(ch))+'</td><td>'+esc(Number.isFinite(g?.point)?g.point.toFixed(1):'—')+'</td><td>'+esc(summary.absent?'Abs':g?.grade??'—')+'</td>'
     +(i?'':'<td'+span+'><b>'+esc(summary.absent?'Abs':summary.totalGrade?.grade??'—')+'</b></td><td'+span+'>'+esc(summary.absent?'Absent':summary.missing?'Pending':summary.totalGrade?.grade==='NG'?'Not Graded':'')+'</td>')+'</tr>';
   }).join('');
  }
  if(primarySheet){
   const g=summary.totalGrade,ok=!summary.absent&&g&&typeof g.grade==='string';
   return '<tr><td>'+(index+1)+'</td><td>'+esc(sourceName(item))+'</td><td>'+esc(Number.isFinite(credit(item))?credit(item):'—')+'</td><td>'+esc(ok&&Number.isFinite(g.point)?g.point.toFixed(1):'—')+'</td><td><b>'+esc(summary.absent?'Abs':ok?g.grade:'Pending')+'</b></td><td>'+esc(summary.absent?'ABSENT':ok?String(g.remark??'').toUpperCase():'PENDING')+'</td></tr>';
  }
  if(observedIX)return '<tr><td>'+(index+1)+'</td><td>'+esc(sourceName(item))+'</td><td>'+esc(Number.isFinite(credit(item))?credit(item).toFixed(2):'Missing')+'</td><td>'+esc(summary.absent?'Abs':summary.totalGrade?.grade??'Missing')+'</td><td>'+esc(summary.absent?'—':summary.totalGrade?.point?.toFixed(1)??'Missing')+'</td></tr>';
  return '<tr><td>'+String(index+1)+'</td><td>'+esc(sourceName(item))+'</td><td>'+esc(Number.isFinite(credit(item))?credit(item):'Missing')+'</td><td>'+(summary.absent?'Abs':esc(summary.obtained??'Missing')+' / '+esc(summary.full??'Missing'))+'</td><td>'+esc(summary.absent?'Abs':summary.inGrade?.grade??'Missing')+'</td><td>'+esc(summary.theoryFull===0?'—':summary.absent?'Abs':summary.theoryGrade?.grade??'Missing')+'</td><td>'+esc(summary.absent?'Abs':summary.totalGrade?.grade??'Missing')+'</td><td>'+esc(summary.absent?'—':summary.totalGrade?.point??'Missing')+'</td></tr>';
 }).join('');
 if(school.nameNepali!==undefined&&(typeof school.nameNepali!=='string'||school.nameNepali.length>160))throw Error('Invalid Nepali school name');
 if(school.addressNepali!==undefined&&(typeof school.addressNepali!=='string'||school.addressNepali.length>250))throw Error('Invalid Nepali school address');
 const name=esc(school.nameEnglish),address=esc(school.addressEnglish??'');
 // School profile logo, top-left as on the V46 sheet. Only inline PNG/JPEG/WebP data is accepted.
 const logo=typeof school.logoDataUrl==='string'&&school.logoDataUrl.length<=900000&&/^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(school.logoDataUrl)?school.logoDataUrl:'';
 const logoImg=logo&&!layoutOnly?'<img class="school-logo" src="'+logo+'" alt="School logo">':'';
 const termTitle={'1st':'First Terminal Examination','2nd':'Second Terminal Examination','3rd':'Third Terminal Examination',final:'Annual (Final) Examination'}[student.term]??'';
 const year=args.academicYear==='2083'?'2083 B.S.':'';
 const examLine=!layoutOnly&&termTitle?'<p class="exam-line"><b>'+esc(termTitle+(year?', '+year:''))+'</b></p>':'';
 const issued=typeof args.issueDate==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(args.issueDate)?args.issueDate:todayAssessmentDate2083();
 const issueLine=layoutOnly?'':'<p class="issue-date">Date of Issue: '+(issued?esc(issued)+' B.S.':'..................')+'</p>';
 // Owner request: the Grade Sheet shows only the English school name, on one line.
 const nepaliName='';
 const nameLen=Math.max(1,String(school.nameEnglish).trim().length),cardNamePt=Math.min(12.5,330/nameLen).toFixed(2),finalNamePt=Math.min(19,560/nameLen).toFixed(2);
 const nepaliAddress=school.addressNepali?.trim()?'<p lang="ne">'+esc(school.addressNepali)+'</p>':'';
 // Presentation only: use the same physical frame thickness at both sizes.
 // Final is a full A4 portrait sheet; each terminal print is one A5 portrait card.
 const finalDesign=student.term==='final';
 const pageStyle=finalDesign
  ?'@page{size:A4 portrait;margin:10mm}.sheet{width:190mm;min-height:276mm;padding:11mm}.sheet h1{font-size:19pt}.sheet h2{font-size:17pt}.sheet td,.sheet th{padding:2mm;font-size:10pt}'
  :'@page{size:A5 portrait;margin:6mm}.sheet{width:136mm;min-height:197mm;padding:6mm}.sheet h1{font-size:13pt}.sheet h2{font-size:12pt}.sheet p,.sheet footer{font-size:8pt;margin:3px}.sheet table{margin-top:10px}.sheet td,.sheet th{padding:1mm;font-size:8pt}.sheet .notice{padding:3px}';
 let totalCredit='';
 if(terminalCredits){
  const total=ordered.some(item=>!Number.isFinite(credit(item)))?'—':ordered.reduce((sum,item)=>sum+credit(item),0).toFixed(2);
  totalCredit=primarySheet
   ?'<tr><td></td><td><b>TOTAL</b></td><td><b>'+total+'</b></td><td colspan="3"></td></tr>'
   :observedIX
   ?'<tr><td></td><td><b>Total</b></td><td>'+total+'</td><td colspan="2"></td></tr>'
   :'<tr><td colspan="2"><b>Total Credit Hours</b></td><td>'+total+'</td><td colspan="5"></td></tr>';
 }
 // Owner request: no Total Credit Hours row on the Grade Sheet.
 totalCredit='';
 const gpaText=layoutOnly?'Missing':Number.isFinite(student.gpa)?student.gpa.toFixed(2):anyAbsent?'— (Absent in one or more subjects)':'Missing';
 if(upperSheet)totalCredit+='<tr class="gpa-row"><td colspan="7"><b>GRADE POINT AVERAGE (GPA): '+esc(Number.isFinite(student.gpa)?student.gpa.toFixed(2):anyAbsent?'— (Absent)':ordered.some(x=>x.summary?.totalGrade?.grade==="NG")?'— (NG)':'—')+'</b></td></tr>';
 if(primarySheet)totalCredit+='<tr class="gpa-row"><td colspan="6"><b>GRADE POINT AVERAGE (GPA): '+esc(gpaText)+'</b></td></tr>';
 // Remarks box under GPA, chosen from the GPA (owner wording style: encouraging, short).
 const remarkText=layoutOnly||!Number.isFinite(student.gpa)?'':student.gpa>=3.6?'Outstanding! Keep it up.':student.gpa>=3.2?'Excellent! Keep working hard.':student.gpa>=2.8?'Very good. You can do even better.':student.gpa>=2.4?'Good. More hard work needed.':student.gpa>=2.0?'Satisfactory. Needs hard work.':student.gpa>=1.6?'Acceptable. Needs much more effort.':'Needs serious improvement and regular study.';
 const remarkBox='<div class="remark-box"><b>REMARKS:</b> <span>'+esc(remarkText||(layoutOnly?'':'—'))+'</span></div>';
 const gradeDetails=observedIX||primarySheet?'<p class="scale-note">1. One Credit Hour equals '+(primarySheet?'26':'32')+' hours</p><p class="scale-title">Details of Grade Sheet</p><table class="grade-scale"><thead><tr><th>S.N.</th><th>Achievement in Percent</th><th>Grade</th><th>Description</th><th>Grade Point</th></tr></thead><tbody>'+[[90,'90 to 100'],[80,'80 to below 90'],[70,'70 to below 80'],[60,'60 to below 70'],[50,'50 to below 60'],[40,'40 to below 50'],[35,'35 to below 40'],[0,'0 to below 35']].map(([min,range],i)=>{const g=iemisGrade(min);return '<tr><td>'+(i+1)+'</td><td>'+range+'</td><td>'+g.grade+'</td><td>'+g.remark+'</td><td>'+(g.point===null?'':g.point.toFixed(1))+'</td></tr>'}).join('')+'</tbody></table><div class="preview-signatures"><div class="sig"><span>Class Teacher (Checked by)</span></div><div class="sig"><span>Approved by</span></div><div class="sig"><span>Head Teacher</span>'+issueLine+'</div></div>':upperSheet?'<p class="scale-note">TH: Theory, IN: Internal / Practical. One credit hour equals 32 hours. NG: Not Graded (below 35% in TH or below 40% in IN).</p>':'';
 const observedCss=upperSheet?(finalDesign?'.sheet .marks-table td,.sheet .marks-table th{padding:1.5mm 1.2mm;font-size:9.5pt}':'.sheet .marks-table td,.sheet .marks-table th{padding:.6mm .7mm;font-size:7.4pt}.sheet .marks-table{margin-top:6px}')+'.sheet .marks-table td[rowspan]{vertical-align:middle}.sheet .scale-note{text-align:left;font-size:'+(finalDesign?'8.5':'6.8')+'pt;margin:2mm 1mm 0}':primarySheet?'.sheet .marks-table td,.sheet .marks-table th{text-align:center}'+(finalDesign?'':'.sheet .marks-table td,.sheet .marks-table th{padding:.55mm .8mm;font-size:7.6pt}.sheet .marks-table{margin-top:6px}.sheet .scale-note,.sheet .scale-title{font-size:7pt;margin:2px}.sheet .grade-scale td,.sheet .grade-scale th{padding:.25mm!important;font-size:6.5pt!important}.sheet footer{margin-top:3px;font-size:7pt}')+'.sheet .marks-table td:first-child,.sheet .marks-table th:first-child{width:7%}.sheet table.marks-table th:nth-child(2),.sheet table.marks-table td:nth-child(2){text-align:left;width:40%!important}.sheet .gpa-row td{text-align:center}.sheet .grade-scale{margin-top:2px}.sheet .grade-scale td,.sheet .grade-scale th{padding:.45mm;font-size:6.8pt;text-align:center}.sheet .scale-note,.sheet .scale-title{text-align:left;margin:3px}.sheet .scale-title{font-weight:700}.sheet .preview-signatures{display:flex;justify-content:space-between;margin-top:14px;font-size:8pt}.sheet .preview-signatures span{border-top:1px solid #555;padding-top:2px}':observedIX?'.sheet .marks-table td:first-child,.sheet .marks-table th:first-child{width:7%}.sheet .marks-table td:nth-child(2),.sheet .marks-table th:nth-child(2){width:50%}.sheet .marks-table td,.sheet .marks-table th{padding:.65mm;font-size:7.8pt}.sheet .grade-scale{margin-top:2px}.sheet .grade-scale td,.sheet .grade-scale th{padding:.45mm;font-size:6.8pt}.sheet .grade-scale td:nth-child(2),.sheet .grade-scale th:nth-child(2){width:30%}.sheet .grade-scale td:nth-child(4),.sheet .grade-scale th:nth-child(4){width:29%}.sheet .scale-note,.sheet .scale-title{font-size:7.2pt;margin:3px}.sheet .scale-title{font-weight:700}.sheet .preview-signatures{display:flex;justify-content:space-between;margin-top:8px;font-size:7pt}.sheet .preview-signatures span{border-top:1px solid #555;padding-top:2px}.sheet footer{margin-top:5px}':'';
 // Terminal (1st/2nd/3rd) sheets use the school's Progress Report Card head: logo, school name,
 // address, examination title, red ribbon and the dotted Name/Grade/Symbol/Reg. lines.
 const card=!layoutOnly&&student.term!=='final';
 const ribbon='<svg class="ribbon" viewBox="0 0 1940 240" role="img" aria-label="Progress Report Card"><g fill="#fff" stroke="#d8312a" stroke-width="7" stroke-linejoin="miter"><path d="M45 45 H550 V188 H45 L282 116 Z"/><path d="M1895 38 H1290 V194 H1895 L1600 116 Z"/><rect x="345" y="47" width="215" height="30" rx="15"/><rect x="1290" y="40" width="240" height="34" rx="17"/><rect x="345" y="62" width="1185" height="156" rx="13"/></g><path d="M352 74 Q352 62 372 62 H545" fill="none" stroke="#d8312a" stroke-width="5"/><path d="M1523 72 Q1523 60 1503 60 H1300" fill="none" stroke="#d8312a" stroke-width="5"/><text x="938" y="170" text-anchor="middle" font-family="\'Times New Roman\',Times,Georgia,serif" font-size="78" font-weight="bold" textLength="1000" lengthAdjust="spacingAndGlyphs" fill="#d8312a">PROGRESS REPORT CARD</text></svg>';
 const cardYear=args.academicYear==='2083'?' - 2083':'';
 const infoTable='<table class="student-info"><tr><td class="lab">NAME:</td><td class="fill">'+esc(student.studentName)+'</td><td class="lab">GRADE:</td><td class="fill">'+esc(student.classNo)+'</td></tr><tr><td class="lab">ROLL NO.:</td><td class="fill">'+esc(roll)+'</td><td class="lab">IEMIS REG. NO.:</td><td class="fill">'+esc(reg)+'</td></tr></table>';
 const cardHead=logoImg+'<header class="card-head"><h1>'+name+'</h1>'+nepaliName+'<p class="card-addr">'+address+'</p>'+nepaliAddress+'<p class="card-exam">'+esc(termTitle.toUpperCase()+cardYear)+'</p></header>'+ribbon+'<h2 class="preview-mark">GRADE SHEET — UNAPPROVED PREVIEW</h2><p class="notice">NOT VALID FOR OFFICIAL USE</p>'+infoTable;
 const cardCss='.sheet .card-head{padding:0 17mm}.sheet .card-head h1{font-family:Georgia,"Times New Roman",serif;text-transform:uppercase;color:#1a1aa6;margin:2px 0;font-size:12.5pt;line-height:1.15}.sheet .card-head p{text-transform:uppercase;color:#1a1aa6;margin:2px}.sheet .card-head .card-exam{font-weight:bold;font-family:Georgia,"Times New Roman",serif}.sheet .school-logo{top:7mm}.sheet .preview-mark{font-size:7pt;font-weight:normal;letter-spacing:.3px;margin:1px 0 0}.sheet .preview-mark+.notice{border:none;padding:0;margin:0 0 2px;font-size:6.5pt;font-weight:normal;color:#c40000}.sheet .ribbon{display:block;width:84%;height:auto;margin:2px auto 0}.sheet .student-info{margin-top:3px;table-layout:auto}.sheet .student-info td{border:none;padding:.6mm .8mm;width:auto!important;white-space:nowrap}.sheet .student-info td.lab{font-weight:bold;color:#1a1aa6}.sheet .student-info td.fill{border-bottom:1px dashed #1a1aa6;font-weight:bold;text-transform:uppercase;white-space:normal;width:40%!important}';
 let html='<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Grade Sheet Preview</title><meta name="robots" content="noindex,nofollow"><style>html{-webkit-text-size-adjust:100%;text-size-adjust:100%}body{font-family:Arial,sans-serif;color:#111;margin:0}.sheet{position:relative;isolation:isolate;box-sizing:border-box;border:1.4mm solid #1000cc;margin:0 auto;overflow-wrap:anywhere}.sheet:after{content:"";position:absolute;inset:1.2mm;border:.55mm solid #1000cc;pointer-events:none;z-index:1}.sheet h1,.sheet th{color:#102b65}.sheet h2{color:#c40000}.sheet table{table-layout:fixed}.sheet td,.sheet th{border-color:#1000cc}.sheet td:nth-child(2),.sheet th:nth-child(2){width:26%}.sheet td:first-child,.sheet th:first-child{width:5%} '+schoolWatermarkCss()+'h1,h2,p{text-align:center;margin:7px}h1{font-size:20px}h2{font-size:16px}.notice{border:2px solid #555;padding:7px;font-weight:bold}table{border-collapse:collapse;width:100%;margin-top:20px}td,th{border:1px solid #555;padding:8px;text-align:left}footer{margin-top:22px;font-size:12px}.sheet .school-logo{position:absolute;left:5mm;top:5mm;width:18mm;height:18mm;object-fit:contain;z-index:2}.sheet .school-logo~h1,.sheet .school-logo~h1+p{padding:0 19mm}.sheet .preview-signatures{display:flex;justify-content:space-between;margin-top:14px;font-size:8pt}.sheet .preview-signatures span{border-top:1px solid #555;padding-top:2px}.sheet .issue-date{text-align:left;margin:6px 3px 0;font-size:8pt}.sheet .exam-line{margin:3px}'+pageStyle+observedCss+(card?cardCss:'')+'@media screen{.sheet{max-width:100%}.sheet .marks-table th{overflow-wrap:normal;word-break:normal}.sheet .marks-table td:nth-child(2){overflow-wrap:break-word;word-break:normal}}@media print{.sheet{break-inside:avoid}body{-webkit-print-color-adjust:exact;print-color-adjust:exact}}.sheet .marks-table{table-layout:auto;width:100%}.sheet .marks-table td,.sheet .marks-table th{overflow-wrap:normal;word-break:normal;hyphens:none}.sheet .marks-table td:not(:nth-child(2)){white-space:nowrap}.sheet .marks-table td{width:auto!important}.sheet .marks-table th:nth-child(2){width:34%}.sheet .gpa-row td{text-align:right!important;padding-right:12%!important;letter-spacing:.4px;color:#1a1aa6}.sheet .marks-table td,.sheet .marks-table th{text-align:center}.sheet .marks-table td:nth-child(2),.sheet .marks-table th:nth-child(2){text-align:left}.sheet .grade-scale td,.sheet .grade-scale th{text-align:center!important}.sheet .preview-signatures{display:flex!important;justify-content:space-between;align-items:flex-start;margin-top:12mm!important}.sheet .preview-signatures .sig{flex:1;text-align:center}.sheet .preview-signatures .sig:first-child{text-align:left}.sheet .preview-signatures .sig:last-child{text-align:right}.sheet .preview-signatures .sig span{display:inline-block;min-width:30mm;text-align:center;border-top:1px dashed #1a1aa6!important;color:#1a1aa6}.sheet .preview-signatures .issue-date{margin:4px 0 0!important;text-align:right;font-weight:bold;color:#1a1aa6}.sheet .pv,.sheet .preview-mark,.sheet h2+.notice,.sheet footer.dev-note{display:none!important}'+'.sheet h1{white-space:nowrap}.sheet .card-head h1{font-size:'+cardNamePt+'pt!important}'+(card?'':'.sheet h1{font-size:'+finalNamePt+'pt!important}')+''+'.sheet .remark-box{border:1px solid #1000cc;margin-top:2.5mm;width:fit-content;max-width:100%;box-sizing:border-box;padding:.7mm 2.2mm;text-align:left;color:#1a1aa6;font-size:'+(finalDesign?'10':'8')+'pt}.sheet .remark-box b{margin-right:2mm}.sheet .remark-box span{color:#111;font-weight:600}'+'</style></head><body><main class="sheet" data-watermark="'+name+'" data-term="'+esc(student.term)+'">'+watermarkLayer(school.nameEnglish)+(card?cardHead:logoImg+'<h1>'+name+'</h1>'+nepaliName+'<p>'+address+'</p>'+nepaliAddress+'<h2>'+(layoutOnly?'GRADE SHEET — SAMPLE DESIGN ONLY':'GRADE SHEET<span class="pv"> — UNAPPROVED PREVIEW</span>')+'</h2><p class="notice">NOT VALID FOR OFFICIAL USE</p><p>Student: '+esc(student.studentName)+' | Class: '+esc(student.classNo)+' | Term: '+esc(student.term)+'</p>'+examLine+(detail?'<p>'+detail+'</p>':''))+(student.incomplete===true&&!layoutOnly?'<p class="notice">INCOMPLETE MARKS — Missing entries and unavailable grades are marked Missing. GPA remains Missing until all configured subject marks are saved.</p>':student.gpa===null&&!layoutOnly&&!anyAbsent&&!upperSheet?'<p class="notice">GPA: Missing — this record does not currently have a calculable GPA.</p>':'')+'<table class="marks-table"><thead><tr>'+tableHead+'</tr></thead><tbody>'+subjects+totalCredit+(primarySheet||upperSheet?'':'<tr class="gpa-row"><td colspan="'+(tableHead.match(/<th[ >]/g)||[]).length+'"><b>GPA: '+esc(gpaText)+'</b></td></tr>')+'</tbody></table>'+remarkBox+(gradeDetails.includes('<div class="preview-signatures">')?gradeDetails:gradeDetails+(layoutOnly?'':'<div class="preview-signatures"><div class="sig"><span>Class Teacher (Checked by)</span></div><div class="sig"><span>Approved by</span></div><div class="sig"><span>Head Teacher</span>'+issueLine+'</div></div>'))+'<footer'+(layoutOnly?'':' class="dev-note"')+'>'+(layoutOnly?'Blank layout only. No student marks or grades.':'Read-only development preview. Verify against official IEMIS before issuing certificates.')+'</footer></main></body></html>';
 if(published&&!layoutOnly){
  const swap=(a,b)=>{if(html.split(a).length!==2)throw Error('Grade Sheet layout changed');html=html.replace(a,()=>b)};
  swap('<title>Grade Sheet Preview</title>','<title>Grade Sheet</title>');
  if(card)swap('GRADE SHEET — UNAPPROVED PREVIEW','GRADE SHEET');else swap('<span class="pv"> — UNAPPROVED PREVIEW</span>','');
  swap('<footer class="dev-note">','<footer>');
  swap('<p class="notice">NOT VALID FOR OFFICIAL USE</p>','');
  if(card)swap('<h2 class="preview-mark">GRADE SHEET</h2>','');
  swap('Read-only development preview. Verify against official IEMIS before issuing certificates.','Published online by the school. Opened with the student Result Code.');
  // The school-name watermark stays on the published sheet, as on the IEMIS Grade Sheet.
  return {ready:true,reason:null,html,published:true};
 }
 return {ready:true,reason:null,html};
}


// Compose two existing, verified terminal previews. This copies the original
// student markup verbatim; no marks, grade, GPA or identity is recomputed.
export function combineTerminalGradeSheets(printFor,studentIds,term){
 if(!['1st','2nd','3rd'].includes(term)||typeof printFor!=='function'||!Array.isArray(studentIds)||studentIds.length!==2||new Set(studentIds).size!==2||studentIds.some(id=>typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id)))throw Error('Two distinct terminal students required');
 const parts=studentIds.map(id=>{
  const result=printFor(id);
  if(!result?.ready)return null;
  const match=result.html?.match(/^([\s\S]*<\/head><body>)(<main class="sheet"[^>]*>[\s\S]*<\/main>)<\/body><\/html>$/);
  if(!match||!match[1].includes('@page{size:A5 portrait;margin:6mm}')||!match[2].includes('data-term="'+term+'"')||!match[2].includes('NOT VALID FOR OFFICIAL USE'))throw Error('Original terminal preview required');
  return {head:match[1],sheet:match[2]};
 });
 if(parts.some(p=>!p))return {ready:false,reason:'Both student previews must be ready',html:null};
 if(parts[0].head!==parts[1].head)throw Error('Terminal preview styles differ');
 const css='@page{size:A4 landscape;margin:6mm}.terminal-pair{display:grid;grid-template-columns:136mm 136mm;gap:8mm;justify-content:center;align-items:start;width:280mm;margin:0 auto}.terminal-pair>.sheet{width:136mm;max-width:none;min-height:197mm;margin:0;break-inside:avoid}.terminal-pair .sheet{overflow:visible}@media print{.terminal-pair{break-inside:avoid}}';
 const head=parts[0].head.replace('</style>',''+css+'</style>');
 return {ready:true,reason:null,html:head+'<div class="terminal-pair">'+parts.map(p=>p.sheet).join('')+'</div></body></html>'};
}
