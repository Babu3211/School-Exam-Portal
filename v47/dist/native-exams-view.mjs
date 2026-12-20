export const VIEW_MARKUP="<p><a id=\"examMarksLink\" href=\"./marks-entry.html\">Marks Entry / Review</a></p><p class=\"warn\">First Term, Second Term र Final Term परीक्षा अवधि उपलब्ध छन्। पुरानो परीक्षा अवधिमाथि नयाँ लेख्न मिल्दैन। परीक्षा हेर्न विद्यालयको सदस्यता प्रमाणित गरिन्छ। सिर्जना गर्ने अनुमति School Admin लाई मात्र छ। सुरक्षित ब्याकअप, अभिलेख मेटाउने प्रक्रियाको जाँच र सम्बन्धित अङ्क प्रमाणीकरण नभएसम्म Delete बन्द छ।</p><section hidden inert aria-hidden=\"true\"><p>V47 को साझा Firebase जडान प्रयोग हुन्छ। परीक्षा अवधि खोल्नुअघि विद्यालयको सदस्यता प्रमाणित गरिन्छ।</p><button id=\"connect\" type=\"button\">Connect</button><label>School ID <input id=\"schoolId\" autocomplete=\"off\"></label><label>Email <input id=\"email\" type=\"email\" autocomplete=\"username\"></label><label>Password <input id=\"password\" type=\"password\" autocomplete=\"current-password\"></label><button id=\"login\" type=\"button\" disabled>Sign in</button> <button id=\"logout\" type=\"button\" disabled>Sign out</button></section><section id=\"work\" hidden><h2 id=\"heading\">School Exam Terms</h2><p id=\"examRoleNotice\" role=\"status\"></p><label>Exam Term <select id=\"term\"><option value=\"1st\" selected>First Term</option><option value=\"2nd\">Second Term</option><option value=\"3rd\">Third Term</option><option value=\"final\">Final Term</option></select></label><button id=\"create\" type=\"button\" disabled>Add Exam Term</button> <button id=\"refresh\" type=\"button\" disabled>Refresh terms</button><h3>Configured terms (V47)</h3><p>तलका Historical Exams पुराना परीक्षा हुन्। नयाँ Term छुट्टै सिर्जना गर्न School Admin ले मात्र सही Term छानेर Create गर्नुहोस्। पुराना परीक्षा र अङ्क परिवर्तन हुँदैनन्।</p><ul id=\"terms\" aria-live=\"polite\"></ul><h3>Historical Exams (V46)</h3><p>पुराना परीक्षा अभिलेख र तिनका मूल पहिचान सुरक्षित छन्। यो सूची हेर्नका लागि मात्र हो।</p><div class=\"table-wrap\"><table><thead><tr><th>Academic Year</th><th>Class</th><th>Term</th><th>Original Exam</th><th>Start</th><th>End</th></tr></thead><tbody id=\"history\"></tbody></table></div></section><p id=\"message\" role=\"status\">V47 मा जडान हुन बाँकी छ।</p>";
const STYLE=":host{font:15px system-ui,sans-serif;background:#f3f7fb;color:#18344d;margin:0}main{max-width:100%;margin:0;padding:0;min-width:0}section{background:white;border:1px solid #dbe5f0;border-radius:12px;padding:18px;margin:12px 0}label{display:block;margin:10px 0}input,select,textarea,button{font:inherit;padding:9px;border:1px solid #b9c9d9;border-radius:7px;max-width:100%;box-sizing:border-box}button{background:#1764b2;color:white;cursor:pointer}button:disabled{opacity:.5}.warn{background:#fff0d0;padding:12px;border-radius:8px}li{padding:6px 0}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px;border-bottom:1px solid #dbe5f0;white-space:nowrap} :host{display:block;min-width:0} [hidden]{display:none!important} section{overflow-x:auto} p{overflow-wrap:anywhere} button#create:enabled{background:#2563eb;color:white}";
export function mountNativeExams({host,connection,member,isCurrent,navigate,authorization=Promise.resolve(true)}){
 const element=document.createElement('div');element.id='nativeExams';
 const root=element.attachShadow({mode:'open'});
 const style=document.createElement('style');style.textContent=STYLE;
 const main=document.createElement('main');main.innerHTML=VIEW_MARKUP;root.append(style,main);host.replaceChildren(element);
 const history=root.getElementById('history').closest('.table-wrap');
 const description=history.previousElementSibling,heading=description.previousElementSibling;
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='Historical Exams (V46)';heading.before(details);details.append(summary,description,history);heading.remove();
 main.querySelector('p.warn').textContent='School Admin ले परीक्षा अवधि थप्न सक्छन्। पुराना परीक्षा र अङ्क सुरक्षित रहन्छन्। Delete हाल बन्द छ।';
 let disposed=false,dispose=null;
 root.getElementById('message').textContent='विद्यालयको अनुमति जाँचिँदैछ…';
 root.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');
  if(!link||disposed||!isCurrent())return;
  event.preventDefault();const url=new URL(link.href);url.searchParams.set('schoolId',member.schoolId);navigate(url);
 });
 const controller=import('./exams-console.mjs');
 void Promise.all([authorization,controller]).then(([allowed,{mountExams}])=>{
  if(disposed||!isCurrent()||allowed!==true)return;
  dispose=mountExams({root,connection,requestedSchool:member.schoolId,expectedRole:member.role,isCurrent});
 }).catch(()=>{if(!disposed&&isCurrent())root.getElementById('message').textContent='परीक्षा कार्यक्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।';});
 return ()=>{disposed=true;dispose?.();element.remove();};
}
