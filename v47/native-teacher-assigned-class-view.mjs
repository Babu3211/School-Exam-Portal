import {mayLeaveMarksWorkspace} from './marks-workspace-leave-guard.mjs';
export const VIEW_MARKUP="<p class=\"warning\">शिक्षकको परीक्षण कार्यक्षेत्र मात्र। सम्पूर्ण कक्षाको छुट्टै मस्यौदा बनाउन सक्रिय Teacher सदस्यता र विषयको जिम्मेवारी आवश्यक छ। यसबाट आधिकारिक अङ्क सुरक्षित वा ग्रेड तथा नतिजा प्रकाशित हुँदैनन्। हाजिरी जिम्मेवारीको विद्यार्थी सूची हेर्न मात्र मिल्छ।</p><section hidden inert aria-hidden=\"true\"><p>V47 को साझा लगइन प्रयोग हुन्छ। विद्यार्थी सूची देखाउनुअघि शिक्षकको सदस्यता र कक्षाको जिम्मेवारी प्रमाणित गरिन्छ।</p><button id=\"connect\">Connect</button><label>School IEMIS ID <input id=\"schoolId\" inputmode=\"numeric\"></label><label>Email <input id=\"email\" type=\"email\"></label><label>Password <input id=\"password\" type=\"password\"></label><button id=\"login\" disabled>Sign in as Teacher</button><button id=\"logout\" disabled>Sign out</button></section><section id=\"work\" hidden><label>Class <select id=\"classId\"><option>ECD</option><option>LKG</option><option>UKG</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option><option>8</option><option>9</option><option>10</option><option>11</option><option>12</option></select></label><label>Exam Term <select id=\"draftTerm\"><option value=\"weekly\">Weekly</option><option value=\"monthly\">Monthly</option><option value=\"1st\" selected>First Term</option><option value=\"2nd\">2nd Term</option><option value=\"3rd\">3rd Term</option><option value=\"final\">Final Term</option></select></label><label>Assigned subject <select id=\"subjectId\"><option value=\"\">Load assigned subjects first</option></select></label><button id=\"loadAssignments\">Load my configured subjects</button><button id=\"load\">Verify assignment and load class roster</button><button id=\"loadAttendance\" disabled>Verify attendance duty and load class roster</button><p id=\"count\"></p><div class=\"mobile-table-scroll\" tabindex=\"0\" role=\"region\" aria-label=\"Class roster\"><table><thead><tr><th>Student</th><th>Class</th><th>Student ID</th></tr></thead><tbody id=\"students\"></tbody></table></div></section><section id=\"teacherDraftArea\" hidden>\n<h2>Assigned Subject — Class Marks Draft</h2>\n<p class=\"warning\">यो शिक्षकको निजी तथा अनाधिकारिक मस्यौदा हो। छानिएको Examination Settings अनुसार सबै भर्ना भएका विद्यार्थीका अङ्क पूरा हुनुपर्छ। आधिकारिक अङ्क, ग्रेड तालिका, ग्रेड सिट वा नतिजा प्रकाशित हुँदैनन्। लगइन, जिम्मेवारी वा सुरक्षित संस्करण परिवर्तन भए पुनः लोड गर्नुहोस्।</p>\n\n<section><h3>Saved V46 Marks (Read-only)</h3><p>V46 बाट सारिएका मूल अङ्क र परीक्षा ID हेर्नुहोस्। मस्यौदामा स्वतः प्रतिलिपि हुँदैन।</p><button type=\"button\" id=\"loadLegacyMarks\" disabled>View Migrated Marks</button><p id=\"legacyMarkStatus\" role=\"status\"></p><div class=\"teacher-table-scroll\"><table><thead><tr><th>Student</th><th>Student ID</th><th>Original Exam ID</th><th>Absent</th><th>Original Components</th><th>Saved Total</th></tr></thead><tbody id=\"legacyMarkRows\"></tbody></table></div></section><button type=\"button\" id=\"loadTeacherDraft\" disabled>Load Complete Class Draft</button>\n<p>विद्यालयले तोकेको पूर्णाङ्कसहितको Excel Sample डाउनलोड गरी सबै विद्यार्थीका अङ्क भर्नुहोस्। Import ले स्थानीय फाराम मात्र भर्छ।</p><button type=\"button\" id=\"teacherExcelSample\" disabled>Download Excel Sample (.xlsx)</button><label>Import Excel (.xlsx) <input id=\"teacherExcelFile\" type=\"file\" accept=\".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\" disabled></label><button type=\"button\" id=\"teacherExcelImport\" disabled>Fill Marks from Excel</button>\n<button type=\"button\" id=\"inspectTeacherDraft\" disabled>Validate All Student Marks</button>\n<button type=\"button\" id=\"saveTeacherDraft\" disabled>Save Verified Teacher Draft</button>\n<p id=\"teacherDraftStatus\" role=\"status\" aria-live=\"polite\"></p>\n<div class=\"teacher-table-scroll\"><table><thead><tr id=\"teacherDraftHeader\"></tr></thead><tbody id=\"teacherDraftRows\"></tbody></table></div>\n</section><p id=\"message\" role=\"status\" aria-live=\"polite\">छुट्टै V47 Firebase परियोजनामा जडान गर्नुहोस्।</p>";
const STYLE=":host{font:15px system-ui,sans-serif;background:#f3f7fb;color:#193550;margin:0}main{max-width:100%;margin:0;padding:0;min-width:0}section{background:white;border:1px solid #d8e5f1;border-radius:12px;padding:18px;margin:14px 0}label{display:block;margin:10px 0}input,select,textarea,button{font:inherit;padding:9px;max-width:100%;box-sizing:border-box}button{background:#1764b2;color:white;border:0;border-radius:6px}button:disabled{opacity:.5}.warning{background:#fff0d0;padding:12px;border-radius:8px}table{border-collapse:collapse;width:100%}.teacher-table-scroll{overflow-x:auto;max-height:560px;overflow-y:auto}.teacher-table-scroll th{position:sticky;top:0;background:#f1f6fc}.teacher-table-scroll input[type=number]{width:94px}.teacher-table-scroll td{min-width:90px}th,td{padding:9px;border-bottom:1px solid #ddd;text-align:left}\n/* Save action color only; disabled controls retain their original appearance. */\nbutton#saveTeacherDraft:enabled{background:#e9f2fc;color:#195d96;border-color:#b8cde1}\n :host{display:block;min-width:0} [hidden]{display:none!important} section{overflow-x:auto} p{overflow-wrap:anywhere} .mobile-table-scroll{max-width:100%;overflow:auto} button[id^=save]:enabled{background:#2563eb;color:#fff}";

export function arrangeTeacherMarksWorkspace(root){
 const $=id=>root.getElementById(id),work=$('work'),area=$('teacherDraftArea'),doc=work.ownerDocument;
 const details=(title,nodes)=>{const d=doc.createElement('details'),summary=doc.createElement('summary');summary.textContent=title;d.className='teacher-secondary';d.append(summary,...nodes);return d};
 const filters=doc.createElement('div');filters.className='teacher-filters';work.prepend(filters);
 for(const id of ['classId','draftTerm','subjectId'])filters.append($(id).closest('label'));
 const roster=$('students').closest('.mobile-table-scroll');
 work.append(details('Class roster / attendance duty',[$('load'),$('loadAttendance'),$('count'),roster]));
 const historical=$('loadLegacyMarks').closest('section');
 const history=details('Saved V46 Marks (Read-only)',[historical]);area.append(history);
 const tools=details('Excel Import / Export',[$('teacherExcelSample'),$('teacherExcelFile').closest('label'),$('teacherExcelImport')]);area.append(tools);
 const grid=$('teacherDraftRows').closest('.teacher-table-scroll');
 const actions=doc.createElement('div');actions.className='teacher-actions';grid.after(actions);actions.append($('inspectTeacherDraft'),$('saveTeacherDraft'));actions.after($('teacherDraftStatus'));
 $('loadTeacherDraft').textContent='Show Students';
 $('loadAssignments').textContent='Refresh Subjects';
 $('inspectTeacherDraft').textContent='Check All Marks';
 $('saveTeacherDraft').textContent='Save';$('saveTeacherDraft').title='Save complete assigned subject draft (not published)';
 area.querySelector('h2').textContent='Student Marks — Marks Entry';
 area.querySelector('p.warning').textContent='सबै विद्यार्थीको अङ्क भरेर जाँच्नुहोस्। Draft सुरक्षित हुन्छ; आधिकारिक नतिजा प्रकाशित हुँदैन।';
 const warning=work.parentElement.querySelector(':scope > p.warning');
 if(warning)warning.textContent='तोकिएको कक्षा र विषयमा मात्र अङ्क भर्न मिल्छ। आधिकारिक प्रकाशन बन्द छ।';
 work.before($('message'));
}

export function mountNativeTeacherAssignedClass({host,connection,member,isCurrent,navigate,authorization=Promise.resolve(true),destination}){
 const element=document.createElement('div');element.id='nativeTeacherAssignedClass';
 const root=element.attachShadow({mode:'open'});
 const style=document.createElement('style');style.textContent=STYLE;
 const main=document.createElement('main');main.innerHTML=VIEW_MARKUP;root.append(style,main);host.replaceChildren(element);
 arrangeTeacherMarksWorkspace(root);
 style.textContent+=' button#saveTeacherDraft:enabled{background:#1764b2;color:#fff;border-color:#1764b2} .teacher-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.teacher-filters label{min-width:0;margin:0}.teacher-filters select{display:block;width:100%;margin-top:4px}.teacher-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.teacher-secondary{margin:10px 0;border:1px solid #dbe5f0;padding:12px;border-radius:9px}.teacher-secondary summary{font-weight:650;color:#175eb5;cursor:pointer} @media(max-width:560px){.teacher-filters{grid-template-columns:1fr}.teacher-actions button{width:100%}}';
 let disposed=false,dispose=null,entryController=null,gridController=null;
 root.getElementById('message').textContent='विद्यालयको अनुमति जाँचिँदैछ…';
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
  entryController=dispose=mountTeacherAssignedClass({root,connection,requestedSchool:member.schoolId,expectedRole:member.role,isCurrent});
  if(destination?.hash){const scroll=()=>{if(!disposed&&isCurrent()&&!root.getElementById('work').hidden){root.getElementById(destination.hash.slice(1))?.scrollIntoView({block:'start'});observer.disconnect();}};const observer=new MutationObserver(scroll);observer.observe(root.getElementById('work'),{attributes:true,attributeFilter:['hidden']});const original=dispose;dispose=()=>{observer.disconnect();original?.()};scroll();}
 }).catch(()=>{
  if(!disposed&&isCurrent())root.getElementById('message').textContent='कार्यक्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।';
 });
 const close=()=>{disposed=true;dispose?.();element.remove();};
 close.mayLeave=()=>!isCurrent()||mayLeaveMarksWorkspace({controllers:[entryController,gridController],confirmDiscard:()=>window.confirm('असुरक्षित अङ्क हटाएर अर्को कार्यक्षेत्र खोल्ने?'),onBusy:()=>{root.getElementById('message').textContent='अङ्कको कारोबार पूरा भएपछि अर्को कार्यक्षेत्र खोल्नुहोस्।'}});
 return close;
}
