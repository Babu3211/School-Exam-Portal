import {compactMarkGridStyle} from './compact-mark-grid-style.mjs';
import {examScreen} from './v46-exam-screen.mjs';
import {mayLeaveMarksWorkspace} from './marks-workspace-leave-guard.mjs';
import {mountV46GridWorkspace} from './v46-grid-workspace.mjs';
export const VIEW_MARKUP="<p><a href=\"./exams.html\">Exam Management</a></p><p><a href=\"./subjects.html\">Set up subjects</a> · <a href=\"./assignments.html\">Assign subjects to students</a> · <a href=\"#classSaveArea\">All subjects including Computer: configured component marks</a></p><p class=\"warn\">परीक्षणका लागि मात्र। व्यक्तिगत अङ्क सुरक्षित गर्ने र सबै आधिकारिक Save/Publish सुविधा बन्द छन्। School Admin ले प्रमाणीकरणपछि सम्पूर्ण कक्षाका बढीमा १,५०० विद्यार्थीको छुट्टै मस्यौदा सुरक्षित गर्न सक्छन्। मस्यौदा आधिकारिक अङ्क, CDC/IEMIS नतिजा, ग्रेड तालिका वा ग्रेड सिट होइन। यस पेजबाट आधिकारिक अङ्क लेखिँदैन। यी प्रमाणित CDC/IEMIS नतिजा होइनन्। यस प्रारम्भिक अङ्क मस्यौदाबाट बहुशीर्षक विषय, GPA, NG र ग्रेड सिटको आधिकारिक प्रयोग अझै स्वीकृत छैन।</p><section hidden inert aria-hidden=\"true\"><p>V47 को साझा विद्यालय लगइन प्रयोग हुन्छ। यो परीक्षण पेज खोल्नुअघि विद्यालयको सदस्यता प्रमाणित गरिन्छ। Teacher र Viewer ले सन्दर्भ विवरण हेर्न मिल्छ तर अङ्क सम्पादन वा अप्रकाशित मस्यौदा हेर्न मिल्दैन।</p><button id=\"connect\">Connect</button><label>School ID <input id=\"schoolId\" placeholder=\"IEMIS number (5–20 digits)\"></label><label>Email <input id=\"email\" type=\"email\"></label><label>Password <input id=\"password\" type=\"password\"></label><button id=\"login\" disabled>Sign in</button><button id=\"logout\" disabled>Sign out</button></section><section id=\"work\" hidden><h2 id=\"heading\">Raw mark</h2><p id=\"readOnlyNotice\" class=\"warn\" lang=\"ne\" hidden>यो खाता Read-only हो। तपाईंले कुनै अंक भर्न, परिवर्तन गर्न, Draft सुरक्षित गर्न वा नतिजा प्रकाशित गर्न सक्नुहुन्न। स्वीकृत Raw Marks हेर्न छुट्टै Marks Preview पृष्ठ खोल्नुहोस्।</p><p id=\"readOnlyNav\" hidden><a id=\"rawMarksPreviewLink\" href=\"./marks-preview.html\">Open Read-only Marks Preview</a> · <a href=\"./grade-ledger.html\">Grade Ledger Preview</a> · <a href=\"./grade-sheet.html\">Grade Sheet Preview</a></p><label>Class <select id=\"schoolClass\"><option>ECD</option><option>LKG</option><option>UKG</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option><option>8</option><option>9</option><option>10</option><option>11</option><option>12</option></select></label><label>Term <select id=\"term\"><option value=\"1st\">First Term</option><option value=\"2nd\">Second Term</option><option value=\"final\">Final Term</option><optgroup label=\"Additional / historical terms\"><option value=\"3rd\">Third Term</option><option value=\"weekly\">Weekly</option><option value=\"monthly\">Monthly</option></optgroup></select></label><label>Student <select id=\"studentId\"></select></label><button id=\"loadStudents\">Load students in class</button><label>Subject <select id=\"subjectId\"></select></label><button id=\"loadSubjects\">Load configured subjects</button><button id=\"loadSetupSubjects\" type=\"button\" hidden>Load registered subjects for Settings</button><p id=\"subjectScopeNotice\" role=\"status\"></p><label>Theory marks (raw) <input id=\"theory\" type=\"number\" min=\"0\" step=\"any\"></label><label>Practical marks (raw) <input id=\"practical\" type=\"number\" min=\"0\" step=\"any\"></label><button id=\"save\" disabled>Individual Save disabled</button><p>यस परीक्षण पेजबाट आधिकारिक अङ्क सुरक्षित हुँदैन। छुट्टै सुरक्षित प्रकाशन सुविधा सक्षम गर्नुअघि विषयगत पूर्णाङ्क, ऐच्छिक विषयको नीति, CDC ग्रेड र IEMIS नतिजा प्रमाणित गर्नुपर्छ।</p><section id=\"iemisSchemaArea\"><h3>V46 IEMIS reference format (read-only; settings take precedence)</h3><p>यो V46 को पुरानो सन्दर्भ मात्र हो। मान्य अङ्क विद्यालयको विषयगत Examination Settings अनुसार हुनुपर्छ। Computer विषय ४/३६/१० मा मात्र सीमित छैन। यसबाट अङ्क सुरक्षित हुँदैन।</p><label>IEMIS Term <select id=\"iemisTerm\"><option value=\"first\">First</option><option value=\"second\">Second</option><option value=\"third\">Third</option><option value=\"annual\">Annual</option></select></label><label>Subject name <input id=\"iemisSubject\" placeholder=\"Computer Science / Mathematics\"></label><button id=\"inspectIemisSchema\" type=\"button\">Inspect V46 IEMIS format</button><p id=\"iemisSchemaStatus\" role=\"status\"></p><div class=\"mobile-table-scroll\" tabindex=\"0\" role=\"region\" aria-label=\"IEMIS schema\"><table><thead><tr><th>Component</th><th>Maximum</th></tr></thead><tbody id=\"iemisSchemaRows\"></tbody></table></div></section><section id=\"settingsCreateArea\"><h3>Subject / Assessment Settings (School Admin)</h3><p>Admin ले छानेको Class, Subject र Term मा राखेका पूर्णाङ्क नै Mark Entry, Teacher Draft र Excel ले पढ्छन्। कुनै पूर्वनिर्धारित २५, ५० वा १०० पूर्णाङ्क लागू हुँदैन। प्रत्येक शीर्षकमा विद्यालयले आवश्यक धनात्मक पूर्णाङ्क (दशमलवसहित) राख्न सक्छ। कक्षा १–५ को सिकाइ उपलब्धिमा भने पूर्णाङ्क = सङ्ख्या × ४ हुन्छ।</p><button id=\"readSavedSettings\" type=\"button\" disabled>Read Saved Settings</button><p id=\"savedSettingsSummary\" role=\"status\" aria-live=\"polite\"></p><p>छानिएको कक्षा, विषय र परीक्षा अवधिको एकपटक मात्र परिवर्तन गर्न नमिल्ने सेटिङ सिर्जना हुन्छ। पुरानो सेटिङमाथि नयाँ लेख्न मिल्दैन। सिर्जना गर्नुअघि अङ्कका शीर्षक र पूर्णाङ्क ध्यानपूर्वक जाँच्नुहोस्।</p><button id=\"loadLegacySettings\" type=\"button\" disabled>Load Saved V46 Settings into Form</button><p id=\"legacySettingsStatus\" role=\"status\" aria-live=\"polite\"></p><p id=\"legacyTermCoverage\" role=\"status\" aria-live=\"polite\"></p><button id=\"previewLaterTermSettings\" type=\"button\" disabled>Prepare Later Term from First Term</button><p id=\"laterTermSettingsNotice\" role=\"status\" aria-live=\"polite\">Second/Third/Final: पहिलो Term को सुरक्षित Settings बाट सम्पादनयोग्य नमुना मात्र। Final Theory को पूर्णाङ्क विद्यालयले पुष्टि गर्नुपर्छ।</p><p>Term स्थिति canonical Settings ID मा आधारित छ। खाली देखिएको Term पनि Create गर्दा पुनः जाँच हुन्छ।</p><p>पुरानो सुरक्षित शीर्षक र पूर्णाङ्क मात्र फाराममा ल्याइन्छ। Term, Final Theory र विषय पहिचान जाँच्नुहोस्; स्वतः Save हुँदैन।</p><div id=\"primarySettingsShortcut\" hidden><label>Learning Achievement Count <input id=\"primaryAchievementCount\" type=\"text\" inputmode=\"numeric\" maxlength=\"4\" placeholder=\"Number of achievements\" disabled></label><button type=\"button\" id=\"fillPrimarySettings\" disabled>Calculate Primary Full Marks</button><p>सिकाइ उपलब्धिको वास्तविक सङ्ख्या नेपाली वा अंग्रेजी अङ्कमा राख्नुहोस्। पूर्णाङ्क स्वतः सङ्ख्या × ४ हुन्छ। यो फाराममा मात्र भरिन्छ, Save हुँदैन।</p></div><div id=\"settingsComponentRows\" aria-label=\"Assessment components\"></div><button id=\"addSettingsComponent\" type=\"button\" disabled>Add Component</button><p class=\"settings-total\" id=\"settingsTotal\" aria-live=\"polite\">Total Full Marks: —</p><details><summary>Advanced component settings</summary><label>Components (one per line: key,name,fullMarks)<textarea id=\"newSettingsComponents\" rows=\"4\" placeholder=\"key,Component Name,Full Marks\"></textarea></label></details><fieldset id=\"additionalSettingsTerms\"><legend>Apply identical settings to additional terms (optional)</legend><p>माथि छानिएको Term अनिवार्य रूपमा समावेश हुन्छ। अरू Term को पूर्णाङ्क र शीर्षक उस्तै भए मात्र छान्नुहोस्। कुनै पनि छानिएको Settings पहिल्यै छ भने एकैपटक सबै सिर्जना रोकिन्छ।</p><label style=\"display:inline-block;margin-right:12px\"><input type=\"checkbox\" value=\"weekly\" disabled> Weekly</label><label style=\"display:inline-block;margin-right:12px\"><input type=\"checkbox\" value=\"monthly\" disabled> Monthly</label><label style=\"display:inline-block;margin-right:12px\"><input type=\"checkbox\" value=\"1st\" disabled> 1st</label><label style=\"display:inline-block;margin-right:12px\"><input type=\"checkbox\" value=\"2nd\" disabled> 2nd</label><label style=\"display:inline-block;margin-right:12px\"><input type=\"checkbox\" value=\"3rd\" disabled> 3rd</label><label style=\"display:inline-block;margin-right:12px\"><input type=\"checkbox\" value=\"final\" disabled> Final</label></fieldset><button id=\"createExamSettings\" disabled>Create new subject exam settings</button><p id=\"settingsCreateResult\" role=\"status\" aria-live=\"polite\"></p><h3>Review Class Term Settings</h3><p>First Term मा V46 का पुराना Settings; Second/Third/Final मा सुरक्षित First Term बाट समीक्षा नमुना। Final Theory सन्दर्भको सुझाव मात्र हो। वास्तविक पूर्णाङ्क मिल्ने बढीमा पाँच विषय छान्नुहोस्। फरक पूर्णाङ्क चाहिने विषय छुट्टै फाराममा सम्पादन गर्नुहोस्। पुराना वा अस्पष्ट अभिलेख परिवर्तन हुँदैनन्।</p><button id=\"previewLegacyClass\" type=\"button\" disabled>Review Class Settings</button><button id=\"createLegacyClass\" type=\"button\" disabled>Create selected subjects</button><p id=\"legacyClassStatus\" role=\"status\" aria-live=\"polite\"></p><div style=\"overflow:auto\"><table><thead><tr><th>Select</th><th>Subject</th><th>Status</th><th>Saved source / components</th></tr></thead><tbody id=\"legacyClassRows\"></tbody></table></div><h3>Class Examination Settings Audit</h3><p>छानिएको कक्षा र Term का विद्यालयले तोकेका शीर्षक र पूर्णाङ्क जाँच हुन्छन्। वैध फरक पूर्णाङ्क स्वीकार हुन्छन्। IEMIS ढाँचा जानकारीका लागि मात्र हो। कुनै सेटिङ परिवर्तन हुँदैन।</p><button id=\"auditEntrySettings\" type=\"button\" disabled>Check Class Settings</button><button id=\"exportEntrySettingsAudit\" type=\"button\" disabled>Export Settings Audit (.xlsx)</button><button id=\"exportAllTermSettingsAudit\" type=\"button\" disabled>All Four Terms (.xlsx)</button><p>चारवटै Term को Excel मा छुटेका, अवैध र विद्यालयले तोकेका वैध फरक सेटिङ छुट्टाछुट्टै देखिन्छन्। Weekly/Monthly र पुराना गैरमानक परीक्षा अभिलेख यसमा पर्दैनन्।</p><p id=\"auditEntrySettingsStatus\" role=\"status\"></p><div style=\"overflow:auto\"><table><thead><tr><th>Subject</th><th>Status</th><th>Optional V46 reference</th><th>Saved V47 settings</th></tr></thead><tbody id=\"auditEntrySettingsRows\"></tbody></table></div></section><section id=\"classSaveArea\"><h3>Full-class mark check (development)</h3><p>प्रमाणित कक्षाको विद्यार्थी सूची लोड गरी प्रत्येक विद्यार्थीका लागि विषयगत परीक्षा सेटिङअनुसार अङ्क प्रविष्टि गर्नुहोस्। अपूर्ण कक्षाको मस्यौदा सुरक्षित गर्न मिल्दैन। प्रमाणित School Admin ले सम्पूर्ण कक्षाको मस्यौदा मात्र सुरक्षित गर्न मिल्छ। छुट्टै सुरक्षित प्रकाशन प्रक्रिया प्रमाणित नभएसम्म सबै कक्षाको आधिकारिक Save/Publish बन्द छ। प्रविष्टिका क्रममा विद्यार्थी सूची परिवर्तन भए पुनः लोड गर्नुपर्छ। विद्यार्थी भर्ना परिवर्तनसहितका परीक्षण सफल नभएसम्म आधिकारिक प्रकाशन बन्द रहन्छ। यो CDC/IEMIS नतिजा होइन।</p><p>छानिएको विद्यालय, कक्षा, परीक्षा अवधि र विषयका Examination Settings स्वतः पहिचान हुन्छन्।</p><button id=\"loadClassMarks\" disabled>Load full class roster</button><button id=\"prefillAdminLegacy\" type=\"button\" disabled>Fill from Saved V46 Marks</button><p id=\"adminLegacyStatus\" role=\"status\" aria-live=\"polite\"></p><p id=\"classPasteHint\" lang=\"ne\">Excel बाट अंकका Cell मात्र Copy गर्नुहोस्। यहाँ पहिलो अंकको Cell मा क्लिक गरी Ctrl+V / Paste गर्दा एक वा धेरै विद्यार्थीका अंक एउटै तालिकामा भरिन्छन्। विषयको Examination Settings भन्दा बढी अंक वा गलत Cell भए पूरा Paste रोकिन्छ। यो Draft मात्र हो, Official Save होइन।</p><p id=\"classMarkCount\"></p><div style=\"overflow:auto\"><table><thead><tr id=\"classMarkHeader\"><th>Student</th></tr></thead><tbody id=\"classMarkRows\"></tbody></table></div><button id=\"inspectClassMarks\" disabled>Check all students (up to 1500)</button><p id=\"draftCheckResult\" role=\"status\" aria-live=\"polite\"></p><button id=\"downloadClassReview\" disabled hidden aria-hidden=\"true\">Internal JSON review</button><button id=\"downloadClassTemplateExcel\" disabled>Download class Excel sample (.xlsx)</button><label>Import class marks Excel (.xlsx) <input id=\"importClassExcelFile\" type=\"file\" accept=\".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet\" disabled></label><button id=\"importClassExcel\" disabled>Fill marks from Excel (review only)</button><button id=\"downloadClassReviewExcel\" disabled>Download class review Excel (.xlsx) (not saved)</button><label hidden>Internal review JSON <input id=\"reviewFile\" type=\"file\" accept=\".json,application/json\" disabled></label><button id=\"verifyClassReview\" disabled hidden aria-hidden=\"true\">Internal review verification</button><p id=\"reviewVerifyResult\" role=\"status\" aria-live=\"polite\"></p><button id=\"saveClassDraft\" disabled>Save Complete Class Draft (Not Published)</button><p id=\"classDraftStatus\" role=\"status\" aria-live=\"polite\">मस्यौदा सुरक्षित गर्न Examination Settings अनुसार पूर्ण अङ्क र प्रमाणित School Admin लगइन आवश्यक छ। मस्यौदा एक Firestore कारोबारमा सुरक्षित हुन्छ। त्यसपछि सुरक्षित संस्करण र सम्पूर्ण कक्षाको विद्यार्थी सूची पुनः जाँचिन्छ। अन्तिम प्रमाणीकरण असफल भए पुनः प्रयास गर्नुअघि कक्षा लोड गरी सुरक्षित संस्करण जाँच्नुहोस्। सुरक्षित भएको पुष्टि भइसकेको कारोबार स्वतः पूर्ववत् भयो भनेर नठान्नुहोस्।</p><button id=\"privateClassReview\" type=\"button\" disabled>Confirm Saved Draft Review</button><p id=\"privateClassReviewStatus\" role=\"status\" aria-live=\"polite\">सुरक्षित मस्यौदाको निजी समीक्षा मात्र हो। स्क्रिनमा सुरक्षित नभएका अङ्क समावेश हुँदैनन्। आधिकारिक नतिजा होइन।</p><button id=\"saveClassMarks\" disabled>Save/Publish unavailable — development</button><div><h3>Server publication review (development)</h3><p>स्क्रिनमा सुरक्षित नभएका अङ्क होइन, पछिल्लो सुरक्षित मस्यौदा समीक्षा गर्नुहोस्। प्रकाशनको तयारी नै प्रकाशन होइन। पूर्वनिर्धारित सर्भरमा अन्तिम प्रकाशन बन्द छ। सोझै प्रारम्भिक अङ्क लेख्ने विकल्प छैन।</p><button id=\"serverReviewMarks\" type=\"button\" disabled>Review saved class draft on server</button><p id=\"serverPublicationStatus\" role=\"status\" aria-live=\"polite\"></p></div></section></section><section><p id=\"message\" role=\"status\" aria-live=\"polite\">V47 मा जडान हुन बाँकी छ।</p></section>";
const STYLE=":host{font:15px system-ui,sans-serif;background:#f3f7fb;color:#18344d;margin:0}main{max-width:100%;margin:0;padding:0;min-width:0}section{background:white;border:1px solid #dbe5f0;border-radius:12px;padding:18px;margin:12px 0}label{display:block;margin:10px 0}input,select,textarea,button{font:inherit;padding:9px;border:1px solid #b9c9d9;border-radius:7px;max-width:100%;box-sizing:border-box}button{background:#1764b2;color:white;cursor:pointer}button:disabled{opacity:.5}.warn{background:#fff0d0;padding:12px;border-radius:8px}\n#settingsComponentRows{display:grid;gap:8px}.settings-component-row{display:grid;grid-template-columns:minmax(0,1fr) minmax(80px,110px) auto;gap:8px;align-items:end}.settings-component-row label{margin:0;min-width:0;font-size:12px}.settings-component-row input{display:block;width:100%;margin-top:4px}.settings-component-row button{min-height:40px;padding:8px}.settings-total{font-weight:750;color:#1752ba;background:#edf4ff;padding:12px;border-radius:8px;margin:12px 0}@media(max-width:360px){.settings-component-row{grid-template-columns:minmax(0,1fr) 80px auto;gap:4px}.settings-component-row button{padding:6px}}/* Save action color only; disabled controls retain their original appearance. */\nbutton#saveClassDraft:enabled,button#saveClassMarks:enabled{background:#e9f2fc;color:#195d96;border-color:#b8cde1}\n :host{display:block;min-width:0} [hidden]{display:none!important} section{overflow-x:auto} p{overflow-wrap:anywhere} .mobile-table-scroll{max-width:100%;overflow:auto} button[id^=save]:enabled{background:#2563eb;color:#fff}";

// Daily entry keeps the existing authorization, validation and revision-checked
// save handlers. Move the original nodes; never clone IDs or enable controls.
export function arrangeNativeMarksWorkspace(root,{settingsMode=false,admin=false}={}){
 const $=id=>root.getElementById(id),work=$('work'),doc=work.ownerDocument;
 const label=id=>$(id).closest('label');
 const group=(title,nodes,open=false)=>{
  const details=doc.createElement('details'),summary=doc.createElement('summary');
  summary.textContent=title;details.open=open;details.className='marks-secondary';
  details.append(summary,...nodes.filter(Boolean));return details;
 };
 const rawNotice=$('save').nextElementSibling;
 const raw=group('Individual marks / reference only',[label('studentId'),$('loadStudents'),label('theory'),label('practical'),$('save'),rawNotice,$('iemisSchemaArea')]);
 const settings=$('settingsCreateArea'),entry=$('classSaveArea');
 const inactive=doc.createElement('div');inactive.id='inactiveAcademicControls';inactive.hidden=true;inactive.inert=true;work.append(inactive);
 const title=doc.createElement('h2');title.id='academicWorkspaceTitle';title.textContent=settingsMode?'Assessment Settings':'Marks Entry';work.prepend(title);
 $('heading').hidden=true;
 const toolbar=doc.createElement('div');toolbar.className='marks-filters';
 toolbar.append(label('schoolClass'),label('term'),label('subjectId'));
 const actions=doc.createElement('div');actions.className='marks-actions';
 // Attach the toolbar before moving controls so scoped IDs remain addressable.
 $('readOnlyNav').after(toolbar,actions);
 actions.append($('loadSubjects'),$('loadSetupSubjects'),$('loadClassMarks'));
 const hint=doc.createElement('p');hint.className='marks-hint';
 hint.textContent=settingsMode?'कक्षा, Term र विषय छान्नुहोस्। Settings जाँच वा सिर्जना गर्नुहोस्।':'कक्षा र Term छान्नुहोस्। Show Students थिच्नुहोस्।';
 $('loadSubjects').textContent='Load Subjects';
 $('loadSetupSubjects').textContent='Load Subjects';
 $('createExamSettings').title='Create new subject exam settings (cannot overwrite)';
 $('createExamSettings').setAttribute('aria-label','Create new subject exam settings (cannot overwrite)');
 $('createExamSettings').textContent='Save';
 $('loadClassMarks').textContent='Show Students';
 $('inspectClassMarks').textContent='Check All Marks';
 $('saveClassDraft').textContent='Save';$('saveClassDraft').title='Save complete subject draft (not published)';
 entry.querySelector('h3').textContent='Student Marks — Marks Entry';
 const saveRow=doc.createElement('div');saveRow.className='marks-actions';
 $('draftCheckResult').before(saveRow);saveRow.append($('inspectClassMarks'),$('saveClassDraft'));
 saveRow.after($('draftCheckResult'),$('classDraftStatus'));
 const extras=doc.createElement('div');extras.className='marks-actions marks-excel';
 extras.append($('prefillAdminLegacy'),$('adminLegacyStatus'),$('downloadClassTemplateExcel'),$('importClassExcelFile').closest('label'),$('importClassExcel'),$('downloadClassReviewExcel'));
 entry.append(extras);
 if(settingsMode){
  const tools=group('Saved / Previous Term Settings',[]);
  const startTools=$('readSavedSettings'),endTools=$('laterTermSettingsNotice');
  startTools.before(tools);
  for(let node=startTools;node;){const next=node.nextSibling;tools.append(node);if(node===endTools)break;node=next;}
  // Keep optional bulk creation reachable without crowding the daily form.
  const additional=$('additionalSettingsTerms');
  const bulk=group('Apply to additional terms (optional)',[]);additional.before(bulk);bulk.append(additional);
  const advanced=group('Review / Audit',[]);
  const headings=[...settings.querySelectorAll('h3')];
  const start=headings.find(h=>h.textContent==='Review Class Term Settings');
  if(start){let node=start;while(node){const next=node.nextSibling;advanced.append(node);node=next;}settings.append(advanced);}
 }
 const review=group('Advanced review / publication status',[$('privateClassReview'),$('privateClassReviewStatus'),$('saveClassMarks'),$('serverReviewMarks').parentElement]);
 entry.append(review);
 actions.after($('subjectScopeNotice'),hint);
 if(!settingsMode)settings.querySelector('h3').after($('loadSetupSubjects'));
 if(settingsMode)entry.prepend($('loadClassMarks'));
 const message=$('message');message.parentElement.classList.add('marks-status-panel');work.before(message.parentElement);
 const topWarning=work.parentElement.querySelector(':scope > p.warn');
 if(topWarning){topWarning.classList.add('marks-publication-notice');topWarning.textContent=admin&&!settingsMode?'Draft Save मात्र। आधिकारिक प्रकाशन बन्द छ।':admin?'अङ्क पूर्ण विषयगत Draft मा सुरक्षित गर्न मिल्छ। आधिकारिक नतिजा प्रकाशन बन्द छ।':'हेर्न मात्र मिल्ने खाता। अङ्क परिवर्तन वा प्रकाशन गर्न मिल्दैन।';}
 const intro=entry.querySelector('h3 + p');if(intro)intro.textContent='Examination Settings अनुसार सबै विद्यार्थीको अङ्क राख्नुहोस्। अपूर्ण विषय सुरक्षित हुँदैन।';
 if(admin){
  if(settingsMode){hint.after(settings);inactive.append(entry,raw,$('loadSubjects'));}
  else{hint.after(entry);inactive.append(settings,raw);}
 }else{hint.hidden=true;actions.hidden=true;inactive.append(settings,entry,raw);}
 // Keep existing controller IDs mounted, but never expose a second workspace here.
 for(const p of work.parentElement.querySelectorAll(':scope > p'))if(p.querySelector('a[href]'))p.hidden=true;
 $('schoolClass').value='1';$('term').value='1st';
}

// Match V46's choice between all-subject IEMIS grid and individual subject entry.
function arrangeNativeEntryMode(root){
 const $=id=>root.getElementById(id),doc=$('work').ownerDocument;
 const grid=$('v46GridLoad').closest('section'),entry=$('classSaveArea');
 const mode=doc.createElement('div');mode.className='marks-entry-mode';mode.setAttribute('role','group');mode.setAttribute('aria-label','Marks entry mode');
 const all=doc.createElement('button'),one=doc.createElement('button');
 all.type=one.type='button';all.id='v46AllSubjectsMode';one.id='v46SingleSubjectMode';
 all.textContent='All Subjects';all.title='All Subjects (IEMIS Grid)';all.setAttribute('aria-label','All Subjects (IEMIS Grid)');one.textContent='Single Subject';
 mode.append(all,one);let gridPreferred=true;
 const single=doc.createElement('div');single.id='nativeSubjectEntryMode';
 entry.before(single);single.append(entry);
 grid.before(mode);
 // V46 screenshot: choose entry mode above the two-column class/term filters.
 root.querySelector('.marks-filters').before(mode);
 const subject=$('subjectId').closest('label'),actions=$('loadClassMarks').parentElement;
 const show=()=>{
  const eligible=/^(?:[1-9]|10)$/.test($('schoolClass').value)&&['1st','2nd','3rd','final'].includes($('term').value);
  all.disabled=!eligible;
  const useGrid=eligible&&gridPreferred;
  all.setAttribute('aria-pressed',String(useGrid));one.setAttribute('aria-pressed',String(!useGrid));
  grid.hidden=!useGrid;single.hidden=useGrid;subject.hidden=useGrid;actions.hidden=useGrid;$('subjectScopeNotice').hidden=useGrid;
 };
 const change=()=>show();
 const selectAll=()=>{if(!all.disabled){gridPreferred=true;show();}};
 const selectOne=()=>{gridPreferred=false;show();};
 all.addEventListener('click',selectAll);one.addEventListener('click',selectOne);
 for(const id of ['schoolClass','term'])$(id).addEventListener('change',change);
 // The dashboard already supplies the page title; retain the inner headings for assistive technology.
 $('work').classList.add('compact-marks-workspace');
 const title=grid.querySelector('h3');if(title){title.textContent='Mark Entry';title.classList.add('marks-panel-title','marks-visually-hidden');}
 grid.classList.add('compact-marks-grid');
 const intro=title?.nextElementSibling;if(intro?.tagName==='P'){intro.textContent='एक पटकमा एउटा पूरा विषयको Draft सुरक्षित गर्नुहोस्।';intro.classList.add('marks-visually-hidden');}
 if(title)mode.before(title);
 // Retain a single title and the existing draft restriction in both modes.
 if(intro?.tagName==='P')intro.classList.add('marks-visually-hidden');
 const excelRow=$('v46GridSample').parentElement;
 excelRow.classList.add('marks-grid-tools');
 const importInput=$('v46GridFile'),importLabel=importInput.closest('label');importLabel.classList.add('marks-grid-import');importInput.setAttribute('aria-label','Import Excel');
 const load=$('v46GridLoad'),search=$('v46GridSearch').closest('label');search.firstChild.textContent='Search ';
 excelRow.prepend(load);excelRow.after(search);search.classList.add('marks-student-search');
 $('v46GridSearch').placeholder='Name or roll number';
 const footer=doc.createElement('div');footer.className='marks-actions marks-grid-footer';
 $('v46GridSave').before(footer);footer.append($('v46GridSave'),$('v46GridReview'));
 const saved=$('v46GridSavedSubjects');saved.classList.add('compact-saved-drafts');
 saved.querySelector('p').textContent='सुरक्षित विषय छान्नुहोस्। आधिकारिक नतिजा होइन।';
 $('v46GridLoad').textContent='Show Students';
 const excel=$('v46GridSample').parentElement;
 excel.classList.add('marks-excel');
 $('v46GridSample').textContent='Sample Excel';
 $('v46GridExport').textContent='Export Excel';
 $('v46GridSave').textContent='Save';$('v46GridSave').title='Save one complete subject draft (not published)';
 show();
 return ()=>{all.removeEventListener('click',selectAll);one.removeEventListener('click',selectOne);for(const id of ['schoolClass','term'])$(id).removeEventListener('change',change)};
}

export function mountNativeMarksEntry({host,connection,member,isCurrent,navigate,authorization=Promise.resolve(true),destination}){
 const element=document.createElement('div');element.id='nativeMarksEntry';
 const root=element.attachShadow({mode:'open'});
 const style=document.createElement('style');style.textContent=STYLE;
 const main=document.createElement('main');main.innerHTML=VIEW_MARKUP;root.append(style,main);host.replaceChildren(element);
 const settingsMode=destination?.hash==='#settingsCreateArea';
 arrangeNativeMarksWorkspace(root,{settingsMode,admin:member.role==='school_admin'});
 style.textContent+=' #v46GridBody .tablewrap{overflow:auto;max-width:100%;max-height:560px} #v46GridBody table{border-collapse:collapse;min-width:max-content} #v46GridBody th,#v46GridBody td{padding:7px;border:1px solid #dbe5f0;white-space:nowrap} #v46GridBody th{background:#edf4ff} #v46GridBody .iemis-subject-picker label{display:inline-flex;align-items:center} button#saveClassDraft:enabled,button#v46GridSave:enabled{background:#1764b2;color:#fff;border-color:#1764b2} .marks-filters{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.marks-filters label{min-width:0;margin:0}.marks-filters select{display:block;width:100%;margin-top:4px}.marks-actions{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.marks-secondary{margin:12px 0;border:1px solid #dbe5f0;padding:12px;border-radius:9px}.marks-secondary summary{color:#175eb5;font-weight:650;cursor:pointer}.marks-hint{font-size:13px;color:#244c72;margin:6px 0}.marks-entry-mode{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.marks-entry-mode button{flex:0 1 auto;min-height:44px;font-weight:650;background:#fff;color:#175e9e;border-color:#a7bed6}.marks-entry-mode button[aria-pressed=true]{background:#175e9e;color:white}.marks-entry-mode button:disabled{opacity:.5}.marks-filters:has(label[hidden]){grid-template-columns:repeat(2,minmax(0,1fr))}.marks-filters label[hidden]{display:none!important}.marks-secondary{padding:9px 10px;margin:8px 0}.marks-excel{margin:8px 0;align-items:center}.marks-excel>label{flex:0 1 auto;margin:0;min-width:0}.marks-excel input[type=file]{display:block;max-width:100%}.marks-excel>button{flex:0 1 auto;width:auto}.marks-secondary summary{padding:5px 0}.marks-actions button,#v46GridLoad,#v46GridSave{min-height:42px} @media(max-width:560px){.marks-filters{grid-template-columns:repeat(2,minmax(0,1fr))}.marks-filters label:last-child{grid-column:1/-1}#v46GridLoad{width:auto}.marks-entry-mode{margin:8px 0}}';
 style.textContent+=`@media screen{
 .compact-marks-workspace{padding:12px;margin:8px 0}
 .compact-marks-workspace #academicWorkspaceTitle,.marks-visually-hidden{position:absolute!important;width:1px!important;height:1px!important;padding:0!important;margin:-1px!important;overflow:hidden!important;clip-path:inset(50%);white-space:nowrap!important;border:0!important}
 .compact-marks-workspace .marks-filters{grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 14px;justify-content:start}
 .compact-marks-workspace .marks-filters:has(label[hidden]){grid-template-columns:repeat(2,minmax(0,1fr))}
 .compact-marks-workspace .marks-hint{display:none}
 .compact-marks-workspace .marks-entry-mode{margin:8px 0 10px}
 .compact-marks-grid{padding:0;margin:8px 0;border:0;overflow:visible}
 .compact-marks-workspace .marks-panel-title{font-size:16px;margin:0 0 6px}
 .compact-marks-workspace #classSaveArea>h3{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
 .compact-marks-workspace .marks-entry-mode{gap:8px}
 .compact-marks-workspace .marks-filters label{font-size:13px;font-weight:600}
 .compact-marks-workspace .marks-filters select{min-height:44px}
 .compact-marks-grid>p{font-size:13px;margin:6px 0;line-height:1.45}
 .marks-grid-tools{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin:8px 0}
 .marks-grid-tools>label{display:flex;flex-wrap:wrap;align-items:center;gap:6px;font-size:13px;font-weight:600}
 .marks-grid-tools>button,.marks-entry-mode>button,.marks-grid-footer>button{font-weight:650}
 .marks-grid-tools input[type=file]{width:230px;max-width:100%;padding:4px;font-size:13px;min-height:44px}
 .marks-grid-tools input[type=file]::file-selector-button{font:inherit;background:#edf3fb;color:#175e9e;border:1px solid #b8cde1;border-radius:6px;padding:8px;cursor:pointer}
 .marks-student-search{display:block;font-size:13px;font-weight:600;margin:8px 0}
 .marks-student-search input{display:block;width:100%;min-width:0;max-width:100%;margin-top:4px;min-height:44px;font-size:16px}
 .compact-saved-drafts{padding:8px 10px;margin:8px 0;background:#f6faff;border:1px solid #dbe5f0}
 .compact-saved-drafts h4,.compact-saved-drafts p{margin:3px 0;font-size:13px}
 .compact-saved-drafts .marks-actions{margin:6px 0}
 .marks-grid-footer{margin:10px 0 4px}
 .marks-grid-tools button:not(#v46GridLoad){background:#edf3fb;color:#175e9e;border-color:#b8cde1}
 #v46GridBody .iemis-subject-picker label{margin:4px 10px 4px 0}
 .marks-status-panel{padding:8px 10px;margin:6px 0;border:0;background:#f4f8fc}
 .marks-status-panel:has(#message:empty){display:none}
 .marks-status-panel #message{margin:0;font-size:13px;line-height:1.45}
 @media(max-width:700px){
  main:has(.compact-marks-workspace){padding:0}
  main:has(.compact-marks-workspace)>p.marks-publication-notice{margin:4px 0 6px;padding:6px 9px;font-size:12px;line-height:1.45}
  main:has(.compact-marks-workspace) .marks-status-panel{padding:6px 9px;margin:4px 0}
  main:has(.compact-marks-workspace) .marks-status-panel #message{font-size:12px}
  .compact-marks-workspace{padding:9px!important;margin:6px 0!important}
  .compact-marks-grid{padding:0!important;margin:6px 0!important}
  .compact-marks-workspace .marks-panel-title{font-size:15px;margin:0 0 8px}
  .compact-marks-workspace .marks-filters,.compact-marks-workspace .marks-filters:has(label[hidden]){grid-template-columns:repeat(2,minmax(0,1fr));gap:8px}
  .compact-marks-workspace .marks-filters label{font-size:12px}
  .compact-marks-workspace .marks-filters select{padding:6px 8px;min-height:44px}
  .compact-marks-workspace #subjectScopeNotice{font-size:12px;margin:6px 0}
  main .compact-marks-workspace :is(.marks-entry-mode,.marks-grid-tools,.marks-grid-footer){display:grid!important;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;align-items:stretch!important;margin:8px 0}
  main .compact-marks-workspace :is(.marks-entry-mode,.marks-grid-tools,.marks-grid-footer)>button:not([hidden]){width:100%!important;justify-self:stretch!important;align-self:stretch!important;min-width:0;min-height:44px;padding:7px 6px;font-size:13px;line-height:1.3;overflow-wrap:normal;text-align:center}
  main .compact-marks-workspace .marks-grid-import{position:relative;display:flex;align-items:center;justify-content:center;box-sizing:border-box;min-width:0;width:100%;min-height:44px;margin:0;padding:7px 6px;border:1px solid #b8cde1;border-radius:8px;background:#edf3fb;color:#175e9e;font-size:13px;line-height:1.3;font-weight:650;text-align:center;cursor:pointer;overflow:hidden}
  main .compact-marks-workspace .marks-grid-import:has(input:disabled){opacity:.5;cursor:not-allowed}
  main .compact-marks-workspace .marks-grid-import input[type=file]{position:absolute;inset:0;width:100%;height:100%;min-height:44px;margin:0;padding:0;opacity:0;cursor:pointer}
  main .compact-marks-workspace .marks-grid-import:focus-within{outline:3px solid #93c5fd;outline-offset:2px}
  .marks-student-search{font-size:12px;margin:8px 0}
  .marks-student-search input{width:100%;padding:6px 8px}
  .compact-marks-grid:has(#v46GridBody:empty) .marks-student-search,
  main .compact-marks-grid:has(#v46GridBody:empty) .marks-grid-footer{display:none!important}
  main .compact-marks-workspace .marks-grid-footer{grid-template-columns:minmax(0,1fr) minmax(0,2fr)}
  .compact-marks-grid>p{font-size:12px;line-height:1.45}
  .compact-saved-drafts{padding:7px 8px!important}
 }
 }`;
 if(!settingsMode&&member.role==='school_admin'){main.classList.add('v46-exam');style.textContent+=examScreen+compactMarkGridStyle;}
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
 const controller=import('./marks-entry-console.mjs');
 void Promise.all([authorization,controller]).then(([allowed,{mountMarksEntry}])=>{
  if(disposed||!isCurrent()||allowed!==true)return;
  entryController=dispose=mountMarksEntry({root,connection,requestedSchool:member.schoolId,expectedRole:member.role,isCurrent,initialClass:settingsMode?destination.searchParams.get('classId'):null});
  if(member.role==='school_admin'&&!settingsMode){
   const disposeGrid=gridController=mountV46GridWorkspace({root,connection,member,isCurrent});
   const disposeMode=arrangeNativeEntryMode(root);
   const existingDispose=dispose;dispose=()=>{disposeMode();disposeGrid();existingDispose?.()};
  }
  if(member.role==='school_admin'){
   // Settings needs the registered class catalogue, including subjects not yet
   // configured for a term. Daily entry retains its configured-only lookup.
   // A term change does not invalidate the registered catalogue in Settings;
   // do not repeat the read or discard an existing subject selection.
   const work=root.getElementById('work'),load=root.getElementById(settingsMode?'loadSetupSubjects':'loadSubjects');
   const refreshSubjects=()=>queueMicrotask(()=>{if(!disposed&&isCurrent()&&!work.hidden&&!load.disabled)load.click()});
   const observer=new MutationObserver(()=>{if(!work.hidden)refreshSubjects()});
   observer.observe(work,{attributes:true,attributeFilter:['hidden']});
   const filters=(settingsMode?['schoolClass']:['schoolClass','term']).map(id=>root.getElementById(id));
   for(const filter of filters)filter.addEventListener('change',refreshSubjects);
   if(!work.hidden)refreshSubjects();
   const prior=dispose;dispose=()=>{observer.disconnect();for(const filter of filters)filter.removeEventListener('change',refreshSubjects);prior?.()};
  }
  if(destination?.hash){const scroll=()=>{if(!disposed&&isCurrent()&&!root.getElementById('work').hidden){root.getElementById(destination.hash.slice(1))?.scrollIntoView({block:'start'});observer.disconnect();}};const observer=new MutationObserver(scroll);observer.observe(root.getElementById('work'),{attributes:true,attributeFilter:['hidden']});const original=dispose;dispose=()=>{observer.disconnect();original?.()};scroll();}
 }).catch(()=>{
  if(!disposed&&isCurrent())root.getElementById('message').textContent='कार्यक्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।';
 });
 const close=()=>{disposed=true;dispose?.();element.remove();};
 close.mayLeave=()=>!isCurrent()||mayLeaveMarksWorkspace({controllers:[entryController,gridController],confirmDiscard:()=>window.confirm('असुरक्षित अङ्क हटाएर अर्को कार्यक्षेत्र खोल्ने?'),onBusy:()=>{root.getElementById('message').textContent='अङ्कको कारोबार पूरा भएपछि अर्को कार्यक्षेत्र खोल्नुहोस्।'}});
 return close;
}
