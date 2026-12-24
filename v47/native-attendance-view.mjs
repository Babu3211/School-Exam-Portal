import {mountV46Attendance,V46_ATTENDANCE_CSS} from './v46-attendance-page.mjs';
// On top is V46's own attendance page. The earlier V47 workspace stays in a closed box below it, for
// Excel import, old V46 records and the IEMIS importer, which reads saved attendance through it.
import {assessmentBsToAd2083,assessmentAdToBs2083} from './assessment-date-2083.mjs';
export const VIEW_MARKUP="<p class=\"notice\">School Admin ले हाजिरी सुरक्षित गर्न सक्छन्। हाजिरीको सक्रिय कक्षागत जिम्मेवारी पाएका शिक्षकले तोकिएको कक्षामा एक विद्यार्थीको Present/Absent प्रविष्टि वा सुधार गर्न सक्छन्। Viewer ले हेर्न मात्र मिल्छ। कक्षाको हाजिरी ५–५ जनाको समूहमा सुरक्षित हुन्छ। त्रुटि भए पहिलेका समूह सुरक्षित भइसकेका हुन सक्छन्। दैनिक हाजिरीको २०८३ BS मिति छान्न मिल्छ; अन्य वर्षका लागि AD मिति प्रयोग गर्नुहोस्। विषयगत/Leave सम्पादन र पूर्ण IEMIS समायोजन अझै उपलब्ध छैन।</p><section hidden inert aria-hidden=\"true\"><h2>Sign in</h2><p>एकपटक Login गरेपछि सबै पेज खुल्छन्।</p><button id=\"connect\">Connect</button><label>School IEMIS ID <input id=\"schoolId\" inputmode=\"numeric\" pattern=\"[0-9]{5,20}\" minlength=\"5\" maxlength=\"20\"></label><label>Email <input id=\"email\" type=\"email\"></label><label>Password <input id=\"password\" type=\"password\"></label><button id=\"login\" disabled>Sign in</button><button id=\"logout\" disabled>Sign out</button></section><section id=\"work\" hidden><h2 id=\"heading\">Attendance</h2><label>Gregorian date in Nepal <input id=\"date\" type=\"date\"></label><label>Class <select id=\"schoolClass\"><option>ECD</option><option>LKG</option><option>UKG</option><option>1</option><option>2</option><option>3</option><option>4</option><option>5</option><option>6</option><option>7</option><option>8</option><option>9</option><option>10</option><option>11</option><option>12</option></select></label><section id=\"writeArea\" hidden><h3>Save attendance (School Admin or assigned Teacher)</h3><label>Student ID <input id=\"studentId\" placeholder=\"Student document ID\"></label><label>Presence <select id=\"present\"><option value=\"true\">Present</option><option value=\"false\">Absent</option></select></label><button id=\"save\">Save Attendance</button><p>Teachers require an active class assignment with Subject ID <strong>attendance</strong>; teachers may correct existing Present/Absent values but cannot change student, class, date or school. School Admin may correct records.</p></section><button id=\"rosterLoad\">Show class students</button><div id=\"bulkArea\" hidden><button id=\"allPresent\">Mark loaded students Present</button><button id=\"allAbsent\">Mark loaded students Absent</button><button id=\"bulkSave\">Save selected students attendance</button><button id=\"verifiedSave\">Save complete class (verify full roster)</button><button id=\"atomicSave\">Review &amp; Save complete class atomically (server)</button><p>Atomic Save एउटा कक्षाका बढीमा ५०० सक्रिय विद्यार्थीका लागि छुट्टै सर्भरको विकल्प हो। यसका लागि छुट्टै V47 API सक्षम हुनुपर्छ। यो स्वतः समूहगत बचतमा बदलिँदैन। अन्य दुई सामूहिक बचत बटनमा आंशिक बचतको चेतावनी यथावत् लागू हुन्छ।</p><p>सुरक्षित गर्दा छानिएको मितिमा यी विद्यार्थीको पुरानो हाजिरी अद्यावधिक हुन्छ। लोड गरी छानिएका बढीमा १,५०० विद्यार्थी मात्र समावेश हुन्छन्। छानिएका विद्यार्थीको बचत गर्न सम्पूर्ण कक्षाको सूची आवश्यक छैन। सम्पूर्ण कक्षा सुरक्षित गर्न भने विद्यार्थी सूचीका सबै पृष्ठ लोड गरी प्रत्येक विद्यार्थीको हाजिरी जनाउनुपर्छ। सुरक्षित गर्नुअघि Firestore मा सम्पूर्ण सूची पुनः जाँचिन्छ। हाजिरी ५–५ जनाको समूहमा क्रमशः सुरक्षित हुन्छ। सुविधा समर्थित हुँदा परिवर्तन नभएको अभिलेख पुनः नलेखी प्रमाणित गरिन्छ, जसले निःशुल्क प्रयोग सीमा बचाउँछ। ५ जनाभन्दा बढी विद्यार्थीका लागि यी दुवै बटनको बचत एकमुष्ट वा सबै सफल हुने सुनिश्चितता भएको प्रक्रिया होइन। पुनः प्रयास गर्नुअघि आंशिक बचतको सन्देश जाँच्नुहोस्। सम्पूर्ण कक्षा सुरक्षित गरेपछि हालको विद्यार्थी सूची पुनः लोड गरी जाँचिन्छ। भर्ना परिवर्तन भएको वा अन्तिम प्रमाणीकरण असफल भएको अवस्थामा हाजिरी आफैँ जाँच्नुपर्छ। सुरक्षित भएको पुष्टि भइसकेका अभिलेख स्वतः पूर्ववत् हुँदैनन्। मिति परिवर्तन गर्दा पहिले छानिएका हाजिरी हट्छन्।</p></div><div id=\"teacherBulkArea\" hidden><button id=\"teacherAllPresent\">Mark loaded students Present</button><button id=\"teacherAllAbsent\">Mark loaded students Absent</button><button id=\"teacherBulkSave\">Save selected assigned-class attendance</button><p>शिक्षकले प्रमाणित जिम्मेवारी पाएको कक्षामा मात्र हाजिरी राख्न मिल्छ। पाँच–पाँच जनाको समूहमा सुरक्षित हुन्छ। त्रुटि भए पहिलेका समूह सुरक्षित भइसकेका हुन सक्छन्। परिवर्तन नभएको अभिलेख पुनः लेखिँदैन। असफल भएपछि पुनः प्रयास गर्नुअघि हाजिरीका सबै पृष्ठ लोड गर्नुहोस्।</p></div><button id=\"rosterNext\" disabled>More students</button><div style=\"overflow:auto\"><table><thead><tr><th>Student</th><th>Roll</th><th>Attendance selection</th></tr></thead><tbody id=\"rosterRows\"></tbody></table></div><p id=\"rosterCount\"></p><button id=\"load\">Show attendance</button><button id=\"next\" disabled>Load more</button><div style=\"overflow:auto\"><table><thead><tr><th>Student ID</th><th>Date</th><th>Class</th><th>Status</th></tr></thead><tbody id=\"rows\"></tbody></table></div><p id=\"count\"></p><section id=\"legacyAttendance\" hidden><h3>पुरानो हाजिरी अभिलेख</h3><p class=\"notice\">पहिले सुरक्षित भएका कक्षागत हाजिरी अभिलेख हेर्न र Excel निकाल्न मात्र मिल्छ। दैनिक र विषयगत हाजिरी अलग राखिएको छ। Leave लाई Absent मा बदलिएको छैन। मूल अभिलेख परिवर्तन हुँदैन।</p><label>Original date (AD) <input id=\"legacyDate\" type=\"date\"></label><button id=\"legacyLoad\" type=\"button\">पुरानो हाजिरी हेर्नुहोस्</button><button id=\"legacyExport\" type=\"button\">पुरानो हाजिरी Excel</button><p id=\"legacyStatus\" role=\"status\"></p><div style=\"overflow:auto\"><table><thead><tr><th>Original Batch ID</th><th>Class</th><th>Section</th><th>Type</th><th>Subject</th><th>Student</th><th>Student ID</th><th>Status</th><th>Remark</th></tr></thead><tbody id=\"legacyRows\"></tbody></table></div></section></section><section><p id=\"message\" role=\"status\" aria-live=\"polite\">जडान हुन बाँकी छ।</p></section>";
const STYLE=":host{font:15px system-ui,sans-serif;background:#f3f7fb;color:#16344d;margin:0}main{max-width:100%;margin:0;padding:0;min-width:0}section{background:#fff;border:1px solid #dce5ef;border-radius:12px;padding:18px;margin:12px 0}label{display:block;margin:12px 0}input,textarea,select,button{font:inherit;padding:9px;border:1px solid #b9c9d9;border-radius:7px;max-width:100%;box-sizing:border-box}textarea{width:100%}button{background:#1764b2;color:white;cursor:pointer}button:disabled{opacity:.5}.notice{background:#fff2d4;padding:12px;border-radius:8px}table{width:100%;border-collapse:collapse}td,th{text-align:left;padding:9px;border-bottom:1px solid #e2e8f0}\n/* Save action color only; disabled controls retain their original appearance. */\nbutton#save:enabled,button#bulkSave:enabled,button#verifiedSave:enabled,button#atomicSave:enabled,button#teacherBulkSave:enabled{background:#e9f2fc;color:#195d96;border-color:#b8cde1}\n :host{display:block;min-width:0} [hidden]{display:none!important} section{overflow-x:auto} p{overflow-wrap:anywhere} button#save:enabled,button#bulkSave:enabled,button#verifiedSave:enabled,button#atomicSave:enabled,button#teacherBulkSave:enabled{background:#2563eb;color:white}";
export function mountNativeAttendance({host,connection,member,isCurrent,navigate,authorization=Promise.resolve(true)}){
 const element=document.createElement('div');element.id='nativeAttendance';
 const root=element.attachShadow({mode:'open'});
 const style=document.createElement('style');style.textContent=STYLE;
 const main=document.createElement('main');main.innerHTML=VIEW_MARKUP;root.append(style,main);host.replaceChildren(element);
 const $=id=>root.getElementById(id);
 const date=$('date'),klass=$('schoolClass');
 const notice=main.querySelector(':scope > .notice');
 if(notice)notice.textContent=member.role==='viewer'?'हेर्न मात्र मिल्छ।':'समूहगत Save आंशिक हुन सक्छ।';
 $('heading').classList.add('attendance-duplicate-title');
 const rename=(id,label)=>{const control=$(id);control.title=control.textContent;control.textContent=label;};
 for(const [id,label] of [['allPresent','All Present'],['allAbsent','All Absent'],['teacherAllPresent','All Present'],['teacherAllAbsent','All Absent'],['bulkSave','Save Selected'],['atomicSave','Atomic Save'],['rosterNext','More Students'],['load','View Attendance'],['next','Load More'],['legacyLoad','View History'],['legacyExport','Export Excel']])rename(id,label);
 const shortParagraph=(container,oldPrefix,copy)=>{for(const p of container.querySelectorAll('p:not([id])'))if(p.textContent.trim().startsWith(oldPrefix))p.textContent=copy;};
 shortParagraph($('writeArea'),'Teachers require','तोकिएको विद्यार्थीको हाजिरी मात्र सच्याउनुहोस्।');
 // Atomic Save needs a server API that the static Firebase Hosting (Spark) site does not have,
 // so in the live portal the button could only fail. "Save" already covers the complete class.
 $('atomicSave').hidden=true;$('atomicSave').style.display='none';
 for(const p of $('work').querySelectorAll('p:not([id])'))if(p.textContent.trim().startsWith('Atomic Save'))p.hidden=true;
 shortParagraph($('work'),'सुरक्षित गर्दा','पूरा कक्षा Save गर्न सबै विद्यार्थी लोड गरी हाजिरी जनाउनुहोस्। समूहगत Save आंशिक हुन सक्छ।');
 shortParagraph($('work'),'शिक्षकले प्रमाणित','त्रुटि भए पुनः Save अघि सबै अभिलेख जाँच्नुहोस्।');
 shortParagraph($('legacyAttendance'),'पहिले सुरक्षित','पुरानो हाजिरी हेर्न मात्र मिल्छ।');
 $('legacyAttendance').querySelector('h3').textContent='Attendance History';
 $('writeArea').querySelector('h3').textContent='Individual Attendance';
 const dateLabel=date.closest('label');for(const n of dateLabel.childNodes)if(n.nodeType===3)n.textContent='Date (AD) ';
 const filters=document.createElement('div');filters.className='attendance-filters';
 date.closest('label').before(filters);filters.append(klass.closest('label'),date.closest('label'));
 const bsLabel=document.createElement('label');bsLabel.textContent='Date (BS 2083) ';
 const bs=document.createElement('input');bs.id='attendanceBsDate';bs.type='text';bs.placeholder='2083-MM-DD';bs.maxLength=10;bs.autocomplete='off';bsLabel.append(bs);
 const apply=document.createElement('button');apply.type='button';apply.id='attendanceBsApply';apply.textContent='Apply';
 const hint=document.createElement('p');hint.id='attendanceBsStatus';hint.setAttribute('role','status');
 const bsControls=document.createElement('div');bsControls.className='attendance-bs-controls';
 bsControls.append(bsLabel,apply);filters.after(bsControls,hint);
 // Keep daily roster first; the existing single-student form remains accessible below it.
 root.getElementById('rosterCount').after(root.getElementById('writeArea'));
 const syncBs=()=>{bs.value=assessmentAdToBs2083(date.value);bs.disabled=date.disabled;apply.disabled=date.disabled;hint.textContent=bs.value?'':'२०८३ बाहिरको मिति: AD प्रयोग गर्नुहोस्।';};
 const dateObserver=new MutationObserver(()=>{bs.disabled=date.disabled;apply.disabled=date.disabled;});
 dateObserver.observe(date,{attributes:true,attributeFilter:['disabled']});
 date.addEventListener('change',syncBs);
 apply.addEventListener('click',()=>{
  if(disposed||!isCurrent()||date.disabled)return;
  const ad=assessmentBsToAd2083(bs.value.trim());
  if(!ad){hint.textContent='२०८३ को सही BS मिति YYYY-MM-DD मा राख्नुहोस्।';return;}
  if(date.value!==ad){date.value=ad;date.dispatchEvent(new Event('change',{bubbles:true}));}
  syncBs();
 });
 root.getElementById('rosterLoad').textContent='Show Students';
 const rosterHeader=root.getElementById('rosterRows').closest('table').querySelector('thead tr');
 const savedHeader=document.createElement('th');savedHeader.textContent='Saved status';savedHeader.scope='col';rosterHeader.insertBefore(savedHeader,rosterHeader.lastElementChild);
 rosterHeader.lastElementChild.textContent='New selection';
 const savedHint=document.createElement('p');savedHint.textContent='Not loaded भए View Attendance थिच्नुहोस्।';root.getElementById('rosterCount').after(savedHint);
 for(const [id,label] of [['save','Save'],['verifiedSave','Save'],['teacherBulkSave','Save']]){const button=root.getElementById(id);button.title=button.textContent;button.textContent=label;button.setAttribute('aria-label',button.title);}
 style.textContent+=' #attendanceModeNav button{background:#fff;color:#175e9e;border:1px solid #a7bed6;font-weight:650;min-height:44px!important} #attendanceModeNav button[aria-pressed=true]{background:#175e9e;color:white;border-color:#175e9e} .attendance-filters{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px;margin-bottom:12px}.attendance-filters label{min-width:0;margin:0}.attendance-filters select,.attendance-filters input{width:100%;box-sizing:border-box}.attendance-bs-controls{display:flex;align-items:end;gap:8px;margin:6px 0}.attendance-bs-controls label{flex:1;min-width:0;margin:0}.attendance-bs-controls input{display:block;width:100%;margin-top:4px}.attendance-bs-controls button{flex:none;min-height:44px;margin:0} #attendanceBsStatus:empty{display:none} main>.notice{font-size:13px;line-height:1.5;padding:9px 10px;margin:6px 0} @media(max-width:360px){.attendance-filters{grid-template-columns:1fr}}';
 style.textContent+=' main{font-size:14px} section{padding:10px;margin:8px 0} .attendance-duplicate-title{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)} #work p{font-size:13px;line-height:1.45;margin:6px 0} #work p:empty,#message:empty{display:none} #work button{min-height:44px} #work h3{font-size:16px;margin:8px 0} .attendance-filters input,.attendance-filters select,.attendance-bs-controls input{font-size:16px;min-height:44px} #attendanceModeNav{gap:6px!important} #attendanceModeNav button{flex:1 1 100px!important;font-size:13px;padding:7px 5px} @media(max-width:560px){#work{padding:8px} #work button{font-size:13px;padding:7px 8px}}';
 style.textContent+=' .attendance-filters input[type=date]{-webkit-appearance:none;appearance:none;min-width:0;width:100%} '+V46_ATTENDANCE_CSS;
 const more=document.createElement('details'),moreTitle=document.createElement('summary');more.id='attendanceMore';more.setAttribute('data-keep-native-details','');moreTitle.textContent='थप: Excel Import, पुरानो हाजिरी अभिलेख';
 more.append(moreTitle,...main.childNodes);main.append(more);
 const page=document.createElement('div');main.prepend(page);
 let disposed=false,dispose=null,closePage=null;
 closePage=mountV46Attendance({host:page,connection,schoolId:member.schoolId,expectedRole:member.role,authorization,isCurrent});
 root.getElementById('message').textContent='विद्यालयको अनुमति जाँचिँदैछ…';
 root.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');
  if(!link||disposed||!isCurrent())return;
  event.preventDefault();const url=new URL(link.href);url.searchParams.set('schoolId',member.schoolId);navigate(url);
 });
 const controller=import('./attendance-console.mjs');
 void Promise.all([authorization,controller]).then(([allowed,{mountAttendance}])=>{
  if(disposed||!isCurrent()||allowed!==true)return;
  dispose=mountAttendance({root,connection,requestedSchool:member.schoolId,expectedRole:member.role,isCurrent});syncBs();
 }).catch(()=>{if(!disposed&&isCurrent())root.getElementById('message').textContent='हाजिरी कार्यक्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।';});
 const close=()=>{disposed=true;dateObserver.disconnect();closePage?.();dispose?.();element.remove();};
 close.mayLeave=()=>!isCurrent()||closePage?.mayLeave()!==false&&dispose?.mayLeave?.()!==false;
 return close;
}
