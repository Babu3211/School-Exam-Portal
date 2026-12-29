export const VIEW_MARKUP="<p><a id=\"examMarksLink\" href=\"./marks-entry.html\">Marks Entry / Review</a></p><p class=\"warn\">यहाँ यो वर्षका परीक्षा (First Term, Second Term, Final Term) थप्नुहोस्। एकपटक थपेको परीक्षा फेरि थप्नु पर्दैन।</p><section hidden inert aria-hidden=\"true\"><p>परीक्षा अवधि खोल्नुअघि विद्यालयको सदस्यता प्रमाणित गरिन्छ।</p><button id=\"connect\" type=\"button\">Connect</button><label>School ID <input id=\"schoolId\" autocomplete=\"off\"></label><label>Email <input id=\"email\" type=\"email\" autocomplete=\"username\"></label><label>Password <input id=\"password\" type=\"password\" autocomplete=\"current-password\"></label><button id=\"login\" type=\"button\" disabled>Sign in</button> <button id=\"logout\" type=\"button\" disabled>Sign out</button></section><section id=\"work\" hidden><h2 id=\"heading\">School Exam Terms</h2><p id=\"examRoleNotice\" role=\"status\"></p><label>Exam Term <select id=\"term\"><option value=\"1st\">First Term</option><option value=\"2nd\">Second Term</option><option value=\"3rd\">Third Term</option><option value=\"final\">Final Term</option></select></label><button id=\"create\" type=\"button\" disabled>Add Exam Term</button> <button id=\"refresh\" type=\"button\" disabled>Refresh terms</button><h3>थपिएका परीक्षा</h3><ul id=\"terms\" aria-live=\"polite\"></ul><h3>पुराना परीक्षा</h3><p>पुराना परीक्षा अभिलेख।</p><div class=\"table-wrap\"><table><thead><tr><th>Academic Year</th><th>Class</th><th>Term</th><th>Original Exam</th><th>Start</th><th>End</th></tr></thead><tbody id=\"history\"></tbody></table></div></section><p id=\"message\" role=\"status\">Loading…</p>";
const STYLE=":host{font:15px system-ui,sans-serif;background:#f3f7fb;color:#18344d;margin:0}main{max-width:100%;margin:0;padding:0;min-width:0}section{background:white;border:1px solid #dbe5f0;border-radius:12px;padding:18px;margin:12px 0}label{display:block;margin:10px 0}input,select,textarea,button{font:inherit;padding:9px;border:1px solid #b9c9d9;border-radius:7px;max-width:100%;box-sizing:border-box}button{background:#1764b2;color:white;cursor:pointer}button:disabled{opacity:.5}.warn{background:#fff0d0;padding:12px;border-radius:8px}li{padding:6px 0}.table-wrap{overflow:auto}table{width:100%;border-collapse:collapse}th,td{text-align:left;padding:8px;border-bottom:1px solid #dbe5f0;white-space:nowrap} :host{display:block;min-width:0} [hidden]{display:none!important} section{overflow-x:auto} p{overflow-wrap:anywhere} @media(max-width:700px){#examSubjects{padding:12px 6px}#examSubjects h3,.exam-picks{margin-left:6px}}.exam-picks{display:flex;flex-wrap:wrap;gap:8px;margin:8px 0}.exam-picks button{min-height:44px;background:#edf3fb;color:#31516f;font-weight:650}.exam-picks button[aria-pressed=true]{background:#1764b2;color:#fff} button#create:enabled{background:#2563eb;color:white}";
import {mountNativePage} from './native-page-view.mjs';
import {askForExam,EXAM_YEAR} from './exam-choice.mjs';
import {MAIN_TERMS,EXTRA_TERMS} from './subject-manager-core.mjs';
import {REMINDER_DOC,reminderOff} from './teacher-missing-marks.mjs';
import {neError} from './nepali-feedback.mjs';
// The subjects of an added examination with their full marks, one class at a time. It is the Assessment Settings page
// itself, limited to that examination, so a subject is seen, added and corrected in one place with the same checks.
function mountExamSubjects({root,connection,member,isCurrent}){
 const panel=document.createElement('section');panel.id='examSubjects';panel.hidden=true;
 const heading=document.createElement('h3');heading.textContent='Exam Subjects and Full Marks';
 const picks=document.createElement('div');picks.className='exam-picks';picks.setAttribute('role','group');picks.setAttribute('aria-label','Exam Term');
 const host=document.createElement('div'),hint=document.createElement('p');hint.textContent='विषय र पूर्णाङ्क हेर्न माथिको परीक्षा थिच्नुहोस्।';panel.append(heading,picks,hint,host);root.getElementById('terms').after(panel);
 let close=null,shown='',classId='1';
 const chosenClass=()=>host.firstElementChild?.shadowRoot?.getElementById('cls')?.value;
 const show=term=>{
  classId=chosenClass()??classId;close?.();shown=term;hint.hidden=true;
  for(const b of picks.children)b.setAttribute('aria-pressed',String(b.dataset.exam===term));
  const destination=new URL('./subject-manager.html',location.href);destination.searchParams.set('examId',term);destination.searchParams.set('classId',classId);
  close=mountNativePage({host,connection,member,isCurrent:()=>isCurrent()&&shown===term,destination});
 };
 return {update(ids){
  const terms=[...MAIN_TERMS,...EXTRA_TERMS].filter(([t])=>ids.includes(t));panel.hidden=!terms.length;
  picks.replaceChildren(...terms.map(([t,label])=>{const b=document.createElement('button');b.type='button';b.dataset.exam=t;b.textContent=label+' '+EXAM_YEAR;b.onclick=()=>{if(shown!==t&&isCurrent()&&close?.mayLeave?.()!==false)show(t)};b.setAttribute('aria-pressed',String(t===shown));return b}));
 },mayLeave:()=>close?.mayLeave?.()!==false,dispose(){close?.();close=null;panel.remove()}};
}
// Which examinations teachers are reminded of when their marks are missing. All are on until the School Admin turns one off.
function mountMarksReminder({root,connection,member,isCurrent}){
 const {db,api}=connection,panel=document.createElement('section');panel.id='marksReminder';panel.hidden=true;
 const heading=document.createElement('h3'),hint=document.createElement('p'),picks=document.createElement('div'),status=document.createElement('p');
 heading.textContent='Missing Marks Notice for Teachers';hint.textContent='अङ्क राख्न बाँकी भएका शिक्षकलाई सूचना देखाउने परीक्षामा मात्र चिन्ह राख्नुहोस्।';picks.className='exam-picks';status.setAttribute('role','status');
 panel.append(heading,hint,picks,status);root.getElementById('terms').after(panel);
 const ref=()=>api.doc(db,'schools',member.schoolId,'school_settings',REMINDER_DOC);let request=0;
 return {async update(ids){
  const mine=++request,terms=MAIN_TERMS.filter(([t])=>ids.includes(t));
  panel.hidden=true;if(!terms.length)return;
  let off;try{const snap=await api.getDocFromServer(ref());off=new Set(reminderOff(snap.exists()?snap.data():null))}catch{return}
  if(mine!==request||!isCurrent())return;
  picks.replaceChildren(...terms.map(([t,label])=>{
   const row=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.dataset.remind=t;box.checked=!off.has(t);row.append(box,' '+label+' '+EXAM_YEAR);
   box.onchange=async()=>{
    const all=[...picks.querySelectorAll('input')],before=[...off];for(const b of all)b.disabled=true;
    if(box.checked)off.delete(t);else off.add(t);
    try{await api.setDoc(ref(),{schoolId:member.schoolId,off:[...off].sort(),updatedAt:api.serverTimestamp()});if(isCurrent())status.textContent='सेभ भयो।'}
    catch(e){off=new Set(before);box.checked=!off.has(t);if(isCurrent())status.textContent='सेभ भएन: '+neError(e)}
    finally{for(const b of all)b.disabled=false}
   };
   return row;
  }));status.textContent='';panel.hidden=false;
 },dispose(){request++;panel.remove()}};
}
export function mountNativeExams({host,connection,member,isCurrent,navigate,authorization=Promise.resolve(true)}){
 const element=document.createElement('div');element.id='nativeExams';
 const root=element.attachShadow({mode:'open'});
 const style=document.createElement('style');style.textContent=STYLE+'.exam-year select{display:block;width:100%;margin-top:4px}#marksReminder label{display:inline-flex;align-items:center;gap:6px;min-height:44px;margin:0 10px 0 0}#marksReminder input{width:20px;height:20px}';
 const main=document.createElement('main');main.innerHTML=VIEW_MARKUP;root.append(style,main);host.replaceChildren(element);
 askForExam(root.getElementById('term'));
 const history=root.getElementById('history').closest('.table-wrap');
 const description=history.previousElementSibling,heading=description.previousElementSibling;
 const details=document.createElement('details'),summary=document.createElement('summary');summary.textContent='पुराना परीक्षा';heading.before(details);details.append(summary,description,history);heading.remove();details.hidden=true;
 main.querySelector('p.warn').textContent='यहाँ यो वर्षका परीक्षा (First Term, Second Term, Final Term) थप्नुहोस्। एकपटक थपेको परीक्षा फेरि थप्नु पर्दैन।';
 let disposed=false,dispose=null,subjects=null,reminder=null;
 root.getElementById('message').textContent='Loading…';
 root.addEventListener('click',event=>{
  const link=event.target.closest?.('a[href]');
  if(!link||disposed||!isCurrent())return;
  event.preventDefault();const url=new URL(link.href);url.searchParams.set('schoolId',member.schoolId);navigate(url);
 });
 const controller=import('./exams-console.mjs');
 void Promise.all([authorization,controller]).then(([allowed,{mountExams}])=>{
  if(disposed||!isCurrent()||allowed!==true)return;
  if(member.role==='school_admin'){const scope={root,connection,member,isCurrent:()=>!disposed&&isCurrent()};reminder=mountMarksReminder(scope);subjects=mountExamSubjects(scope)}
  dispose=mountExams({root,connection,requestedSchool:member.schoolId,expectedRole:member.role,isCurrent,onTerms:ids=>{subjects?.update(ids);void reminder?.update(ids)}});
 }).catch(()=>{if(!disposed&&isCurrent())root.getElementById('message').textContent='परीक्षा कार्यक्षेत्र खोल्न सकिएन। मेनुबाट फेरि खोल्नुहोस्।';});
 const leave=()=>{disposed=true;subjects?.dispose();reminder?.dispose();dispose?.();element.remove();};
 leave.mayLeave=()=>!isCurrent()||subjects?.mayLeave()!==false;return leave;
}
