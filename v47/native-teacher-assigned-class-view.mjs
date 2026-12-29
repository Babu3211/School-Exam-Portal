import {compactMarkGridStyle} from './compact-mark-grid-style.mjs';
import {mayLeaveMarksWorkspace} from './marks-workspace-leave-guard.mjs';
import {examScreen} from './v46-exam-screen.mjs';
import {mountTeacherV46Grid} from './teacher-v46-grid-workspace.mjs';
import {askForExam} from './exam-choice.mjs';
export const VIEW_MARKUP="<p class=\"warning\">जिम्मेवारी पाएका शिक्षकले तोकिएको कक्षा र विषयका अङ्क सुरक्षित गर्न सक्छन्। Ledger Save उपलब्ध नभए अङ्क Admin समीक्षाका लागि सुरक्षित हुन्छन्।</p><section hidden inert aria-hidden=\"true\"><p>विद्यार्थी सूची देखाउनुअघि शिक्षकको सदस्यता र कक्षाको जिम्मेवारी प्रमाणित गरिन्छ।</p><button id=\"connect\">Connect</button><label>School IEMIS ID <input id=\"schoolId\" inputmode=\"numeric\"></label><label>Email <input id=\"email\" type=\"email\"></label><label>Password <input id=\"password\" type=\"password\"></label><button id=\"login\" disabled>Sign in as Teacher</button><button id=\"logout\" disabled>Sign out</button></section><section id=\"work\" hidden><label>Class <select id=\"classId\"><option>ECD</option><option>LKG</option><option>UKG</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option><option>8</option><option>9</option><option>10</option><option>11</option><option>12</option></select></label><label>Exam Term <select id=\"draftTerm\"><option value=\"1st\" selected>First Term</option><option value=\"2nd\">Second Term</option><option value=\"final\">Final Term</option></select></label><label>Assigned subject <select id=\"subjectId\"><option value=\"\">Load assigned subjects first</option></select></label><button id=\"loadAssignments\">Load my configured subjects</button><button id=\"load\">Verify assignment and load class roster</button><button id=\"loadAttendance\" disabled>Verify attendance duty and load class roster</button><p id=\"count\"></p><div class=\"mobile-table-scroll\" tabindex=\"0\" role=\"region\" aria-label=\"Class roster\"><table><thead><tr><th>Student</th><th>Class</th><th>Student ID</th></tr></thead><tbody id=\"students\"></tbody></table></div></section><section id=\"teacherDraftArea\" hidden>\n<h2>Assigned Subject — Mark Entry</h2>\n<p class=\"warning\">Examination Settings अनुसार सबै विद्यार्थीका अङ्क पूरा गर्नुहोस्। लगइन, जिम्मेवारी वा सुरक्षित संस्करण परिवर्तन भए पुनः लोड गर्नुहोस्।</p>\n\n<section><h3>Previous Marks (Read-only)</h3><p>पुराना अङ्क र परीक्षा ID हेर्नुहोस्। स्वतः प्रतिलिपि हुँदैन।</p><button type=\"button\" id=\"loadLegacyMarks\" disabled>View Migrated Marks</button><p id=\"legacyMarkStatus\" role=\"status\"></p><div class=\"teacher-table-scroll\"><table><thead><tr><th>Student</th><th>Student ID</th><th>Original Exam ID</th><th>Absent</th><th>Original Components</th><th>Saved Total</th></tr></thead><tbody id=\"legacyMarkRows\"></tbody></table></div></section><button type=\"button\" id=\"loadTeacherDraft\" disabled>Show Students</button>\n<p>विद्यालयले तोकेको पूर्णाङ्कसहितको Excel Sample डाउनलोड गरी सबै विद्यार्थीका अङ्क भर्नुहोस्। Import ले स्थानीय फाराम मात्र भर्छ।</p><button type=\"button\" id=\"teacherExcelSample\" disabled>Download Excel Sample (.xlsx)</button><label>Import Excel (.xlsx) <input id=\"teacherExcelFile\" type=\"file\" accept=\".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\" disabled></label><button type=\"button\" id=\"teacherExcelImport\" disabled>Fill Marks from Excel</button>\n<button type=\"button\" id=\"inspectTeacherDraft\" disabled>Validate All Student Marks</button>\n<button type=\"button\" id=\"saveTeacherDraft\" disabled>Save</button>\n<p id=\"teacherDraftStatus\" role=\"status\" aria-live=\"polite\"></p>\n<div class=\"teacher-table-scroll\"><table><thead><tr id=\"teacherDraftHeader\"></tr></thead><tbody id=\"teacherDraftRows\"></tbody></table></div>\n</section><p id=\"message\" role=\"status\" aria-live=\"polite\">Loading…</p>";
const STYLE=":host{font:15px system-ui,sans-serif;background:#f3f7fb;color:#193550;margin:0}main{max-width:100%;margin:0;padding:0;min-width:0}section{background:white;border:1px solid #d8e5f1;border-radius:12px;padding:18px;margin:14px 0}label{display:block;margin:10px 0}input,select,textarea,button{font:inherit;padding:9px;max-width:100%;box-sizing:border-box}button{background:#1764b2;color:white;border:0;border-radius:6px}button:disabled{opacity:.5}.warning{background:#fff0d0;padding:12px;border-radius:8px}table{border-collapse:collapse;width:100%}.teacher-table-scroll{overflow-x:auto;max-height:560px;overflow-y:auto}.teacher-table-scroll th{position:sticky;top:0;background:#f1f6fc}.teacher-table-scroll input[type=number]{width:94px}.teacher-table-scroll td{min-width:90px}th,td{padding:9px;border-bottom:1px solid #ddd;text-align:left}\n/* Save action color only; disabled controls retain their original appearance. */\nbutton#saveTeacherDraft:enabled{background:#e9f2fc;color:#195d96;border-color:#b8cde1}\n :host{display:block;min-width:0} [hidden]{display:none!important} section{overflow-x:auto} p{overflow-wrap:anywhere} .mobile-table-scroll{max-width:100%;overflow:auto} button[id^=save]:enabled{background:#2563eb;color:#fff}";

export function arrangeTeacherMarksWorkspace(root){
 const $=id=>root.getElementById(id),work=$('work'),area=$('teacherDraftArea'),doc=work.ownerDocument;
 const details=(title,nodes)=>{const d=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent=title;d.className='teacher-secondary';d.append(summary,...nodes);return d};
 const filters=doc.createElement('div');filters.className='teacher-filters marks-filters';work.prepend(filters);
 for(const id of ['classId','draftTerm','subjectId'])filters.append($(id).closest('label'));
 const roster=$('students').closest('.mobile-table-scroll');
 // Keep controller compatibility nodes inert; Attendance has its own workspace.
 // Existing migrated-mark prefill remains active in the controller.
 const notice=doc.createElement('p');notice.id='subjectNotice';notice.className='warning';notice.setAttribute('role','status');notice.hidden=true;
 work.append($('loadAssignments'));work.append(notice);
 const compatibility=doc.createElement('div');compatibility.hidden=true;compatibility.inert=true;compatibility.setAttribute('aria-hidden','true');
 compatibility.append($('load'),$('loadAttendance'),$('count'),roster,$('loadLegacyMarks').closest('section'));
 work.append(compatibility);
 const excelHelp=$('teacherExcelSample').previousElementSibling;
 const tools=details('Excel Import / Export',[...(excelHelp?.tagName==='P'?[excelHelp]:[]),$('teacherExcelSample'),$('teacherExcelFile').closest('label'),$('teacherExcelImport')]);area.append(tools);
 const grid=$('teacherDraftRows').closest('.teacher-table-scroll');
 const actions=doc.createElement('div');actions.className='teacher-actions';grid.after(actions);actions.append($('inspectTeacherDraft'),$('saveTeacherDraft'));actions.after($('teacherDraftStatus'));
 $('loadTeacherDraft').textContent='Show Students';
 $('loadAssignments').textContent='Refresh';$('loadAssignments').title='Refresh assigned subjects';
 $('inspectTeacherDraft').textContent='Check All Marks';
 $('saveTeacherDraft').textContent='Save';$('saveTeacherDraft').title='Save complete assigned subject';
 area.querySelector('h2').textContent='Student Marks';
 area.querySelector('p.warning').textContent='Ledger Save उपलब्ध नभए अङ्क Admin समीक्षाका लागि सुरक्षित हुन्छन्।';
 const warning=work.parentElement.querySelector(':scope > p.warning');
 if(warning)warning.remove();
 grid.classList.add('teacher-entry-grid');grid.tabIndex=0;grid.setAttribute('role','region');grid.setAttribute('aria-label','Student marks entry');
 work.before($('message'));
}

export function mountNativeTeacherAssignedClass({host,connection,member,isCurrent,navigate,authorization=Promise.resolve(true),destination}){
 const element=document.createElement('div');element.id='nativeTeacherAssignedClass';
 const root=element.attachShadow({mode:'open'});
 const style=document.createElement('style');style.textContent=STYLE;
 const main=document.createElement('main');main.innerHTML=VIEW_MARKUP;root.append(style,main);host.replaceChildren(element);
 arrangeTeacherMarksWorkspace(root);askForExam(root.getElementById('draftTerm'));
 // From the notice of missing marks: that class, term and subject stand chosen.
 const wantedTerm=destination?.searchParams.get('term'),wantedClass=destination?.searchParams.get('classId')??null;
 if(['1st','2nd','3rd','final'].includes(wantedTerm))root.getElementById('draftTerm').value=wantedTerm;
 main.classList.add('v46-exam');
 style.textContent+=' button#saveTeacherDraft:enabled{background:#1764b2;color:#fff;border-color:#1764b2} .teacher-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.teacher-filters label{min-width:0;margin:0}.teacher-filters select{display:block;width:100%;margin-top:4px}.teacher-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.teacher-secondary{margin:10px 0;border:1px solid #dbe5f0;padding:12px;border-radius:9px}.teacher-secondary summary{font-weight:650;color:#175eb5;cursor:pointer} main{font-size:14px} section{padding:10px;margin:8px 0;overflow:visible} h2{font-size:17px;margin:0 0 8px} p{margin:6px 0;line-height:1.45} .warning{padding:7px 9px;font-size:13px} #message,#teacherDraftStatus{font-size:13px} .teacher-secondary{padding:8px;margin:6px 0} .teacher-secondary>section{padding:5px;margin:5px 0} .teacher-secondary button{margin:4px 4px 4px 0} .teacher-actions button{flex:1;min-height:40px} .teacher-entry-grid{max-width:100%;overflow:auto;max-height:65vh;isolation:isolate;overscroll-behavior:contain} .teacher-entry-grid table{width:100%;border-collapse:separate;border-spacing:0} .teacher-entry-grid th,.teacher-entry-grid td{padding:6px 5px;min-width:60px;white-space:normal;overflow-wrap:normal;text-align:center;font-size:13px} .teacher-entry-grid th{z-index:2;background:#eaf2fc} .teacher-entry-grid th:first-child,.teacher-entry-grid td:first-child{position:sticky;left:0;min-width:112px;width:112px;max-width:145px;text-align:left;overflow-wrap:anywhere;background:#fff;z-index:1;box-shadow:1px 0 #dbe5f0} .teacher-entry-grid th:first-child{z-index:3;background:#eaf2fc} .teacher-entry-grid th:nth-child(2),.teacher-entry-grid td:nth-child(2){min-width:45px} .teacher-entry-grid input[type=number]{width:68px;max-width:100%;font-size:16px;padding:6px 4px;min-height:36px} .teacher-entry-grid input[type=checkbox]{width:19px;height:19px} .teacher-entry-grid output{display:block;font-weight:700;color:#195d96;background:#edf4fc;border-radius:5px;padding:8px 2px;min-width:46px} .teacher-entry-grid:has(tbody:empty){display:none} .teacher-entry-grid:has(tbody:empty)+.teacher-actions{display:none} @media(max-width:560px){.teacher-filters{grid-template-columns:1fr 1fr;gap:6px}.teacher-filters label:last-child{grid-column:1/-1}.teacher-filters select{font-size:16px;padding:7px}.teacher-actions button{width:auto}}';
 style.textContent+=examScreen+`#work{min-width:0} .marks-filters label[hidden]{display:none!important} #loadAssignments{margin:8px 0;min-height:44px} .compact-marks-grid{padding:0;border:0;margin:8px 0;overflow:visible} .marks-entry-mode button[aria-pressed=true]{background:#1764b2;color:white} .marks-grid-tools button{min-height:44px} .marks-grid-import{position:relative;display:flex;align-items:center;justify-content:center;min-height:44px;background:#edf3fb;color:#31516f;border-radius:8px;padding:4px 8px;font-weight:650;font-size:13px;box-sizing:border-box;overflow:hidden} .marks-grid-import input{position:absolute;inset:0;opacity:0;width:100%;height:100%;cursor:pointer} .marks-grid-import:has(input:disabled){opacity:.5} .marks-student-search input{width:100%;font-size:16px} #v46GridBody .tablewrap{overflow:auto;max-width:100%;max-height:65vh;isolation:isolate} #v46GridBody table{border-collapse:separate;border-spacing:0;min-width:max-content} #v46GridBody th,#v46GridBody td{padding:6px;border:1px solid #e4ebf4;font-size:13px;white-space:nowrap} #v46GridBody th{background:#edf4ff} #v46GridBody input[type=number]{font-size:16px} #v46GridBody .iemis-subject-picker label{display:inline-flex;align-items:center;font-size:13px} #v46GridBody tbody td:nth-child(3),#v46GridBody thead tr:first-child th:nth-child(3){position:sticky;left:0;background:#f5f9ff;z-index:1} #v46GridBody thead tr:first-child th:nth-child(3){z-index:3} #v46GridStatus{font-size:13px} .marks-grid-footer{margin:8px 0} #v46GridSave{min-height:44px} @media(max-width:700px){.marks-filters select{font-size:16px} .marks-grid-tools>button{font-size:13px}}`;
 style.textContent+=compactMarkGridStyle;
 let disposed=false,dispose=null,entryController=null,gridController=null;
 root.getElementById('message').textContent='Loading…';
 root.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');
  if(!link||!isCurrent())return;
  event.preventDefault();
  const href=link.getAttribute('href');
  if(href.startsWith('#')){root.getElementById(href.slice(1))?.scrollIntoView({block:'start'});return;}
  const url=new URL(link.href);url.searchParams.set('schoolId',member.schoolId);navigate(url);
 });
 const controller=import('./teacher-assigned-class-console.mjs');
 void Promise.all([authorization,controller]).then(([allowed,{mountTeacherAssignedClass}])=>{
  if(disposed||!isCurrent()||allowed!==true)return;
  entryController=dispose=mountTeacherAssignedClass({root,connection,requestedSchool:member.schoolId,expectedRole:member.role,isCurrent,initialClass:wantedClass});
  gridController=mountTeacherV46Grid({root,connection,member,isCurrent,entryController,initialSubject:destination?.searchParams.get('subjectId')??null});
  const prior=dispose;dispose=()=>{gridController?.();prior?.()};
  if(destination?.hash){const scroll=()=>{if(!disposed&&isCurrent()&&!root.getElementById('work').hidden){root.getElementById(destination.hash.slice(1))?.scrollIntoView({block:'start'});observer.disconnect();}};const observer=new MutationObserver(scroll);observer.observe(root.getElementById('work'),{attributes:true,attributeFilter:['hidden']});const original=dispose;dispose=()=>{observer.disconnect();original?.()};scroll();}
 }).catch(()=>{
  if(!disposed&&isCurrent())root.getElementById('message').textContent='कार्यक्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।';
 });
 const close=()=>{disposed=true;dispose?.();element.remove();};
 close.mayLeave=()=>!isCurrent()||mayLeaveMarksWorkspace({controllers:[entryController,gridController],confirmDiscard:()=>window.confirm('असुरक्षित अङ्क हटाएर अर्को कार्यक्षेत्र खोल्ने?'),onBusy:()=>{root.getElementById('message').textContent='अङ्कको कारोबार पूरा भएपछि अर्को कार्यक्षेत्र खोल्नुहोस्।'}});
 return close;
}
