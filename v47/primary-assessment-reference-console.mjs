import {setRevisionAction} from './save-control-presentation.mjs';
import {createClassAssessmentEntry} from './primary-assessment-class-entry.mjs';
import {connectSchoolFirebase,enforceSchoolIdle,bindVerifiedModuleActivity} from './school-firebase-client.mjs';
import {validateSchoolId,schoolRouteHint} from './school-paths.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
import {subjectsForGrade,assessmentThemeReference} from './primary-assessment-reference.mjs';
import {loadCompleteClassRoster} from './complete-class-roster.mjs';
import {readObservationPortfolio,exportObservationPortfolio,readIndicatorPortfolio,exportIndicatorPortfolio,readPortfolioPrintModel,exportPortfolioWord} from './primary-assessment-portfolio.mjs';
import {parseLocalAssessmentSource,readLocalAssessmentSource,saveLocalAssessmentSource} from './primary-assessment-local-source.mjs';
import {readSchoolSubjectCatalog} from './subject-catalog-view.mjs';
import {loadPrimaryEntrySubjects,loadPrimaryEntryWorksheet,loadAdminAssessmentWorksheet,primarySubjectKey,draftThemeSlots} from './primary-assessment-teacher-worksheet.mjs';
import {assessmentStagePercentage,formatAssessmentStagePercentage,reviewCombinedAchievement,formatCombinedAchievement,formatAnnualAchievement,upperAssessmentGrade,lowerAssessmentGrade} from './primary-assessment-percentage.mjs';
import {scoreSeroferoDraft,v46SeroferoPrintedNumber} from './primary-assessment-v46-serofero-text.mjs';
import {todayAssessmentDate2083} from './assessment-date-2083.mjs';
import {readCanonicalCdcWorksheet,readCanonicalCdcSubjectSummary} from './primary-assessment-canonical-reader.mjs';
import {buildCanonicalCdcRecords} from './primary-assessment-canonical-record-builder.mjs';
import {saveCanonicalCdcAssessment} from './primary-assessment-canonical-save.mjs';
import {validateMathDraftValues,hasAssessmentStages} from './primary-assessment-math-draft.mjs';
import {readAnnualReview,annualReviewHeaders,exportUpperAnnualReview,annualAnnexPrintModel} from './primary-assessment-annual-review.mjs';
import {readSubjectProgressReport,exportSubjectProgressReport} from './primary-assessment-progress-report.mjs';
import {readAssessmentDraftProgress} from './primary-assessment-draft-progress.mjs';
import {readSavedAssessmentDraftReport,exportSavedAssessmentDraft,readClassAssessmentDraftReports,exportClassAssessmentDraftReports,summarizeClassDraftCoverage,readClassSubjectCoverage,classSubjectCoverageWorkbook} from './primary-assessment-draft-export.mjs';
import {neError} from './nepali-feedback.mjs';
import {readTeacherDashboardDuties} from './teacher-dashboard-duties.mjs';
import {readMemberDisplayNames,memberAccountLabel} from './teacher-staff-link.mjs';
export function mountPrimaryAssessment({root=document,connection=null,requestedSchool=schoolRouteHint(location.search),expectedRole=null,isCurrent=()=>true,requestedHash=location.hash,printDocument=null,entry=true}={}){
let disposed=false,unsubscribe=null;
const active=()=>!disposed&&isCurrent();
const $=id=>root.getElementById(id);
// V46-style simple page: CDC entry first; reference, local curriculum, portfolio and reports
// stay available in collapsed "थप" sections (same controls and ids, only the arrangement changes).
(function arrangeSimpleLayout(){
 const work=$('teacherWorksheet');if(!work||$('paMore'))return;
 const main=work.parentElement,status=$('status');
 if(status&&status.parentElement===main)status.after(work);else main.prepend(work);
 const more=document.createElement('section');more.id='paMore';
 const title=document.createElement('h2');title.textContent='थप: सन्दर्भ, स्थानीय पाठ्यक्रम र प्रतिवेदन';more.append(title);
 const labels={portfolioArea:'विद्यार्थी अभिलेख, वार्षिक प्रगति र प्रतिवेदन',referenceArea:'विषयक्षेत्र, सिकाइ उपलब्धि र पूर्णाङ्क (CDC सन्दर्भ)',localSourceArea:'स्थानीय पाठ्यक्रम (२०८३)'};
 for(const id of ['portfolioArea','referenceArea','localSourceArea']){
  const section=$(id);if(!section)continue;
  const box=document.createElement('details');box.className='pa-more';box.dataset.for=id;
  const summary=document.createElement('summary');summary.textContent=labels[id];
  box.append(summary);section.before(box);box.append(section);more.append(box);
  const sync=()=>{box.hidden=section.hidden};sync();new MutationObserver(sync).observe(section,{attributes:true,attributeFilter:['hidden']});
 }
 work.after(more);
 // Word / Excel variants of the same records: one small "अन्य Export" box (Print / PDF stays visible).
 const extra=['teacherDraftWord','teacherDraftExcel','teacherClassWord','teacherClassExcel'].map(id=>$(id)).filter(Boolean);
 if(extra.length){const box=document.createElement('details');box.className='pa-export';const sum=document.createElement('summary');sum.textContent='Word / Excel';box.append(sum);extra[0].before(box);box.append(...extra);}
 // Class entry: the Default Date fills empty dates, so per-student date boxes stay hidden unless asked for.
 const matrix=$('teacherMatrixArea');
 if(matrix){
  const toggleLabel=document.createElement('label');toggleLabel.className='pa-date-toggle';
  const toggle=document.createElement('input');toggle.type='checkbox';toggle.id='paShowRowDates';
  toggleLabel.append(toggle,document.createTextNode(' प्रत्येक विद्यार्थीको छुट्टै मिति राख्ने'));
  const apply=()=>{
   const def=$('teacherMatrixDefaultDate'),anchor=def?.closest('label')||def;if(anchor&&!matrix.closest('[hidden]')&&!matrix.hidden&&anchor.nextSibling!==toggleLabel)anchor.after(toggleLabel);
   const show=toggle.checked;
   for(const table of matrix.querySelectorAll('table')){
    const rows=table.tHead?.rows;if(!rows||rows.length<2)continue;
    const dateHeads=[...rows[1].cells].filter(th=>/^Date/.test(th.textContent.trim()));if(!dateHeads.length)continue;
    for(const th of dateHeads)if(th.hidden!==!show)th.hidden=!show;
    for(const th of [...rows[0].cells].slice(1))if(th.colSpan!==(show?2:1))th.colSpan=show?2:1;
    // Short headings so the whole row fits on a phone.
    const setText=(el,v)=>{if(el.textContent!==v)el.textContent=v};
    for(const th of [...rows[0].cells].slice(1)){if(/Regular/i.test(th.textContent))setText(th,'Regular');else if(/Remedial|support/i.test(th.textContent))setText(th,'After support')}
    for(const th of rows[1].cells)if(/^Rating/.test(th.textContent.trim()))setText(th,'Rating');
    for(const input of table.querySelectorAll('[data-matrix-date]')){const td=input.closest('td');if(td&&td.hidden!==!show)td.hidden=!show}
   }
  };
  // Individual form (CDC record layout): the same date toggle keeps one row on a phone screen.
  const single=$('teacherDraftHead')?.closest('table');
  const applySingle=()=>{
   if(!single)return;const sd=$('teacherDate'),sa=sd?.closest('label')||sd;if(sa&&!single.closest('[hidden]')&&sa.nextSibling!==toggleLabel)sa.after(toggleLabel);
   const head=single.tHead?.rows;if(!head||head.length!==3||!/^S\.?N/.test(head[1].cells[0]?.textContent.trim()))return;
   const show=toggle.checked,setText=(el,v)=>{if(el.textContent!==v)el.textContent=v},setHidden=(el,v)=>{if(el&&el.hidden!==v)el.hidden=v},setSpan=(el,v)=>{if(el&&el.colSpan!==v)el.colSpan=v};
   const dateCols=[];[...head[2].cells].forEach((th,i)=>{if(/^Date/.test(th.textContent.trim())){dateCols.push(3+i);setHidden(th,!show)}else if(/^Rating/.test(th.textContent.trim()))setText(th,'Rating')});
   for(const th of [...head[1].cells].filter(th=>th.colSpan>1||/Assessment|Remedial|support/i.test(th.textContent))){if(/Regular/i.test(th.textContent))setText(th,'Regular');else if(/Remedial|support/i.test(th.textContent))setText(th,'After support');setSpan(th,show?2:1)}
   setSpan(head[0].cells[0],4+head[2].cells.length-(show?0:dateCols.length));
   for(const tr of single.tBodies[0]?.rows??[])if(tr.cells.length===head[2].cells.length+4)for(const c of dateCols)setHidden(tr.cells[c],!show);
  };
  const both=()=>{apply();applySingle()};
  toggle.onchange=both;new MutationObserver(apply).observe(matrix,{childList:true,subtree:true});
  if(single)new MutationObserver(applySingle).observe(single,{childList:true,subtree:true});
 }
 // V46 layout: Nepali field names, one toolbar (Class Entry · Individual CDC Form · Subject Summary), long note folded.
 const relabel=(id,text)=>{const el=$(id),label=el?.closest('label');const node=label&&[...label.childNodes].find(n=>n.nodeType===3&&n.textContent.trim());if(node)node.textContent=text+' '};
 relabel('teacherGrade','कक्षा');relabel('teacherSubject','विषय');relabel('teacherStudent','विद्यार्थी');relabel('teacherTheme','विषयक्षेत्र / Theme');relabel('teacherStage','मूल्याङ्कन चरण');relabel('teacherDate','मिति (BS)');
 const note=work.querySelector(':scope>.note');
 if(note){const box=document.createElement('details');box.className='pa-note';const sum=document.createElement('summary');sum.textContent='निर्देशन';note.before(box);box.append(sum,note)}
 const mode=$('teacherEntryMode'),modeLabel=mode?.closest('label');
 if(mode&&modeLabel){
  modeLabel.hidden=true;
  const bar=document.createElement('div');bar.className='pa-toolbar';bar.setAttribute('role','toolbar');
  const mk=(text,key)=>{const b=document.createElement('button');b.type='button';b.textContent=text;b.dataset.paMode=key;bar.append(b);return b};
  const classBtn=mk('Class Entry','class'),singleBtn=mk('Individual CDC Form','single'),sumBtn=mk('Subject Summary','summary');
  const mark=key=>{for(const b of bar.children)b.classList.toggle('pa-on',b.dataset.paMode===key)};
  const go=(value,after)=>{if(mode.value!==value){mode.value=value;mode.dispatchEvent(new Event('change'))}
   const open=$('teacherOpenWorksheet');if(after)setTimeout(after,0);else if(open&&!open.disabled&&!$('teacherTheme').options.length)open.click()};
  classBtn.onclick=()=>{mark('class');go('class')};
  singleBtn.onclick=()=>{mark('single');go('single')};
  sumBtn.onclick=()=>{mark('summary');go('single',()=>{const b=$('teacherSubjectSummary');if(b&&!b.disabled){b.click();setTimeout(()=>$('teacherSubjectSummaryArea')?.scrollIntoView({block:'start',behavior:'smooth'}),400)}})};
  mark(mode.value);mode.addEventListener('change',()=>{if(!bar.querySelector('.pa-on[data-pa-mode=summary]'))mark(mode.value)});
  ($('teacherStudentWrap')||modeLabel).before(bar);
 }
 const style=document.createElement('style');
 style.textContent='#paMore>h2{font-size:1rem;margin:18px 0 6px}.pa-more{border:1px solid #d6e2ee;border-radius:8px;margin:8px 0;padding:4px 10px;background:#fff}.pa-more>summary{cursor:pointer;font-weight:600;padding:8px 0}.pa-more>section{border:0;margin:0;padding:0}.pa-more>section>h2{display:none}.pa-more[hidden]{display:none}#teacherLoadSubjects,#teacherOpenWorksheet{display:none!important}#teacherSingleForm>.wrap{overflow-x:auto;-webkit-overflow-scrolling:touch;overscroll-behavior-x:contain}table:has(>#teacherDraftRows){font-size:.9em;width:max-content;min-width:100%!important;border-collapse:collapse}table:has(>#teacherDraftRows) th,table:has(>#teacherDraftRows) td{padding:6px;vertical-align:middle;max-width:12em;line-height:1.45;word-break:normal!important;overflow-wrap:normal!important;hyphens:none}table:has(>#teacherDraftRows) td:first-child:not(:has(select,input)){max-width:3em}#teacherDraftRows>tr>td:nth-child(2):not(:has(select,input)){min-width:6.5em}#teacherDraftRows>tr>td:nth-child(3):not(:has(select,input)){min-width:11em}#teacherDraftHead th{max-width:12em}#teacherDraftRows select{width:3.8em!important;min-width:0!important;padding:4px 2px!important}#teacherDraftRows input{width:7.4em!important;min-width:0!important;font-size:.95em}#teacherDraftRows .assessment-remark{width:8em!important}#teacherTheme{max-width:100%;width:100%}@media (max-width:520px){.pa-summary{font-size:.78em}.pa-summary th,.pa-summary td{padding:4px 3px}.pa-summary td:nth-child(2){min-width:7.5em}.pa-summary th{font-size:.92em}}#teacherMatrixArea div:has(>table){overflow-x:auto;-webkit-overflow-scrolling:touch}#teacherMatrixArea table{width:100%;table-layout:auto;border-collapse:collapse}#teacherMatrixArea th,#teacherMatrixArea td{padding:6px 4px;vertical-align:middle}#teacherMatrixArea tbody td:first-child{max-width:42vw;white-space:normal;word-break:normal}#teacherMatrixArea select{width:3.8em!important;min-width:0!important;padding:4px 2px!important}#teacherMatrixArea thead th{white-space:nowrap;font-size:.9em}.pa-summary-scroll{overflow-x:auto}.pa-summary{border-collapse:collapse;width:100%;font-size:.9em}.pa-summary th,.pa-summary td{border:1px solid #9fb3c8;padding:5px 6px;text-align:center}.pa-summary td:nth-child(2){text-align:left}.pa-summary-total td{font-weight:700;background:#f2f6fb}.pa-summary-note{font-size:.85em;color:#465e78}.pa-toolbar{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}.pa-toolbar button{flex:1 1 auto;min-height:44px;border:1px solid #17466e;border-radius:8px;background:#fff;color:#17466e;font-weight:600;padding:8px 10px}.pa-toolbar button.pa-on{background:#17466e;color:#fff}.pa-note{border:1px solid #f0d9a8;border-radius:8px;background:#fff8e8;padding:6px 10px;margin:8px 0}.pa-note>summary{cursor:pointer;font-weight:600}.pa-note .note{margin:6px 0 0;border:0;padding:0}.pa-date-toggle{display:flex!important;flex-direction:row!important;justify-content:flex-start!important;align-items:center;gap:8px;margin:6px 0;font-weight:400}.pa-date-toggle input{width:auto!important;margin:0}.pa-export{display:inline-block;margin:4px 0}.pa-export>summary{cursor:pointer;padding:6px 0}';
 main.append(style);
})();
// One explicit source selector, for both standalone and native workspaces.
const annualSourceLabel=document.createElement('label'),annualSource=document.createElement('select');
annualSourceLabel.textContent='Draft Source';annualSource.id='annualDraftSource';
// Admin entry saves to the main CDC record, so the annual report reads one source only.
annualSourceLabel.hidden=true;
for(const [value,label] of [['teacher','Teacher Draft']]){const option=document.createElement('option');option.value=value;option.textContent=label;annualSource.append(option)}
annualSourceLabel.append(annualSource);$('annualReviewRead').before(annualSourceLabel);
let actor=null,catalogue=null,auth,authSdk,db,api,epoch=0,portfolioEpoch=0;
let referenceSubjects=[];
const cell=(row,value)=>{const td=document.createElement('td');td.textContent=value??'—';row.append(td);return td};
function clear(){referenceSubjects=[];$('subject').replaceChildren();$('localSourceArea').hidden=true;resetLocalSource();resetTeacherWorksheet();$('teacherWorksheet').hidden=true;resetPortfolio();$('portfolioArea').hidden=true;epoch++;actor=null;catalogue=null;$('referenceArea').hidden=true;$('rows').replaceChildren();$('totals').replaceChildren();$('identity').textContent='Academic Year 2083 · V47'}
async function verify(){
 const selected=actor,request=epoch;
 if(!active()||!selected||!await enforceSchoolIdle(auth,authSdk))throw Error('Login required');
 const session=await verifySchoolSession({schoolId:selected.schoolId,uid:selected.uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null}});
 if(!active()||request!==epoch||actor!==selected||auth.currentUser?.uid!==selected.uid||session.role!==selected.role)throw Error('School session changed');
}
async function render(){
 const request=++epoch,selected=actor;
 $('rows').replaceChildren();$('totals').replaceChildren();$('summary').textContent='स्रोत जाँच हुँदैछ…';
 try{
  await verify();if(request!==epoch||actor!==selected)return;
  const grade=$('grade').value,selectedSubject=referenceSubjects.find(s=>s.id===$('subject').value);
  const key=selectedSubject&&primarySubjectKey(selectedSubject.name);
  if(!key||!subjectsForGrade(grade).some(([k])=>k===key)){
   $('guideLink').removeAttribute('href');$('officialLink').removeAttribute('href');$('alternateGuideArea').hidden=true;$('alternateGuideLink').removeAttribute('href');
   $('summary').textContent=selectedSubject?selectedSubject.name+' — यस कक्षाको प्रमाणित CDC स्रोत उपलब्ध छैन। उपलब्धि वा पूर्णाङ्क अनुमान गरिँदैन।':'यस कक्षामा सक्रिय विषय दर्ता छैन। Subject Settings जाँच्नुहोस्।';
   return;
  }
  const ref=assessmentThemeReference({catalogue,grade,subject:key});
  $('guideLink').href=ref.guide.url;$('officialLink').href=ref.guide.officialPage;
  const alt=ref.guide.alternatePdf;$('alternateGuideArea').hidden=!alt;if(alt)$('alternateGuideLink').href=alt;else $('alternateGuideLink').removeAttribute('href');
  $('summary').textContent=ref.themeCount?(ref.rows.some(r=>r.status==='v46WorkingReference')?'V46 मा '+ref.themeCount+' थिमका कार्यगत स्रोत उपलब्ध छन्। शब्दशः प्रमाणीकरण बाँकी छ।':'स्रोतमा '+ref.themeCount+' थिमको गणना उपलब्ध छ। शब्दशः फाराम र आधिकारिक मूल्याङ्कन प्रमाणीकरण बाँकी छ।'):'यस विषयको थिमगत गणना अझै सुरक्षित रूपमा सारिएको छैन। मूल मार्गदर्शन हेर्नुहोस्।';
  for(const item of ref.rows){
   const tr=document.createElement('tr');cell(tr,[item.theme,item.en&&item.en!==item.theme?item.en:''].filter(Boolean).join(' / '));cell(tr,item.count);cell(tr,item.indicators);cell(tr,item.scoreBlocks);cell(tr,item.fullMarks);
   const td=cell(tr,''),a=document.createElement('a');a.href=item.sourceUrl;a.target='_blank';a.rel='noopener noreferrer';a.textContent=item.page===null?'Guide':(item.printedPage?'Printed p. ':'')+String(item.page);td.append(a);
   if(item.alternateSourceUrl){td.append(document.createTextNode(' · '));const alt=document.createElement('a');alt.href=item.alternateSourceUrl;alt.target='_blank';alt.rel='noopener noreferrer';alt.textContent='CEHRD PDF p. '+item.alternateSourcePage+(item.alternateSourceEndPage>item.alternateSourcePage?'–'+item.alternateSourceEndPage:'');td.append(alt);if(item.sourceCountNote){const note=document.createElement('div');note.textContent=item.sourceCountNote;td.append(note);}}
   cell(tr,item.sourceOrigin==='cehrd2076Supplement'?'CDC स्रोतबाट थपिएको कार्यगत पाठ — प्रमाणीकरण बाँकी':item.status==='v46WorkingReference'?(item.sourceRows?'V46 कार्यगत पाठ — शब्दशः प्रमाणीकरण बाँकी':'V46 गणना मात्र — पाठ मिलान बाँकी'):item.status==='guideMatched'?'स्रोत गणना मिलेको':'स्रोत सूचक गणना');$('rows').append(tr);
  }
  if(ref.themeCount){const tr=document.createElement('tr');for(const x of ['Total',ref.learningAchievements,ref.indicators,ref.scoreBlocks,ref.rawFullMarks,'—','सन्दर्भ मात्र'])cell(tr,x);$('totals').append(tr)}
 }catch(e){if(request===epoch){clear();$('status').textContent='स्रोत खोल्न सकिएन: '+neError(e)}}
}
async function fill(){
 const request=++epoch,member=actor,grade=$('grade').value,previous=$('subject').value;
 referenceSubjects=[];$('subject').replaceChildren();$('subject').disabled=true;$('rows').replaceChildren();$('totals').replaceChildren();
 $('guideLink').removeAttribute('href');$('officialLink').removeAttribute('href');$('alternateGuideArea').hidden=true;$('alternateGuideLink').removeAttribute('href');
 $('summary').textContent='Subject Settings बाट विषय पढिँदैछन्…';
 const check=()=>{if(!active()||!member||request!==epoch||actor!==member||auth.currentUser?.uid!==member.uid||$('grade').value!==grade)throw Error('Reference subject scope changed')};
 try{
  await verify();check();
  const list=await readSchoolSubjectCatalog({db,api,actor:member,schoolId:member.schoolId,schoolClass:grade,assertCurrent:check});check();
  referenceSubjects=list.filter(s=>s.active===true);
  $('subject').replaceChildren(...referenceSubjects.map(s=>new Option(s.name,s.id)));
  if(referenceSubjects.some(s=>s.id===previous))$('subject').value=previous;
  $('subject').disabled=!referenceSubjects.length;
  await render();
 }catch(e){if(request===epoch&&actor===member)$('summary').textContent='विषय सूची उपलब्ध भएन: '+neError(e)}
}
$('grade').onchange=()=>void fill();$('subject').onchange=()=>void render();
let teacherEpoch=0,worksheet=null,worksheetRequest=0,worksheetRevision=null,worksheetCanonicalSaved=null;
const usesLanguageStages=hasAssessmentStages;
function setDraftExportEnabled(enabled){for(const id of ['teacherDraftPrint','teacherDraftWord','teacherDraftExcel'])$(id).disabled=!enabled}
function setTeacherClassExportEnabled(enabled){for(const id of ['teacherClassPrint','teacherClassWord','teacherClassExcel'])$(id).disabled=!enabled}
function clearDraft(){
 classEntry.reset();
 setTeacherClassExportEnabled(false);setDraftExportEnabled(false);worksheetRequest++;worksheetRevision=null;worksheetCanonicalSaved=null;setRevisionAction($('teacherSaveDraft'),0,'Save');$('teacherSaveDraft').disabled=true;$('teacherDraftSaveStatus').textContent='';
 $('teacherDraftRows').replaceChildren();$('teacherDraftHead').replaceChildren();$('teacherDate').value='';$('teacherDraftTotal').textContent='';for(const id of ['teacherThemeSource','teacherAlternateSource']){$(id).hidden=true;$(id).removeAttribute('href')} $('teacherSourceNote').textContent='';$('teacherSourceNote').hidden=true;
}
function resetTeacherWorksheet(){
 teacherEpoch++;worksheet=null;clearDraft();$('teacherStageWrap').hidden=true;$('teacherStage').value='regular';
 for(const id of ['teacherSubject','teacherStudent','teacherTheme']){$(id).replaceChildren();$(id).disabled=true}
 $('teacherOpenWorksheet').disabled=true;$('teacherDate').disabled=true;$('teacherWorksheetStatus').textContent='';
}
function clearTeacherModel(){
 teacherEpoch++;worksheet=null;clearDraft();$('teacherStageWrap').hidden=true;$('teacherStage').value='regular';
 for(const id of ['teacherStudent','teacherTheme']){$(id).replaceChildren();$(id).disabled=true}
 $('teacherDate').disabled=true;
}
// V46-style: choosing a class loads its subjects; choosing a ready subject opens its form.
let autoLoadTimer=0,autoOpenTimer=0;
const autoLoad=()=>{clearTimeout(autoLoadTimer);autoLoadTimer=setTimeout(()=>{if(active()&&actor)$('teacherLoadSubjects').click()},60)};
const autoOpen=()=>{clearTimeout(autoOpenTimer);autoOpenTimer=setTimeout(()=>{if(active()&&actor&&!$('teacherOpenWorksheet').disabled)$('teacherOpenWorksheet').click()},60)};
$('teacherGrade').onchange=()=>{if(allowClassEntryChange()){resetTeacherWorksheet();autoLoad()}};
function updateTeacherSubjectAvailability(){
 const selected=$('teacherSubject').selectedOptions[0],ready=selected?.dataset.sourceReady==='true';
 $('teacherOpenWorksheet').disabled=!ready;
 $('teacherWorksheetStatus').textContent=selected&&!ready?'यस विषयको प्रमाणित मूल्याङ्कन स्रोत उपलब्ध छैन। Subject Settings मा विषय सुरक्षित छ।':selected?'विषय छानेर Open Worksheet थिच्नुहोस्।':'यस कक्षामा तोकिएका सक्रिय विषय छैनन्।';
}
$('teacherSubject').onchange=()=>{if(!allowClassEntryChange())return;clearTeacherModel();updateTeacherSubjectAvailability();autoOpen()};
$('teacherLoadSubjects').onclick=async()=>{
 clearTimeout(autoLoadTimer);
 if(!allowClassEntryChange())return;
 resetTeacherWorksheet();const request=teacherEpoch,member=actor,grade=$('teacherGrade').value;
 const check=()=>{if(request!==teacherEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('teacherGrade').value!==grade)throw Error('Worksheet selection changed')};
 try{await verify();check();
 const list=await loadPrimaryEntrySubjects({db,api,actor:member,schoolId:member.schoolId,grade,catalogue,assertCurrent:check,includeUnavailable:true});
 check();$('teacherSubject').replaceChildren(...list.map(s=>{const o=new Option(s.name+(s.sourceReady?'':' — स्रोत बाँकी'),s.id);o.dataset.sourceReady=String(s.sourceReady);return o}));
 $('teacherSubject').disabled=!list.length;
 const firstReady=list.find(s=>s.sourceReady);if(firstReady)$('teacherSubject').value=firstReady.id;
 updateTeacherSubjectAvailability();
 if(firstReady)autoOpen();
 }catch(e){if(request===teacherEpoch)$('teacherWorksheetStatus').textContent='विषय खोल्न सकिएन: '+neError(e)}
};
async function renderTeacherDraft(){
 clearDraft();const classMode=$('teacherEntryMode').value==='class';$('teacherSingleForm').hidden=classMode;$('teacherSingleDate').hidden=classMode;$('teacherStudentWrap').hidden=classMode;if(!worksheet||!$('teacherStudent').value||$('teacherTheme').value==='')return;
 const slots=draftThemeSlots(worksheet,Number($('teacherTheme').value));
 const theme=worksheet.themes[Number($('teacherTheme').value)];
 $('teacherStageWrap').hidden=classMode||!usesLanguageStages(worksheet);
 $('teacherDate').value=todayAssessmentDate2083();
 if(theme.sourceUrl){$('teacherThemeSource').href=theme.sourceUrl;$('teacherThemeSource').hidden=false}else{$('teacherThemeSource').removeAttribute('href');$('teacherThemeSource').hidden=true;}
 const alt=$('teacherAlternateSource');if(theme.alternateSourceUrl){alt.href=theme.alternateSourceUrl;alt.textContent='CEHRD PDF p. '+theme.alternateSourcePage+(theme.alternateSourceEndPage>theme.alternateSourcePage?'–'+theme.alternateSourceEndPage:'');alt.hidden=theme.alternateSourceUrl===theme.sourceUrl;}
 const sourceNote=$('teacherSourceNote');sourceNote.textContent=theme.sourceCountNote??'';sourceNote.hidden=!sourceNote.textContent;
 const binary=worksheet.key==='serophero';
 const key=worksheet.key,lower=['1','2','3'].includes(worksheet.grade),nepaliOnly=['nepali','socialstudies','serophero','hamrodhunibeshi'].includes(key),ne=nepaliOnly;
 const digits=n=>ne?String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[Number(d)]):String(n);
 const nepaliForm=lower&&key==='nepali',englishForm=lower&&key==='english',mathForm=lower&&key==='mathematics',upperMath=!lower&&key==='mathematics',methodMode=mathForm&&['2','3'].includes(worksheet.grade);
 const sourceReady=slots.every(s=>s.sourceText),indicatorForm=binary&&sourceReady;
 // Classes 4–5 (CDC 2083 Annex 3): S.N. | skill/area | CDC learning outcome text — as in the printed form.
 const upperCdcForm=!lower&&!upperMath&&slots.length>0&&slots.every(s=>typeof s.cdcReference?.text==='string'&&s.cdcReference.text);
 const unitTitle=upperCdcForm&&slots[0].cdcReference.unit?slots[0].cdcReference.unit:[theme.theme,theme.en&&theme.en!==theme.theme?theme.en:''].filter(Boolean).join(' / ');
 const staged=usesLanguageStages(worksheet)&&sourceReady,activeStage=$('teacherStage').value,peerStage=activeStage==='regular'?'support':'regular';
 const showPercentage=!lower&&staged&&!binary;let peerSaved=null;
 const feedbackMode=mathForm&&worksheet.grade==='1',showRemarks=(staged&&!binary)||feedbackMode,remarksEditable=feedbackMode||(showRemarks&&activeStage==='regular'),remarksLabel=ne?'कैफियत':'Remarks';
 const stageLabel=usesLanguageStages(worksheet)?($('teacherStage').value==='regular'?(ne?'नियमित मूल्याङ्कन':'Regular Assessment'):(ne?'थप सहायतापछिको मूल्याङ्कन':'Assessment after Remedial Class')):(ne?'मूल्याङ्कन':'Assessment');
 const labels=upperCdcForm?(ne?['क्र.सं.','क्षेत्र / सीप','सिकाइ उपलब्धि सूचक','मिति','अङ्कन / ४']:['S.N.',key==='english'?'Language skills':'Area','Learning outcome indicators','Date (BS)','Rating / 4']):indicatorForm?['थिम','मुख्य सिकाइ उपलब्धि','उपलब्धि सूचक','सकेको / नसकेको','मिति','अङ्कन / ४','मूल्याङ्कन साधन']:nepaliForm?['सिकाइ उपलब्धि','परीक्षण गर्ने पक्ष','साधन','मिति','अङ्कन / ४']:englishForm?['SN','Areas / Skills','Learning outcomes','Date (BS)','Achievement / 4']:upperMath?['SN / क्र.सं.','Content / विषयवस्तु','Learning achievement / सिकाइ उपलब्धि','Date (BS) / मिति','Achievement / 4']:mathForm?['Learning achievement / सिकाइ उपलब्धि','Criteria / अङ्कन आधार','Date (BS) / मिति','Achievement / 4',...(methodMode?['प्रयोग गरिएका मूल्याङ्कनका साधन / Assessment tools used']:feedbackMode?['कैफियत / Remarks']:[])]:ne?['सिकाइ उपलब्धि','मिति','अङ्कन / ४']:['Learning achievement','Date (BS)','Achievement / 4'];
 const head=$('teacherDraftHead');head.replaceChildren();const top=document.createElement('tr');const th=document.createElement('th');th.colSpan=labels.length;th.textContent=stageLabel+' — '+unitTitle;top.append(th);head.append(top);const heading=document.createElement('tr');
 if(staged){
  const count=indicatorForm?3:2,lead=indicatorForm?labels.slice(0,3):labels.slice(0,-2),stageColumns=indicatorForm?['सकेको / नसकेको','मिति','अङ्कन / ४']:labels.slice(-2);
  th.colSpan=lead.length+2*count+(indicatorForm||showRemarks?1:0);
  th.textContent=unitTitle;
  const sub=document.createElement('tr');
  const headingCell=(tr,label,span=1,rows=1)=>{const el=document.createElement('th');el.textContent=label;el.colSpan=span;el.rowSpan=rows;tr.append(el);return el};
  for(const label of lead)headingCell(heading,label,1,2);
  for(const stage of ['regular','support']){
   const label=stage==='regular'?(ne?'नियमित मूल्याङ्कन':'Regular Assessment'):(ne?'थप सहायतापछिको मूल्याङ्कन':'Assessment after Remedial Class');
   const el=headingCell(heading,label,count);el.dataset.assessmentStage=stage;el.className=stage===activeStage?'assessment-active-stage':'assessment-peer-stage';
   for(const label of stageColumns)headingCell(sub,label);
  }
  if(indicatorForm)headingCell(heading,'मूल्याङ्कन साधन',1,2);
  else if(showRemarks)headingCell(heading,remarksLabel,1,2);
  head.append(heading,sub);
 }else{for(const label of labels){const el=document.createElement('th');el.scope='col';el.textContent=label;heading.append(el)}head.append(heading)}
 const makeDate=(tr,span=1)=>{const td=cell(tr,'');td.rowSpan=span;const field=document.createElement('input');field.className='assessment-row-date';field.setAttribute('aria-label',ne?'मूल्याङ्कन मिति (वि.सं.)':'Assessment date (BS)');field.placeholder='2083-MM-DD';field.maxLength=10;td.append(field);return field};
 const scoreCells=[],peerRatings=[],peerDates=[],peerScores=[],remarkCells=[],methodFields=[];
 const peerCell=(tr,list,span=1)=>{const td=cell(tr,'—');td.rowSpan=span;td.className='assessment-peer-value';list.push(td);return td};
 const showPeer=saved=>{peerSaved=saved;const values=saved?.ratings??'';peerRatings.forEach((td,i)=>{const v=values[i];td.textContent=!v||v==='_'?'—':indicatorForm?(v==='1'?'सकेको':'नसकेको'):digits(v)});peerDates.forEach((td,i)=>{const used=indicatorForm?/[01]/.test(values.slice(i*4,i*4+4)):/[1-4]/.test(values[i]??'');td.textContent=saved&&used?(saved.rowDates?.slice(i*10,i*10+10)||saved.date):'—'});if(indicatorForm&&saved){const result=scoreSeroferoDraft(values);peerScores.forEach((td,i)=>td.textContent=result.blocks[i]===null?'—':digits(result.blocks[i])+' / ४')}};
 const update=()=>{const fields=[...$('teacherDraftRows').querySelectorAll('select')];if(indicatorForm&&fields.length&&fields.length%4===0){const score=scoreSeroferoDraft(fields.map(el=>el.value||'_').join(''));scoreCells.forEach((el,i)=>el.textContent=score.blocks[i]===null?'—':digits(score.blocks[i])+' / ४');$('teacherDraftTotal').textContent='पूरा सूचक समूह: '+digits(score.completed)+'/'+digits(score.blocks.length)+' · '+digits(score.total)+' / '+digits(theme.fullMarks);return;}if(showPercentage){const current=assessmentStagePercentage(fields.map(el=>el.value||'_').join('')),other=assessmentStagePercentage(peerSaved?.ratings??'_'.repeat(fields.length));const labels=ne?['नियमित','थप सहायतापछि']:['Regular','Remedial'];const summaries=activeStage==='regular'?[current,other]:[other,current],values=fields.map(el=>el.value||'_').join(''),peer=peerSaved?.ratings??'_'.repeat(fields.length),combined=activeStage==='regular'?reviewCombinedAchievement(values,peer):reviewCombinedAchievement(peer,values);// CDC 2083 form footer: rating after additional support if given, otherwise the regular rating.
if(upperCdcForm){const n=combined.expected,d=v=>digits(v);$('teacherDraftTotal').textContent=combined.count===0?(ne?'जम्मा प्राप्ताङ्क: — (अङ्कन बाँकी)':'Total obtained marks: — (not yet rated)'):(ne?'जम्मा प्राप्ताङ्क: '+d(combined.sum)+' · उपलब्धि प्रतिशत = ('+d(combined.sum)+' / (४ × '+d(n)+')) × १०० = ':'Total obtained marks: '+combined.sum+' · Achieved percentage = ('+combined.sum+' / (4 × '+n+')) × 100 = ')+(combined.complete?d((combined.sum/(4*n)*100).toFixed(2))+'% ('+combined.grade.letter+(ne?' ग्रेड)':' Grade)'):(ne?'— ('+d(combined.count)+' / '+d(n)+' उपलब्धि मात्र अङ्कित; सबै भरेपछि ग्रेड)':'— ('+combined.count+' / '+n+' rated; grade after all outcomes)'));}
else $('teacherDraftTotal').textContent=labels.map((label,i)=>label+': '+formatAssessmentStagePercentage(summaries[i],ne)).join(' | ')+' | '+formatCombinedAchievement(combined,ne)+(ne?' — समीक्षा मात्र, आधिकारिक ग्रेड होइन।':' — review only, not official grade.');return}const used=fields.filter(el=>el.value!=='');$('teacherDraftTotal').textContent='Draft: '+used.length+'/'+fields.length+' · '+used.reduce((n,el)=>n+Number(el.value),0)+' / '+theme.fullMarks};
 const rating=(tr,slot)=>{const td=cell(tr,'');const input=document.createElement('select');input.setAttribute('aria-label','Draft rating '+slot.number);input.append(new Option('—',''));for(let n=slot.min;n<=slot.max;n++)input.append(new Option(digits(n),String(n)));input.onchange=update;td.append(input);return input};
 const addText=(td,values)=>{for(const value of values.filter(Boolean)){const el=document.createElement('div');el.textContent=value;td.append(el)}};
 for(const [index,slot] of slots.entries()){
  const row=slot.sourceText;
  if(indicatorForm){
   for(let i=0;i<4;i++){
    const tr=document.createElement('tr');
    if(index===0&&i===0){const td=cell(tr,theme.theme);td.rowSpan=slots.length*4;td.className='assessment-group'}
    if(i===0&&(index===0||slots[index-1].sourceText.outcome!==row.outcome)){let span=1;while(index+span<slots.length&&slots[index+span].sourceText.outcome===row.outcome)span++;const td=cell(tr,digits(v46SeroferoPrintedNumber(worksheet.grade,theme.theme,row.outcome))+'. '+row.title);td.rowSpan=span*4;td.className='assessment-group'}
    cell(tr,digits((row.block-1)*4+i+1)+'. '+row.indicators[i]);
    const active=()=>{const td=cell(tr,''),input=document.createElement('select');input.setAttribute('aria-label','सूचक '+slot.number+'.'+(i+1));input.append(new Option('—',''),new Option('सकेको','1'),new Option('नसकेको','0'));input.onchange=update;td.append(input);
    if(i===0){makeDate(tr,4);const score=cell(tr,'—');score.rowSpan=4;score.className='assessment-block-score';scoreCells.push(score)}};
    const peer=()=>{peerCell(tr,peerRatings);if(i===0){peerCell(tr,peerDates,4);peerCell(tr,peerScores,4)}};
    if(staged&&activeStage==='support')peer();active();if(staged&&activeStage==='regular')peer();
    const tool=row.tools[i],suggested=tool==='मूल फाराममा खाली'?'':String(tool??''),toolCell=cell(tr,suggested);
    const toolInput=document.createElement('input');toolInput.type='text';toolInput.className='assessment-tool-input';toolInput.maxLength=200;toolInput.placeholder='प्रयोग गरेको साधन';toolInput.value='';toolInput.setAttribute('aria-label','प्रयोग गरेको साधन '+(i+1));
    toolCell.append(toolInput);
    if(suggested){const use=document.createElement('button');use.type='button';use.className='btn alt';use.textContent='सुझाइएको साधन प्रयोग';use.onclick=()=>{if(use.isConnected&&!toolInput.disabled)toolInput.value=suggested};toolCell.append(use);}
    $('teacherDraftRows').append(tr);
   }
   continue;
  }
  const tr=document.createElement('tr');
  if(upperMath){cell(tr,String(slot.number));addText(cell(tr,''),[row?.title,row?.titleEn]);const achievementCell=cell(tr,slot.cdcReference?.text||row?.achievement||'Source text unavailable');if(slot.cdcReference){achievementCell.title='CDC २०८३ मूल पाठ, PDF पृष्ठ '+slot.cdcReference.page}}
  else if(englishForm){cell(tr,String(slot.number));cell(tr,row?.aspect??'—');cell(tr,row?.title??'Source text unavailable')}
  else if(upperCdcForm){cell(tr,digits(slot.number));cell(tr,slot.cdcReference.skill??row?.aspect??'—');const t=cell(tr,slot.cdcReference.text);if(slot.cdcReference.reviewRequired)addText(t,[ne?'पहिलेको अङ्क अर्कै अर्थको उपलब्धिमा दिइएको हुन सक्छ; फेरि जाँच्नुहोस्।':'An earlier rating may refer to a different outcome; please re-check.'])}
  else{
   const label=cell(tr,digits(slot.number)+'.');addText(label,row?[row.title,row.titleEn,row.achievement]:[ne?'स्रोत पाठ उपलब्ध छैन':'Source text unavailable']);
   if(nepaliForm){cell(tr,row?.aspect??'—');cell(tr,row?.tool??'—')}
   else if(mathForm){const td=cell(tr,'');if(row?.criteria)addText(td,row.criteria.map((c,i)=>(4-i)+' — '+c.join(' / ')));if(slot.cdcReference?.criteria)addText(td,['CDC २०७६ मूल सूचक (PDF पृष्ठ '+digits(slot.cdcReference.page)+')',...slot.cdcReference.criteria.map((c,i)=>digits(4-i)+' — '+c)])}
   else if(row)addText(label,[row.aspect,row.tool]);
   if(slot.cdcReference)addText(label,mathForm?['CDC २०७६ मूल पाठ (PDF पृष्ठ '+digits(slot.cdcReference.page)+') — '+slot.cdcReference.text,'पहिलेको Draft अङ्क माथिको कार्यगत उपलब्धिसँग सम्बन्धित छ।']:['nepali','socialstudies','science','healthphysicalcreativeart'].includes(key)?['CDC २०८३ मूल पाठ (PDF पृष्ठ '+digits(slot.cdcReference.page)+') — '+slot.cdcReference.skill+': '+slot.cdcReference.text,'पहिलेको Draft अङ्क माथिको कार्यगत उपलब्धिसँग सम्बन्धित छ।']:['CDC 2083 reference (PDF p. '+slot.cdcReference.page+') — '+slot.cdcReference.skill+': '+slot.cdcReference.text,'Existing draft rating refers to the working outcome above.']);
   if(slot.cdcReference?.reviewRequired)addText(label,['स्रोतको अर्थ फरक छ; पुरानो Draft अङ्कलाई नयाँ उपलब्धिको प्रमाण मान्न मिल्दैन।']);
  }
  const active=()=>{makeDate(tr);rating(tr,slot)},peer=()=>{peerCell(tr,peerDates);peerCell(tr,peerRatings)};
  if(staged&&activeStage==='support')peer();active();if(staged&&activeStage==='regular')peer();
  if(methodMode){const td=cell(tr,'');const input=document.createElement('textarea');input.className='assessment-method';input.maxLength=180;input.rows=2;input.placeholder='प्रयोग गरिएको साधन';input.setAttribute('aria-label','प्रयोग गरिएका मूल्याङ्कनका साधन '+slot.number);input.disabled=true;td.append(input);methodFields.push(input)}
  if(showRemarks){const td=cell(tr,'');if(remarksEditable){const input=document.createElement('input');input.className='assessment-remark';input.maxLength=200;input.setAttribute('aria-label',remarksLabel+' '+slot.number);input.disabled=true;td.append(input);remarkCells.push(input)}else{td.className='assessment-remark-readonly';remarkCells.push(td)}}$('teacherDraftRows').append(tr);
 }
 update();
 if(!['mathematics','science','socialstudies','nepali','english','healthphysicalcreativeart','serophero','hamrodhunibeshi'].includes(worksheet.key)||(Number(worksheet.grade)<=3&&!['mathematics','hamrodhunibeshi'].includes(worksheet.key)&&!usesLanguageStages(worksheet))||!slots.every(s=>s.sourceText))return;
 const args=worksheetSelection(),request=worksheetRequest;
 const fields=[...$('teacherDraftRows').querySelectorAll('select')],toolFields=[...$('teacherDraftRows').querySelectorAll('.assessment-tool-input')],methodInputs=[...$('teacherDraftRows').querySelectorAll('.assessment-method')],dates=[...$('teacherDraftRows').querySelectorAll('.assessment-row-date')];
 fields.forEach(el=>el.disabled=true);toolFields.forEach(el=>el.disabled=true);methodInputs.forEach(el=>el.disabled=true);dates.forEach(el=>el.disabled=true);$('teacherDate').disabled=true;
 $('teacherDraftSaveStatus').textContent='मुख्य मूल्याङ्कन अभिलेख जाँच हुँदैछ…';
 try{
  await verify();args.assertCurrent();
  const [saved,other]=await Promise.all([readCanonicalCdcWorksheet(args),staged?readCanonicalCdcWorksheet({...args,stage:peerStage}):Promise.resolve(null)]);args.assertCurrent();worksheetCanonicalSaved=saved;
  if(staged){showPeer(other);update();}
  if(showRemarks){const notes=(remarksEditable?saved:other)?.remarks?.split('\n')??[];remarkCells.forEach((el,i)=>{if(remarksEditable)el.value=notes[i]??'';else el.textContent=notes[i]??''})}
  setDraftExportEnabled(false);setTeacherClassExportEnabled(false);
  worksheetRevision=saved?.revision??0;setRevisionAction($('teacherSaveDraft'),0,'Save');
  if(saved.hasCanonicalRecords){$('teacherDate').value=saved.date;fields.forEach((el,i)=>el.value=saved.ratings[i]==='_'?'':saved.ratings[i]);if(saved.rowDates)dates.forEach((el,i)=>el.value=saved.rowDates.slice(i*10,(i+1)*10));if(saved.usedTools)toolFields.forEach((el,i)=>el.value=saved.usedTools[i]??'');if(saved.methods)methodInputs.forEach((el,i)=>el.value=saved.methods[i]??'');if(saved.methods)methodInputs.forEach((el,i)=>el.value=saved.methods[i]??'');update()}
  $('teacherDraftSaveStatus').textContent=saved.hasCanonicalRecords?'मुख्य मूल्याङ्कन अभिलेख पुनः लोड भयो।':'नयाँ मूल्याङ्कन प्रविष्टि।';
  $('teacherSaveDraft').disabled=false;if(remarksEditable)remarkCells.forEach(el=>el.disabled=false);
 }catch(e){if(request===worksheetRequest)$('teacherDraftSaveStatus').textContent='मुख्य मूल्याङ्कन अभिलेख खोल्न सकिएन: '+neError(e)}
 finally{if(request===worksheetRequest){fields.forEach(el=>el.disabled=classMode);toolFields.forEach(el=>el.disabled=classMode);methodInputs.forEach(el=>el.disabled=classMode);dates.forEach(el=>el.disabled=classMode);$('teacherDate').disabled=classMode}}
 if(classMode&&request===worksheetRequest&&worksheetRevision!==null){$('teacherSaveDraft').disabled=true;void classEntry.open().catch(e=>{$('teacherMatrixStatus').textContent=neError(e)});}
}
function worksheetSelection(){
 const request=worksheetRequest,member=actor,model=worksheet,studentId=$('teacherStudent').value,themeIndex=Number($('teacherTheme').value),stage=usesLanguageStages(model)?$('teacherStage').value:undefined;
 const assertCurrent=()=>{if(request!==worksheetRequest||actor!==member||worksheet!==model||!member||auth.currentUser?.uid!==member.uid||$('teacherStudent').value!==studentId||Number($('teacherTheme').value)!==themeIndex||(usesLanguageStages(model)&&$('teacherStage').value!==stage))throw Error('Worksheet selection changed')};
 return {db,api,auth,actor:member,model,studentId,themeIndex,stage,assertCurrent};
}
$('teacherSaveDraft').onclick=async()=>{
 if(worksheetRevision===null||$('teacherSaveDraft').disabled)return;
 const args=worksheetSelection(),request=worksheetRequest,expectedRevision=worksheetRevision;
 const fields=[...$('teacherDraftRows').querySelectorAll('select')],ratings=fields.map(el=>el.value||'_').join(''),date=$('teacherDate').value.trim(),dates=[...$('teacherDraftRows').querySelectorAll('.assessment-row-date')],rowDates=dates.map(el=>el.value.trim()||date).join('');
 const toolFields=[...$('teacherDraftRows').querySelectorAll('.assessment-tool-input')],usedTools=toolFields.length?toolFields.map(el=>el.value.trim()):undefined;
 const methodInputs=[...$('teacherDraftRows').querySelectorAll('.assessment-method')],methods=methodInputs.length?methodInputs.map(el=>el.value.trim()):undefined;
 const remarkFields=[...$('teacherDraftRows').querySelectorAll('.assessment-remark')],remarks=remarkFields.length?remarkFields.map(el=>el.value.trim()).join('\n'):undefined;
 try{validateMathDraftValues({ratings,date,count:fields.length,binary:args.model.key==='serophero',rowDates,remarks});if(usedTools?.some(v=>v.length>200)||methods?.some(v=>v.length>180))throw Error('Invalid assessment tool length')}catch{
  $('teacherDraftSaveStatus').textContent=(args.model.key==='serophero'?'२०८३ सालको मान्य मिति र कम्तीमा एउटा सूचकको सकेको/नसकेको अवस्था राख्नुहोस्।':'२०८३ सालको मान्य मिति YYYY-MM-DD ढाँचामा र कम्तीमा एउटा १–४ प्राप्ताङ्क राख्नुहोस्।');return;
 }
 $('teacherSaveDraft').disabled=true;fields.forEach(el=>el.disabled=true);toolFields.forEach(el=>el.disabled=true);methodInputs.forEach(el=>el.disabled=true);dates.forEach(el=>el.disabled=true);remarkFields.forEach(el=>el.disabled=true);$('teacherDate').disabled=true;
 try{
  await verify();args.assertCurrent();
  const current=worksheetCanonicalSaved,remarkValues=remarkFields.length?remarks.split('\n'):undefined;
  const previousRemarks=current?.remarks===undefined?undefined:current.remarks.split('\n');
  const records=buildCanonicalCdcRecords({model:args.model,themeIndex:args.themeIndex,stage:args.stage,ratings,date,rowDates,
   remarks:remarkValues,methods,usedTools,previousRatings:current?.ratings,previousDate:current?.date,previousRowDates:current?.rowDates,previousRemarks,previousMethods:current?.methods,previousUsedTools:current?.usedTools});
  const student=args.model.students.find(v=>v.id===args.studentId);
  if(!student)throw Error('Student left the verified roster');
  await saveCanonicalCdcAssessment({...args,student:{...student,schoolId:args.model.schoolId,class:String(args.model.grade),active:true},records});
  args.assertCurrent();
  const saved=await readCanonicalCdcWorksheet(args);args.assertCurrent();worksheetCanonicalSaved=saved;
  worksheetRevision=saved.revision;setRevisionAction($('teacherSaveDraft'),0,'Save');setDraftExportEnabled(false);
  dates.forEach((el,i)=>{if(saved.rowDates)el.value=saved.rowDates.slice(i*10,(i+1)*10)});if(saved.usedTools)toolFields.forEach((el,i)=>el.value=saved.usedTools[i]??'');
  $('teacherDraftSaveStatus').textContent='मुख्य मूल्याङ्कन अभिलेखमा सुरक्षित भयो। Admin समीक्षा र प्रकाशन स्वीकृति अलग छन्।';
  $('teacherSaveDraft').disabled=false;
 }catch(e){if(request===worksheetRequest){worksheetRevision=null;$('teacherDraftSaveStatus').textContent='मुख्य अभिलेख सुरक्षित भएको पुष्टि भएन। '+neError(e)}}
 finally{if(request===worksheetRequest){fields.forEach(el=>el.disabled=false);toolFields.forEach(el=>el.disabled=false);methodInputs.forEach(el=>el.disabled=false);dates.forEach(el=>el.disabled=false);remarkFields.forEach(el=>el.disabled=worksheetRevision===null);$('teacherDate').disabled=false}}
};
const classEntry=createClassAssessmentEntry({document:root===document?document:{getElementById:$,createElement:tag=>document.createElement(tag)},verify,selection:worksheetSelection,feedback:neError,freshModel:args=>loadPrimaryEntryWorksheet({db,api,actor:args.actor,schoolId:args.model.schoolId,grade:args.model.grade,subjectId:args.model.subjectId,catalogue,assertCurrent:args.assertCurrent})});
function allowClassEntryChange(){
 if(classEntry.mayLeave(message=>window.confirm(message)))return true;
 classEntry.restoreSelection();return false;
}
function changeWorksheet(){if(allowClassEntryChange())void renderTeacherDraft()}
$('teacherEntryMode').onchange=changeWorksheet;
$('teacherMatrixClose').onclick=changeWorksheet;
$('teacherStudent').onchange=changeWorksheet;$('teacherTheme').onchange=changeWorksheet;$('teacherStage').onchange=changeWorksheet;
const beforeUnload=event=>{if(active()&&classEntry.hasUnsaved()){event.preventDefault();event.returnValue='';}};
window.addEventListener('beforeunload',beforeUnload);
$('teacherOpenWorksheet').onclick=async()=>{
 clearTimeout(autoOpenTimer);
 if(!allowClassEntryChange()||$('teacherSubject').selectedOptions[0]?.dataset.sourceReady!=='true')return;
 clearTeacherModel();const request=teacherEpoch,member=actor,grade=$('teacherGrade').value,subjectId=$('teacherSubject').value;
 const check=()=>{if(request!==teacherEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('teacherGrade').value!==grade||$('teacherSubject').value!==subjectId)throw Error('Worksheet selection changed')};
 try{await verify();check();const result=await loadPrimaryEntryWorksheet({db,api,actor:member,schoolId:member.schoolId,grade,subjectId,catalogue,assertCurrent:check});check();worksheet=result;
 $('teacherStudent').replaceChildren(...result.students.map(s=>new Option(s.name+(s.section?' / '+s.section:''),s.id)));
 $('teacherTheme').replaceChildren(...result.themes.map((t,i)=>new Option([t.theme,t.en&&t.en!==t.theme?t.en:''].filter(Boolean).join(' / '),String(i))));
 $('teacherStudent').disabled=false;$('teacherTheme').disabled=false;$('teacherDate').disabled=false;
 renderTeacherDraft();$('teacherWorksheetStatus').textContent=result.students.length+' विद्यार्थी · '+result.themes.length+' विषयक्षेत्र। विषयक्षेत्र छान्नुहोस्, मिति र अङ्कन भरेर Save गर्नुहोस्।'+(result.key!=='hamrodhunibeshi'&&!result.themes.every(t=>t.sourceRows)?' (केही विषयक्षेत्रको उपलब्धि पाठ बाँकी)':'');
 }catch(e){if(request===teacherEpoch){clearTeacherModel();$('teacherWorksheetStatus').textContent='फाराम खोल्न सकिएन: '+neError(e)}}
};
async function outputTeacherDraft(kind){
 const args=worksheetSelection(),request=worksheetRequest;
 try{await verify();args.assertCurrent();
 if(kind==='print'){
  const model=await readSavedAssessmentDraftReport(args);await verify();args.assertCurrent();
  renderSavedPrintModel(model);
  $('teacherDraftSaveStatus').textContent='सुरक्षित Draft मात्र: Print वा Save as PDF छान्नुहोस्।';
 }else{
  const file=await exportSavedAssessmentDraft(args,kind);await verify();args.assertCurrent();
  const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;
  try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  $('teacherDraftSaveStatus').textContent='सुरक्षित Draft को फाइल तयार भयो। सम्पादन गरेर Save नगरेका अङ्क समावेश छैनन्।';
 }
 }catch(e){if(request===worksheetRequest)$('teacherDraftSaveStatus').textContent='फाइल तयार भएन: '+neError(e)}
}
// CDC "Summative Learning Achievement Assessment Record": one student, one subject, all units.
const summaryButton=document.createElement('button');summaryButton.type='button';summaryButton.id='teacherSubjectSummary';summaryButton.textContent='Subject Summary — all units';
const summaryArea=document.createElement('div');summaryArea.id='teacherSubjectSummaryArea';summaryArea.hidden=true;
$('teacherDraftPrint').after(summaryButton);$('teacherDraftSaveStatus').after(summaryArea);
let lastSummary=null;
function summaryModel(summary,model,student){
 const upper=['4','5'].includes(String(model.grade)),pct=v=>v===null?'—':v.toFixed(2)+'%';
 const pctCell=r=>r.obtained===null?'':r.complete?pct(r.percentage):pct(r.percentage)+' ('+r.rated+'/'+r.nla+')';
 const rows=summary.units.map(u=>[String(u.number),u.name,String(u.nla),String(u.fullMarks),u.obtained===null?'':String(u.obtained),pctCell(u),u.grade]);
 const t=summary.total;
 rows.push(['','Total',String(t.nla),String(t.fullMarks),t.obtained===null?'':String(t.obtained),t.obtained===null?'':pctCell(t),t.grade]);
 return {title:'Grade '+model.grade+': '+model.subjectName+': Summative Learning Achievement Assessment Record',
  metadataLines:['Student: '+(student?.name||summary.studentName)+(summary.section?' · Section: '+summary.section:'')+' · Academic Year 2083',
   'Rating after additional support is used where given; otherwise the regular rating. Grade appears when every learning achievement of the unit is rated.'],
  notice:'',headers:['S.N.','Name of the Unit / Lesson','Number of Learning Achievement (NLA)','Full Marks (NLA × 4)','Obtained Marks','Percentage','Grade'],rows,
  footerLines:["Teacher's Signature: ____________   Date: ________","Parent's Signature: ____________   Date: ________"],upper};
}
summaryButton.onclick=async()=>{
 const args=worksheetSelection();if(!args.model||!args.studentId){$('teacherDraftSaveStatus').textContent='विद्यार्थी र विषय छान्नुहोस्।';return}
 summaryButton.disabled=true;summaryArea.hidden=true;summaryArea.replaceChildren();lastSummary=null;
 try{
  await verify();args.assertCurrent();
  const upper=['4','5'].includes(String(args.model.grade));
  const gradeFor=(sum,n)=>upper?upperAssessmentGrade(sum/(4*n)*100).letter:lowerAssessmentGrade(sum,n);
  const summary=await readCanonicalCdcSubjectSummary({...args,gradeFor});args.assertCurrent();
  const student=args.model.students.find(s=>s.id===args.studentId);
  const model=summaryModel(summary,args.model,student);lastSummary=model;
  const h=document.createElement('h3');h.textContent=model.title;
  const meta=document.createElement('p');meta.textContent=model.metadataLines[0];
  const wrap=document.createElement('div');wrap.className='pa-summary-scroll';
  const table=document.createElement('table');table.className='pa-summary';const head=table.createTHead().insertRow();
  const shortHeads=['S.N.','Unit / Lesson','NLA','Full Marks (NLA×4)','Obtained','%','Grade'];
  model.headers.forEach((v,i)=>{const th=document.createElement('th');th.textContent=shortHeads[i]??v;th.title=v;head.append(th)});
  const body=table.createTBody();for(const row of model.rows){const tr=body.insertRow();for(const v of row){const td=tr.insertCell();td.textContent=v}}
  body.rows[body.rows.length-1].className='pa-summary-total';wrap.append(table);
  const note=document.createElement('p');note.className='pa-summary-note';note.textContent=model.metadataLines[1];
  const print=document.createElement('button');print.type='button';print.textContent='Print / PDF';print.onclick=()=>{if(lastSummary)renderSavedPrintModel(lastSummary)};
  summaryArea.append(h,meta,wrap,note,print);summaryArea.hidden=false;
 }catch(e){$('teacherDraftSaveStatus').textContent='Subject Summary खुलेन: '+neError(e)}
 finally{summaryButton.disabled=false}
};
$('teacherDraftPrint').onclick=()=>void outputTeacherDraft('print');$('teacherDraftWord').onclick=()=>void outputTeacherDraft('word');$('teacherDraftExcel').onclick=()=>void outputTeacherDraft('excel');
async function classDraftOutput(args,kind,statusId){
 const ids=statusId==='teacherDraftSaveStatus'?['teacherClassPrint','teacherClassWord','teacherClassExcel']:['adminClassPrint','adminClassWord','adminClassExcel'];
 if(!args.model||ids.some(id=>$(id).disabled))return;
 for(const id of ids)$(id).disabled=true;
 try{await verify();args.assertCurrent();$(statusId).textContent='सबै विद्यार्थीको सुरक्षित Draft जाँच हुँदैछ…';const batch=await readClassAssessmentDraftReports(args);await verify();args.assertCurrent();
 if(kind==='print')renderSavedPrintModels(batch.reports);else{const file=exportClassAssessmentDraftReports(batch,args.model,args.themeIndex,kind);args.assertCurrent();const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}}
 $(statusId).textContent=batch.studentCount+' विद्यार्थी — '+batch.savedCount+' सुरक्षित Draft; बाँकी खाली फाराम। आधिकारिक मूल्याङ्कन होइन।';
 }catch(e){try{args.assertCurrent();$(statusId).textContent='Class Export तयार भएन: '+neError(e)}catch{}}
 finally{try{args.assertCurrent();for(const id of ids)$(id).disabled=false}catch{}}
}
$('teacherClassPrint').onclick=()=>void classDraftOutput(worksheetSelection(),'print','teacherDraftSaveStatus');$('teacherClassWord').onclick=()=>void classDraftOutput(worksheetSelection(),'word','teacherDraftSaveStatus');$('teacherClassExcel').onclick=()=>void classDraftOutput(worksheetSelection(),'excel','teacherDraftSaveStatus');
function clearPrint(){if(!connection)document.body.classList.remove('portfolio-printing');$('portfolioPrint').replaceChildren();$('portfolioPrint').hidden=true}
let adminReviewEpoch=0,adminReviewModel=null;
function resetAnnualReview(){$('annualDraftSource').value='teacher';$('annualDraftSource').disabled=false;$('annualMigratedRows').replaceChildren();$('annualMigratedStatus').textContent='';$('annualOperatingDays').value='';$('annualRegisterSource').value='';$('annualOperatingDays').disabled=false;$('annualRegisterSource').disabled=false;for(const id of ['annualReviewRead','annualReviewPrint','annualReviewWord','annualReviewExcel'])$(id).disabled=!(actor?.role==='school_admin'&&['1','2','3','4','5'].includes($('portfolioGrade').value)&&$('portfolioStudent').value);$('annualReviewRows').replaceChildren();$('annualReviewHead').replaceChildren(...annualReviewHeaders($('portfolioGrade').value).map(v=>{const th=document.createElement('th');th.textContent=v;return th}));$('annualReviewStatus').textContent='';}
let classCoverageEpoch=0;
function resetClassCoverage(){classCoverageEpoch++;$('adminClassCoverageRows').replaceChildren();$('adminClassCoverageStatus').textContent='';$('adminClassCoverage').disabled=!adminReviewModel;}
let subjectCoverageEpoch=0;
function resetSubjectCoverage(){subjectCoverageEpoch++;$('adminSubjectCoverageRows').replaceChildren();$('adminSubjectCoverageStatus').textContent='';for(const id of ['adminSubjectCoverage','adminSubjectCoverageExcel'])$(id).disabled=true;}
function renderAdminDraftSource(){const theme=adminReviewModel?.themes[Number($('adminDraftTheme').value)],link=$('adminDraftSource'),area=$('adminDraftSourceArea'),note=$('adminDraftSourceNote');const url=theme?.alternateSourceUrl??theme?.sourceUrl;if(url){link.href=url;link.textContent=theme.alternateSourcePage?'CEHRD PDF p. '+theme.alternateSourcePage+(theme.alternateSourceEndPage>theme.alternateSourcePage?'–'+theme.alternateSourceEndPage:''):'Source Page';area.hidden=false}else{link.removeAttribute('href');area.hidden=true}note.textContent=theme?.sourceCountNote??'';note.hidden=!note.textContent;}
function clearAdminReview(){resetAnnualReview();resetClassCoverage();resetSubjectCoverage();$('adminClassCoverage').disabled=true;$('adminProgressRows').replaceChildren();$('adminProgressStatus').textContent='';$('adminDraftProgress').disabled=true;for(const id of ['adminProgressPrint','adminProgressWord','adminProgressExcel'])$(id).disabled=true;clearPrint();adminReviewEpoch++;adminReviewModel=null;$('adminDraftTheme').replaceChildren();renderAdminDraftSource();$('adminDraftRows').replaceChildren();$('adminDraftHead').replaceChildren();$('adminDraftStatus').textContent='';for(const id of ['adminDraftRead','adminDraftPrint','adminDraftWord','adminDraftExcel','adminClassPrint','adminClassWord','adminClassExcel'])$(id).disabled=true;}
function resetPortfolio(){
 clearAdminReview();$('adminDraftTeacher').replaceChildren();$('adminDraftSubject').replaceChildren();$('adminDraftLoad').disabled=true;clearPrint();
 portfolioEpoch++;$('portfolioRows').replaceChildren();$('indicatorRows').replaceChildren();$('portfolioStudent').replaceChildren();$('portfolioStudent').disabled=true;resetAnnualReview();$('portfolioRead').disabled=true;$('portfolioExport').disabled=true;$('indicatorRead').disabled=true;$('indicatorExport').disabled=true;$('portfolioWordOrdinary').disabled=$('portfolioPrintOrdinary').disabled=true;$('portfolioWordIndicators').disabled=$('portfolioPrintIndicators').disabled=true;$('portfolioStatus').textContent='';
}
$('portfolioGrade').onchange=resetPortfolio;
$('portfolioStudent').onchange=()=>{clearAdminReview();$('adminDraftLoad').disabled=!$('portfolioStudent').value;clearPrint();portfolioEpoch++;$('portfolioRows').replaceChildren();$('indicatorRows').replaceChildren();$('portfolioStatus').textContent='';$('portfolioRead').disabled=!$('portfolioStudent').value;$('portfolioExport').disabled=$('portfolioWordOrdinary').disabled=$('portfolioPrintOrdinary').disabled=!$('portfolioStudent').value;$('indicatorRead').disabled=$('indicatorExport').disabled=$('portfolioWordIndicators').disabled=$('portfolioPrintIndicators').disabled=!$('portfolioStudent').value||!['1','2','3'].includes($('portfolioGrade').value)};
$('portfolioRoster').onclick=async()=>{
 resetPortfolio();const request=portfolioEpoch,member=actor,grade=$('portfolioGrade').value;
 const check=()=>{if(request!==portfolioEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade)throw Error('Portfolio selection changed')};
 try{
  await verify();check();
  if(!['school_admin','viewer'].includes(member.role))throw Error('Admin or Viewer required');
  $('portfolioStatus').textContent='विद्यार्थी सूची लोड हुँदैछ…';
  const roster=await loadCompleteClassRoster({db,api,actor:member,schoolId:member.schoolId,classId:grade,activeOnly:true});check();await verify();check();
  $('portfolioStudent').replaceChildren(...roster.students.map(s=>new Option(String(s.nameEnglish??s.name??s.id),s.id)));
  $('portfolioStudent').disabled=false;resetAnnualReview();$('adminDraftLoad').disabled=!$('portfolioStudent').value;$('portfolioRead').disabled=!$('portfolioStudent').value;$('portfolioExport').disabled=$('portfolioWordOrdinary').disabled=$('portfolioPrintOrdinary').disabled=!$('portfolioStudent').value;$('indicatorRead').disabled=$('indicatorExport').disabled=$('portfolioWordIndicators').disabled=$('portfolioPrintIndicators').disabled=!$('portfolioStudent').value||!['1','2','3'].includes($('portfolioGrade').value);$('portfolioStatus').textContent=roster.count+' विद्यार्थी उपलब्ध छन्।';
 }catch(e){if(request===portfolioEpoch){resetPortfolio();$('portfolioStatus').textContent='विद्यार्थी सूची खोल्न सकिएन: '+neError(e)}}
};
$('adminDraftTeacher').onchange=clearAdminReview;$('adminDraftSubject').onchange=clearAdminReview;
$('adminDraftTheme').onchange=()=>{renderAdminDraftSource();resetClassCoverage();$('adminDraftRows').replaceChildren();$('adminDraftHead').replaceChildren();$('adminDraftStatus').textContent='';};
$('adminDraftLoad').onclick=async()=>{
 clearAdminReview();const request=adminReviewEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value;
 const check=()=>{if(request!==adminReviewEpoch||actor!==member||member?.role!=='school_admin'||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId)throw Error('Review selection changed')};
 try{await verify();check();const [subjects,teachers]=await Promise.all([readSchoolSubjectCatalog({db,api,actor:member,schoolId:member.schoolId,schoolClass:grade,assertCurrent:check}),api.getDocsFromServer(api.query(api.collection(db,'schools',member.schoolId,'members'),api.where('role','==','teacher'),api.where('active','==',true),api.limit(101)))]);check();
 if(teachers.docs.length>100||teachers.docs.some(d=>d.data().schoolId!==member.schoolId||d.data().uid!==d.id||d.data().role!=='teacher'||d.data().active!==true))throw Error('Teacher list invalid');
 const names=await readMemberDisplayNames({db,api,actor:member,schoolId:member.schoolId,assertCurrent:check}).then(x=>x.names).catch(()=>new Map());check();
 $('adminDraftTeacher').replaceChildren(...teachers.docs.map(d=>[memberAccountLabel(names,d.id),d.id]).sort((a,b)=>a[0].localeCompare(b[0])).map(x=>new Option(...x)));
 $('adminDraftSubject').replaceChildren(...subjects.filter(s=>s.active===true).map(s=>new Option(s.name,s.id)));
 $('adminDraftStatus').textContent='शिक्षक र विषय छानेर Open Review थिच्नुहोस्।';
 }catch(e){if(request===adminReviewEpoch)$('adminDraftStatus').textContent=neError(e)}
};
function adminDraftSelection(){
 const request=adminReviewEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value,teacherUid=$('adminDraftTeacher').value,subjectId=$('adminDraftSubject').value;
 const check=()=>{if(request!==adminReviewEpoch||actor!==member||member?.role!=='school_admin'||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId||$('adminDraftTeacher').value!==teacherUid||$('adminDraftSubject').value!==subjectId)throw Error('Review selection changed')};
 return {db,api,auth,actor:member,schoolId:member?.schoolId,grade,studentId,teacherUid,subjectId,catalogue,assertCurrent:check};
}
$('adminDraftOpen').onclick=async()=>{
 clearAdminReview();const args=adminDraftSelection(),request=adminReviewEpoch;
 try{await verify();args.assertCurrent();const model=await loadAdminAssessmentWorksheet(args);args.assertCurrent();adminReviewModel=model;
 $('adminDraftTheme').replaceChildren(...model.themes.map((t,i)=>new Option(t.theme,String(i))));renderAdminDraftSource();
 for(const id of ['adminDraftRead','adminDraftPrint','adminDraftWord','adminDraftExcel','adminClassPrint','adminClassWord','adminClassExcel'])$(id).disabled=false;
 $('adminClassCoverage').disabled=false;for(const id of ['adminSubjectCoverage','adminSubjectCoverageExcel'])$(id).disabled=false;$('adminDraftProgress').disabled=false;for(const id of ['adminProgressPrint','adminProgressWord','adminProgressExcel'])$(id).disabled=false;$('adminDraftStatus').textContent='थिम छान्नुहोस्। सुरक्षित Draft मात्र हेर्न मिल्छ।';
 }catch(e){if(request===adminReviewEpoch)$('adminDraftStatus').textContent='Draft खोल्न सकिएन: '+neError(e)}
};
$('adminDraftProgress').onclick=async()=>{
 const selection=adminDraftSelection(),model=adminReviewModel,request=adminReviewEpoch;
 const args={...selection,model,reviewTeacherUid:selection.teacherUid,assertCurrent:()=>{selection.assertCurrent();if(adminReviewModel!==model)throw Error('Review changed')}};
 $('adminDraftProgress').disabled=true;$('adminProgressRows').replaceChildren();$('adminProgressStatus').textContent='सबै थिमका सुरक्षित Draft जाँच हुँदैछन्…';
 try{await verify();args.assertCurrent();const progress=await readAssessmentDraftProgress(args);await verify();args.assertCurrent();
 const stage=s=>s==='regular'?'Regular':s==='support'?'Remedial':'Assessment';
 for(const row of progress.rows){const tr=document.createElement('tr');for(const v of [row.theme,stage(row.stage),row.sourceAvailable?row.entered+' / '+row.total:'—',row.sourceAvailable?row.complete+' / '+row.totalGroups:'—',row.sourceAvailable?(row.revision===null?'Not saved':'Saved · R'+row.revision):'Source unavailable',row.percentage===null?'—':row.percentage.toFixed(2)+'%'])cell(tr,v);$('adminProgressRows').append(tr)}
 $('adminProgressStatus').textContent=progress.totals.map(t=>stage(t.stage)+': '+t.entered+' / '+t.total+(progress.binary?' सूचक':' उपलब्धि')+' · '+t.complete+' / '+t.totalGroups+' पूरा समूह'+(t.percentage===null?'':' · '+t.percentage.toFixed(2)+'%')+(t.unavailableThemes?' · '+t.unavailableThemes+' थिमको स्रोत उपलब्ध छैन':'' )).join(' | ')+(progress.combined?' | '+formatCombinedAchievement(progress.combined,false):'')+(progress.annual?' | '+formatAnnualAchievement(progress.annual):'')+' — सुरक्षित Draft को प्रगति मात्र, अन्तिम ग्रेड होइन।';
 }catch(e){if(request===adminReviewEpoch)$('adminProgressStatus').textContent='प्रगति तयार भएन: '+neError(e)}
 finally{if(request===adminReviewEpoch)$('adminDraftProgress').disabled=false}
};
async function adminDraftOutput(kind){
 const selection=adminDraftSelection(),request=adminReviewEpoch,themeIndex=Number($('adminDraftTheme').value),model=adminReviewModel;
 const args={...selection,model,themeIndex,reviewTeacherUid:selection.teacherUid,assertCurrent:()=>{selection.assertCurrent();if(adminReviewModel!==model||Number($('adminDraftTheme').value)!==themeIndex)throw Error('Review theme changed')}};
 try{await verify();args.assertCurrent();
 if(kind==='view'){
  const stages=hasAssessmentStages(model)?['regular','support']:[undefined],slots=draftThemeSlots(model,themeIndex);
  const saved=await Promise.all(stages.map(stage=>readCanonicalCdcWorksheet({...args,stage})));
  await verify();args.assertCurrent();
  const h=$('adminDraftHead'),b=$('adminDraftRows');h.replaceChildren();b.replaceChildren();
  const header=document.createElement('tr');for(const label of ['Stage','Learning outcome / Indicator','Date (BS)','Saved value','Remarks / Tools']){const th=document.createElement('th');th.textContent=label;header.append(th)}h.append(header);
  for(let si=0;si<stages.length;si++){
   const stage=stages[si]??'assessment',record=saved[si],notes=record.remarks?.split('\n')??[];
   for(let i=0;i<slots.length;i++){
    const tr=document.createElement('tr'),date=record.rowDates?.slice(i*10,(i+1)*10)||record.date||'—';
    const value=model.key==='serophero'?record.ratings.slice(i*4,i*4+4).split('').map(v=>v==='1'?'✓':v==='0'?'✗':'—').join(' '):(record.ratings[i]==='_'?'—':record.ratings[i]);
    const label=model.key==='serophero'?[slots[i].sourceText.title,...(slots[i].sourceText.indicators??[])].join(' / '):slots[i].sourceText?.title??('Outcome '+(i+1));
    const note=model.key==='serophero'?(slots[i].sourceText.tools??[]).join(' / '):(notes[i]??'');
    for(const v of [stage,label,date,value,note])cell(tr,v);b.append(tr);
   }
  }
  $('adminDraftStatus').textContent='मुख्य CDC अभिलेख पढियो। यो Admin समीक्षा हो; प्रकाशन स्वीकृति अलग छ।';
 }else if(kind==='print'){
  const report=await readSavedAssessmentDraftReport(args);await verify();args.assertCurrent();renderSavedPrintModel(report);
 }else{const file=await exportSavedAssessmentDraft(args,kind);await verify();args.assertCurrent();const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}}
 if(kind!=='view')$('adminDraftStatus').textContent='सुरक्षित Draft मात्र — आधिकारिक मूल्याङ्कन होइन।';
 }catch(e){if(request===adminReviewEpoch){$('adminDraftRows').replaceChildren();$('adminDraftHead').replaceChildren();$('adminDraftStatus').textContent='Draft तयार भएन: '+neError(e)}}
}
function adminClassOutput(kind){const selection=adminDraftSelection(),model=adminReviewModel,themeIndex=Number($('adminDraftTheme').value);return classDraftOutput({...selection,model,themeIndex,reviewTeacherUid:selection.teacherUid,assertCurrent:()=>{selection.assertCurrent();if(model!==adminReviewModel||themeIndex!==Number($('adminDraftTheme').value))throw Error('Review theme changed')}},kind,'adminDraftStatus')}
for(const [id,kind] of [['adminClassPrint','print'],['adminClassWord','word'],['adminClassExcel','excel']])$(id).onclick=()=>void adminClassOutput(kind);
for(const [id,kind] of [['adminDraftRead','view'],['adminDraftPrint','print'],['adminDraftWord','word'],['adminDraftExcel','excel']])$(id).onclick=()=>void adminDraftOutput(kind);
$('portfolioRead').onclick=async()=>{
 const request=++portfolioEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value;
 $('portfolioRows').replaceChildren();$('indicatorRows').replaceChildren();$('portfolioStatus').textContent='अभिलेख जाँच हुँदैछ…';
 const check=()=>{if(request!==portfolioEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId)throw Error('Portfolio selection changed')};
 try{
  await verify();check();
  const result=await readObservationPortfolio({db,api,actor:member,schoolId:member.schoolId,grade,studentId,assertCurrent:check});check();
  for(const r of result.rows){const tr=document.createElement('tr');for(const val of [r.subject,[r.unit,r.unitEn].filter(Boolean).join(' / '),[r.topic,r.topicAlt].filter(Boolean).join(' / '),r.stage==='regular'?'Regular':r.stage==='support'?'Additional Support':'—',r.date,r.level,r.method,r.evidence,r.feedback])cell(tr,val||'—');$('portfolioRows').append(tr)}
  $('portfolioStatus').textContent=result.rows.length+' साधारण अभिलेख भेटिए।'+(result.historical?' हालको कक्षा/सेक्सनसँग नमिलेका '+result.historical+' ऐतिहासिक अभिलेख यस सूचीमा समावेश छैनन्।':'');
 }catch(e){if(request===portfolioEpoch){$('portfolioRows').replaceChildren();$('indicatorRows').replaceChildren();$('portfolioStatus').textContent='Portfolio खोल्न सकिएन: '+neError(e)}}
};
$('indicatorRead').onclick=async()=>{
 const request=++portfolioEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value;
 $('indicatorRows').replaceChildren();$('portfolioStatus').textContent='चार-सूचक अभिलेख जाँच हुँदैछ…';
 const check=()=>{if(request!==portfolioEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId)throw Error('Portfolio selection changed')};
 try{
  await verify();check();
  const result=await readIndicatorPortfolio({db,api,actor:member,schoolId:member.schoolId,grade,studentId,assertCurrent:check});check();
  for(const row of result.rows){const tr=document.createElement('tr');for(const v of [row.subject,row.unit,row.outcomeId,row.stage==='regular'?'Regular':'Additional Support',row.date,...row.indicators.map(x=>x?'✓':'✗'),row.score,row.usedTools.join(' / ')])cell(tr,v);$('indicatorRows').append(tr)}
  $('portfolioStatus').textContent=result.rows.length+' सुरक्षित चार-सूचक अभिलेख भेटिए।'+(result.historical?' '+result.historical+' ऐतिहासिक अभिलेख छुट्टै छन्।':'')+' यो अन्तिम विषयगत ग्रेड होइन।';
 }catch(e){if(request===portfolioEpoch){$('indicatorRows').replaceChildren();$('portfolioStatus').textContent='चार-सूचक अभिलेख खोल्न सकिएन: '+neError(e)}}
};
$('portfolioExport').onclick=async()=>{
 const request=++portfolioEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value;
 const check=()=>{if(request!==portfolioEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId)throw Error('Portfolio selection changed')};
 $('portfolioStatus').textContent='Excel का लागि अभिलेख पुनः जाँच हुँदैछ…';
 try{
  await verify();check();
  const file=await exportObservationPortfolio({db,api,actor:member,schoolId:member.schoolId,grade,studentId,assertCurrent:check});check();
  await verify();check();
  const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;
  try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  $('portfolioStatus').textContent=file.count+' साधारण अभिलेखको Excel तयार भयो। यो आधिकारिक मूल्याङ्कन प्रतिवेदन होइन।';
 }catch(e){if(request===portfolioEpoch){$('portfolioRows').replaceChildren();$('indicatorRows').replaceChildren();$('portfolioStatus').textContent='Excel तयार भएन: '+neError(e)}}
};
$('indicatorExport').onclick=async()=>{
 const request=++portfolioEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value;
 const check=()=>{if(request!==portfolioEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId)throw Error('Portfolio selection changed')};
 $('portfolioStatus').textContent='चार-सूचक Excel का लागि अभिलेख जाँच हुँदैछ…';
 try{
  await verify();check();
  const file=await exportIndicatorPortfolio({db,api,actor:member,schoolId:member.schoolId,grade,studentId,assertCurrent:check});check();
  await verify();check();
  const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;
  try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  $('portfolioStatus').textContent=file.count+' चार-सूचक अभिलेखको Excel तयार भयो। यो आधिकारिक मूल्याङ्कन प्रतिवेदन होइन।';
 }catch(e){if(request===portfolioEpoch){$('indicatorRows').replaceChildren();$('portfolioStatus').textContent='Excel तयार भएन: '+neError(e)}}
};
async function wordPortfolio(kind){
 const request=++portfolioEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value;
 const check=()=>{if(request!==portfolioEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId)throw Error('Portfolio selection changed')};
 $('portfolioStatus').textContent='Word का लागि सुरक्षित अभिलेख जाँच हुँदैछ…';
 try{
  await verify();check();
  const file=await exportPortfolioWord({db,api,actor:member,schoolId:member.schoolId,grade,studentId,assertCurrent:check},kind);
  await verify();check();
  const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;
  try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}
  $('portfolioStatus').textContent=file.count+' अभिलेखको Word तयार भयो। यो आधिकारिक मूल्याङ्कन होइन।';
 }catch(e){if(request===portfolioEpoch)$('portfolioStatus').textContent='Word तयार भएन: '+neError(e)}
}
$('portfolioWordOrdinary').onclick=()=>void wordPortfolio('observations');
$('portfolioWordIndicators').onclick=()=>void wordPortfolio('indicators');
async function outputSubjectProgress(kind){
 const selection=adminDraftSelection(),model=adminReviewModel,request=adminReviewEpoch,ids=['adminProgressPrint','adminProgressWord','adminProgressExcel'];
 if(!model||ids.some(id=>$(id).disabled))return;for(const id of ids)$(id).disabled=true;
 const args={...selection,model,reviewTeacherUid:selection.teacherUid,assertCurrent:()=>{selection.assertCurrent();if(adminReviewModel!==model)throw Error('Review changed')}};
 try{await verify();args.assertCurrent();$('adminProgressStatus').textContent='सुरक्षित विषयगत सारांश तयार हुँदैछ…';const report=await readSubjectProgressReport(args);await verify();args.assertCurrent();
 if(kind==='print')renderSavedPrintModel(report);else{const file=exportSubjectProgressReport(report,kind);args.assertCurrent();const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}}
 $('adminProgressStatus').textContent='सुरक्षित विषयगत सारांश तयार भयो। आधिकारिक प्रतिवेदन होइन।';
 }catch(e){if(request===adminReviewEpoch)$('adminProgressStatus').textContent='सारांश तयार भएन: '+neError(e)}finally{if(request===adminReviewEpoch)for(const id of ids)$(id).disabled=false}
}
for(const [id,kind] of [['adminProgressPrint','print'],['adminProgressWord','word'],['adminProgressExcel','excel']])$(id).onclick=()=>void outputSubjectProgress(kind);
$('annualDraftSource').onchange=()=>{clearPrint();$('annualReviewRows').replaceChildren();$('annualMigratedRows').replaceChildren();$('annualMigratedStatus').textContent='';$('annualReviewStatus').textContent='छानिएको Draft स्रोतबाट मात्र प्रतिवेदन तयार हुन्छ।';};
async function outputAnnualReview(kind){
 const member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value,request=portfolioEpoch,ids=['annualReviewRead','annualReviewPrint','annualReviewWord','annualReviewExcel'];
 if(ids.some(id=>$(id).disabled))return;const draftSource=$('annualDraftSource').value,operatingDays=$('annualOperatingDays').value,registerSource=$('annualRegisterSource').value;for(const id of [...ids,'annualOperatingDays','annualRegisterSource','annualDraftSource'])$(id).disabled=true;
 const check=()=>{if(request!==portfolioEpoch||actor!==member||member?.role!=='school_admin'||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId||$('annualDraftSource').value!==draftSource)throw Error('Annual selection changed')};
 try{await verify();check();$('annualMigratedRows').replaceChildren();$('annualMigratedStatus').textContent='';$('annualReviewStatus').textContent='वार्षिक समीक्षा तयार हुँदैछ…';const report=await readAnnualReview({db,api,auth,actor:member,schoolId:member.schoolId,grade,studentId,catalogue,draftSource,operatingDays,registerSource,assertCurrent:check});await verify();check();
 if(kind==='view'){$('annualReviewRows').replaceChildren();for(const row of report.rows){const tr=document.createElement('tr');for(const v of row)cell(tr,v);$('annualReviewRows').append(tr)}}else if(kind==='print')renderSavedPrintModel(annualAnnexPrintModel(report));else{const file=exportUpperAnnualReview(report,kind);const url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}}
 const evidence=report.migratedEvidence;
 for(const r of evidence.rows){const tr=document.createElement('tr');for(const v of [r.kind==='observations'?'Observation':'Four-indicator block',r.subject,r.regular,r.support,r.unspecified])cell(tr,v);$('annualMigratedRows').append(tr)}
 $('annualMigratedStatus').textContent=evidence.observations+' साधारण अभिलेख'+(evidence.indicatorBlocks===null?'':', '+evidence.indicatorBlocks+' चार-सूचक समूह')+'; '+evidence.excludedHistorical+' पुराना कक्षा/सेक्सनका अभिलेख हटाइएका छन्। यी सङ्ख्या अन्तिम उपलब्धि स्तरमा मिसाइएको छैन।';
 $('annualReviewStatus').textContent=(report.draftSource==='admin-own'?'My Admin Draft · ':'Teacher Draft · ')+(report.rows.length===5?'पाँच':'सात')+' विषयको सुरक्षित Draft समीक्षा तयार भयो। आधिकारिक प्रतिवेदन होइन। '+report.attendance.present+' दिन उपस्थित, '+report.attendance.absent+' दिन अनुपस्थित, '+report.attendance.leave+' दिन बिदा, '+report.attendance.recorded+' दिनको V46/V47 दैनिक अभिलेख। '+report.attendance.conflicts+' बाझिएका दिन गणनाबाट हटाइएका छन्। '+(report.operating?'Admin ले दिएको खुलेका दिन: '+report.operating.operatingDays+'। हाजिरी प्रतिशत: '+(report.operating.percentage===null?'अभिलेख पूरा भएपछि मात्र':report.operating.percentage.toFixed(2)+'%')+'।':'विद्यालय खुलेका दिनको विवरण दिइएको छैन।');
 }catch(e){try{check();$('annualReviewRows').replaceChildren();$('annualMigratedRows').replaceChildren();$('annualMigratedStatus').textContent='';$('annualReviewStatus').textContent='वार्षिक समीक्षा तयार भएन: '+neError(e)}catch{}}finally{try{check();for(const id of [...ids,'annualOperatingDays','annualRegisterSource','annualDraftSource'])$(id).disabled=false}catch{}}
}
for(const [id,kind] of [['annualReviewRead','view'],['annualReviewPrint','print'],['annualReviewWord','word'],['annualReviewExcel','excel']])$(id).onclick=()=>void outputAnnualReview(kind);
function renderSavedPrintModel(model){return renderSavedPrintModels([model])}
function renderSavedPrintModels(models){
 clearPrint();
  const root=$('portfolioPrint');
  const add=(tag,value,parent=root)=>{const el=document.createElement(tag);el.textContent=value;parent.append(el);return el};
  for(const model of models){const page=add('section','');page.className='assessment-print-student';
  const append=(tag,value)=>add(tag,value,page);
  if(model.metadataLines){page.classList.add('annual-annex');page.dataset.columns=String(model.headers.length)}
  append('h1',model.title);
  if(model.metadataLines){for(const line of model.metadataLines)append('p',line)}else{
  append('p','SMSS Exam Portal V47 · School ID: '+model.schoolId+' · Academic Year: '+model.year);
  append('p','Student: '+(model.studentName||model.studentId)+' · Student ID: '+model.studentId+' · Class: '+model.grade+(model.section?' · Section: '+model.section:''));}
  append('p',model.notice);if(model.stageSummary)append('p',model.stageSummary);if(model.hasSaved===false)append('p','No saved draft — blank assessment form');
  if(!model.metadataLines)append('p','Records: '+model.rows.length+' · Excluded historical records: '+model.historical);
  const table=append('table',''),head=add('thead','',table),tr=add('tr','',head);
  for(const v of model.headers)add('th',v,tr);
  const body=add('tbody','',table);
  for(const row of model.rows){const r=add('tr','',body);for(const v of row)add('td',v??'—',r)}
  for(const line of model.footerLines??[])append('p',line);
  }
  if(!active())return;
  root.hidden=false;
  if(connection){try{if(!printDocument)throw Error('Print workspace unavailable');printDocument(root)}finally{clearPrint()}}
  else{document.body.classList.add('portfolio-printing');try{window.print()}finally{clearPrint()}}
}
async function printPortfolio(kind){
 clearPrint();
 const request=++portfolioEpoch,member=actor,grade=$('portfolioGrade').value,studentId=$('portfolioStudent').value;
 const check=()=>{if(request!==portfolioEpoch||actor!==member||!member||auth.currentUser?.uid!==member.uid||$('portfolioGrade').value!==grade||$('portfolioStudent').value!==studentId)throw Error('Portfolio selection changed')};
 $('portfolioStatus').textContent='प्रिन्टका लागि सुरक्षित अभिलेख जाँच हुँदैछ…';
 try{
  await verify();check();
  const model=await readPortfolioPrintModel({db,api,actor:member,schoolId:member.schoolId,grade,studentId,assertCurrent:check},kind);
  await verify();check();
  renderSavedPrintModel(model);
  $('portfolioStatus').textContent='प्रिन्ट संवादमा Print वा Save as PDF छान्नुहोस्। यो आधिकारिक मूल्याङ्कन होइन।';
 }catch(e){if(request===portfolioEpoch){clearPrint();$('portfolioStatus').textContent='प्रिन्ट तयार भएन: '+neError(e)}}
}
$('portfolioPrintOrdinary').onclick=()=>void printPortfolio('observations');
$('portfolioPrintIndicators').onclick=()=>void printPortfolio('indicators');
let localEpoch=0,localPreview=null;
function resetLocalSource(){localEpoch++;localPreview=null;$('localSourceSave').disabled=true;$('localSourcePreview').disabled=true;$('localSourceSubject').replaceChildren();$('localSourceOpen').disabled=true;$('localSourceText').value='';$('localSourceLabel').value='';$('localSourceText').readOnly=$('localSourceLabel').readOnly=true;$('localSourceStatus').textContent='';$('localSourceRows').replaceChildren();}
$('localSourceGrade').onchange=resetLocalSource;
function localSelection(){const request=localEpoch,member=actor,grade=$('localSourceGrade').value,subjectId=$('localSourceSubject').value;return {db,api,actor:member,schoolId:member?.schoolId,grade,subjectId,assertCurrent:()=>{if(request!==localEpoch||actor!==member||member?.role!=='school_admin'||auth.currentUser?.uid!==member.uid||$('localSourceGrade').value!==grade||$('localSourceSubject').value!==subjectId)throw Error('Local source selection changed')}}}
$('localSourceLoad').onclick=async()=>{resetLocalSource();const args=localSelection();try{await verify();args.assertCurrent();const list=await readSchoolSubjectCatalog({...args,schoolClass:args.grade});args.assertCurrent();const local=list.filter(s=>s.active===true&&primarySubjectKey(s.name)==='hamrodhunibeshi');$('localSourceSubject').replaceChildren(...local.map(s=>new Option(s.name,s.id)));$('localSourceOpen').disabled=!local.length;$('localSourceStatus').textContent=local.length?'स्थानीय विषय छानेर Open Source थिच्नुहोस्।':'यस कक्षाको Subject Settings मा सक्रिय स्थानीय विषय भेटिएन।';}catch(e){$('localSourceStatus').textContent=neError(e)}};
$('localSourceSubject').onchange=()=>{localEpoch++;localPreview=null;$('localSourceSave').disabled=true;$('localSourcePreview').disabled=true;$('localSourceText').value='';$('localSourceLabel').value='';$('localSourceText').readOnly=$('localSourceLabel').readOnly=true;$('localSourceRows').replaceChildren();};
function showLocalRows(rows){$('localSourceRows').replaceChildren();for(const row of rows){const tr=document.createElement('tr');for(const v of [row.theme,row.count,row.fullMarks])cell(tr,v);$('localSourceRows').append(tr)}}
$('localSourceOpen').onclick=async()=>{if(!$('localSourceSubject').value)return;localEpoch++;localPreview=null;$('localSourceSave').disabled=true;const args=localSelection();try{await verify();args.assertCurrent();if(!args.subjectId)throw Error('Select local subject');const saved=await readLocalAssessmentSource(args);args.assertCurrent();$('localSourceText').value=saved?.sourceText??'';$('localSourceLabel').value=saved?.sourceLabel??'';$('localSourceText').readOnly=$('localSourceLabel').readOnly=!!saved;$('localSourcePreview').disabled=!!saved;if(saved)showLocalRows(saved.rows);else $('localSourceRows').replaceChildren();$('localSourceStatus').textContent=saved?'सुरक्षित स्थानीय स्रोत। पुरानो Draft जोगाउन परिवर्तन बन्द छ।':'विद्यालयको आधिकारिक स्थानीय पाठ्यक्रमबाट थिम र उपलब्धि राख्नुहोस्।';}catch(e){$('localSourceStatus').textContent=neError(e)}};
for(const id of ['localSourceText','localSourceLabel'])$(id).oninput=()=>{localPreview=null;$('localSourceSave').disabled=true};
$('localSourcePreview').onclick=()=>{try{const sourceText=$('localSourceText').value,sourceLabel=$('localSourceLabel').value;const rows=parseLocalAssessmentSource(sourceText,sourceLabel);localPreview={sourceText,sourceLabel};showLocalRows(rows);$('localSourceSave').disabled=false;$('localSourceStatus').textContent='सूची, उपलब्धि र पूर्णाङ्क जाँच गरी मात्र सुरक्षित गर्नुहोस्।';}catch(e){localPreview=null;$('localSourceSave').disabled=true;$('localSourceStatus').textContent=neError(e)}};
$('localSourceSave').onclick=async()=>{if(!localPreview||!confirm('यो विद्यालयको आधिकारिक स्थानीय पाठ्यक्रमसँग सूची मिलेको छ? सुरक्षित स्रोत पछि सोझै बदल्न मिल्दैन।'))return;const args=localSelection(),preview=localPreview;$('localSourceSave').disabled=true;try{await verify();args.assertCurrent();const rows=await saveLocalAssessmentSource({...args,...preview});args.assertCurrent();showLocalRows(rows);$('localSourceText').readOnly=$('localSourceLabel').readOnly=true;$('localSourcePreview').disabled=true;localPreview=null;$('localSourceStatus').textContent='स्थानीय पाठ्यक्रम सुरक्षित भयो। तोकिएको शिक्षकले Draft खोल्न सक्छ।';}catch(e){$('localSourceStatus').textContent=neError(e)}};
window.addEventListener('afterprint',clearPrint);
async function initialize(){try{
 const connected=connection??await connectSchoolFirebase();if(!active())return;({auth,authSdk,db,api}=connected);
 const sid=validateSchoolId(requestedSchool||'');
 if(!await enforceSchoolIdle(auth,authSdk)||!active())throw Error('Login required');
 const uid=auth.currentUser?.uid;if(!uid)throw Error('Login required');
 const session=await verifySchoolSession({schoolId:sid,uid,readDocument:async path=>{const snap=await api.getDocFromServer(api.doc(db,...path.split('/')));return snap.exists()?snap.data():null}});
 if(!active()||auth.currentUser?.uid!==uid||(expectedRole&&session.role!==expectedRole))throw Error('Login changed');
 actor={...session,active:true};
 unsubscribe=authSdk.onAuthStateChanged(auth,user=>{if(!active())return;if(actor&&user?.uid!==actor.uid){clear();$('status').textContent='लगइन परिवर्तन भयो। Dashboard बाट पुनः खोल्नुहोस्।'}});
 const response=await fetch('./primary-assessment-reference-2083.json',{cache:'no-store'});if(!response.ok)throw Error('Reference file unavailable');
 catalogue=await response.json();await verify();
 // Keep every role-specific control hidden until initial reference loading settles.
 // Initial fill increments the render epoch; premature actions must not race it.
 const member=actor;
 if(member.role==='teacher'){
  const assertSession=()=>{if(actor!==member||auth.currentUser?.uid!==member.uid)throw Error('School session changed')};
  const duties=await readTeacherDashboardDuties({db,api,schoolId:sid,uid,assertSession});
  const grades=['1','2','3','4','5'].filter(grade=>duties.some(d=>d.classId===grade&&d.subjectId!=='attendance'));
  await verify();assertSession();
  if(!grades.length)throw Object.assign(Error('No assigned primary assessment class'),{code:'smss/no-primary-assessment-duty'});
  $('teacherGrade').replaceChildren(...grades.map(grade=>new Option(grade,grade)));
 }
 await fill();
 if(actor!==member||auth.currentUser?.uid!==member.uid)throw Error('School session changed');
 bindVerifiedModuleActivity(member,()=>active()&&actor===member);
 $('identity').textContent='Academic Year 2083 · '+sid;$('referenceArea').hidden=false;$('adminDraftArea').hidden=actor.role!=='school_admin';$('localSourceArea').hidden=actor.role!=='school_admin';$('portfolioArea').hidden=!['school_admin','viewer'].includes(actor.role);$('teacherWorksheet').hidden=!['teacher','school_admin'].includes(actor.role);if(!entry)$('teacherWorksheet').hidden=true;if(!$('teacherWorksheet').hidden)autoLoad();if(actor.role==='school_admin'){$('teacherWorksheet').querySelector('h2').textContent='CDC मूल्याङ्कन — Admin Direct Entry (Private Draft)';$('teacherLoadSubjects').textContent='Load Subjects';const note=$('teacherWorksheet').querySelector('.cdc-access');if(note)note.textContent='Admin को आफ्नै निजी Draft मात्र। शिक्षक र पुराना अभिलेख परिवर्तन हुँदैनन्। Annual Review मा शिक्षकका Draft अलग छन्।';}$('status').textContent='विद्यालयको अनुमति पुष्टि भयो।';
 if(requestedHash==='#portfolioArea'&&actor.role==='school_admin')$('portfolioArea').scrollIntoView({block:'start'});
}catch(e){if(active()){clear();$('status').textContent='Dashboard बाट प्रमाणित विद्यालयमा लगइन गरी पुनः खोल्नुहोस्: '+neError(e)}}}

$('adminClassCoverage').onclick=async()=>{
 const selection=adminDraftSelection(),model=adminReviewModel,themeIndex=Number($('adminDraftTheme').value),request=++classCoverageEpoch;
 if(!model||selection.actor?.role!=='school_admin')return;
 const check=()=>{selection.assertCurrent();if(request!==classCoverageEpoch||adminReviewModel!==model||Number($('adminDraftTheme').value)!==themeIndex)throw Error('Class coverage selection changed')};
 $('adminClassCoverage').disabled=true;$('adminClassCoverageRows').replaceChildren();$('adminClassCoverageStatus').textContent='कक्षाका सुरक्षित Draft जाँच हुँदैछन्…';
 try{await verify();check();const batch=await readClassAssessmentDraftReports({...selection,model,themeIndex,reviewTeacherUid:selection.teacherUid,assertCurrent:check});await verify();check();
 const rows=summarizeClassDraftCoverage(batch);
 for(const r of rows){const tr=document.createElement('tr');for(const v of [r.stage==='regular'?'Regular':r.stage==='support'?'Remedial':'Assessment',r.students,r.saved,r.complete,r.partial,r.blank,r.entered+' / '+r.expected,r.coveragePercent.toFixed(2)+'%'])cell(tr,v);$('adminClassCoverageRows').append(tr)}
 $('adminClassCoverageStatus').textContent='छानिएको थिमको अभिलेख पूर्णता मात्र हो; प्राप्ताङ्क वा अन्तिम ग्रेड होइन। हाम्रो सेरोफेरोमा पूरा चार-सूचक समूह मात्र गणना हुन्छ।';
 }catch(e){try{check();$('adminClassCoverageStatus').textContent='कक्षागत प्रगति तयार भएन: '+neError(e)}catch{}}
 finally{try{check();$('adminClassCoverage').disabled=false}catch{}}
};

async function outputClassSubjectCoverage(kind){
 const selection=adminDraftSelection(),model=adminReviewModel,request=++subjectCoverageEpoch,ids=['adminSubjectCoverage','adminSubjectCoverageExcel'];
 if(!model||selection.actor?.role!=='school_admin')return;
 const check=()=>{selection.assertCurrent();if(request!==subjectCoverageEpoch||model!==adminReviewModel)throw Error('Subject coverage selection changed')};
 for(const id of ids)$(id).disabled=true;
 $('adminSubjectCoverageRows').replaceChildren();$('adminSubjectCoverageStatus').textContent='विषयका सबै थिम जाँच हुँदैछन्…';
 try{
  await verify();check();
  const result=await readClassSubjectCoverage({...selection,model,reviewTeacherUid:selection.teacherUid,assertCurrent:check});
  await verify();check();
  if(kind==='excel'){const file=classSubjectCoverageWorkbook(result,model),url=URL.createObjectURL(file.blob),a=document.createElement('a');a.href=url;a.download=file.filename;try{document.body.append(a);a.click()}finally{a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000)}}
  else for(const r of result.rows){const tr=document.createElement('tr');for(const v of [r.theme,r.stage==='regular'?'Regular':r.stage==='support'?'Remedial':'Assessment',r.students,r.available?r.saved:'—',r.available?r.complete:'—',r.available?r.partial:'—',r.available?r.blank:'—',r.available?r.entered+' / '+r.expected:'— / '+r.expected,r.available?r.coveragePercent.toFixed(2)+'%':'Source unavailable'])cell(tr,v);$('adminSubjectCoverageRows').append(tr)}
  $('adminSubjectCoverageStatus').textContent=result.studentCount+' विद्यार्थी · '+result.rows.length+' थिम/चरण पङ्क्ति। स्रोत नपुगेको थिम छुट्टै छ। यो अभिलेख पूर्णता मात्र हो।';
 }catch(e){try{check();$('adminSubjectCoverageStatus').textContent='विषयगत पूर्णता तयार भएन: '+neError(e)}catch{}}
 finally{try{check();for(const id of ids)$(id).disabled=false}catch{}}
}
$('adminSubjectCoverage').onclick=()=>void outputClassSubjectCoverage('view');
$('adminSubjectCoverageExcel').onclick=()=>void outputClassSubjectCoverage('excel');

void initialize();
const dispose=()=>{if(disposed)return;disposed=true;clear();unsubscribe?.();window.removeEventListener('beforeunload',beforeUnload);window.removeEventListener('afterprint',clearPrint);};
dispose.mayLeave=()=>!active()||classEntry.mayLeave(message=>window.confirm(message));
return dispose;
}
// Opened on its own (not inside the Dashboard): the same work area on top, the older sections below.
if(location.pathname.endsWith('/primary-assessment.html')){
 const main=document.querySelector('main'),work=document.createElement('div');work.id='cdcWork';
 main.querySelector('header').after(work);
 mountPrimaryAssessment({entry:false});
 void import('./primary-assessment-workspace.mjs').then(({mountPrimaryAssessmentWorkspace,WORKSPACE_CSS})=>{
  const style=document.createElement('style');style.textContent=WORKSPACE_CSS;document.head.append(style);
  mountPrimaryAssessmentWorkspace({host:work,schoolId:schoolRouteHint(location.search),startWithReport:location.hash==='#portfolioArea'});
 });
}
