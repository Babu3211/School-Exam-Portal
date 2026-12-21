// V46 IEMIS ledger layout (columns and heading) for V47 saved marks, matching V46 index.html
// renderMarksLedgerPage + iemisLedger (v46-iemis-ledger.js). Presentation only: values are the
// ones V47 has already verified and computed.
import {iemisComponentKey,iemisSubjects,iemisSubjectKey} from './iemis-ledger.js';

const ROMAN=['','I','II','III','IV','V','VI','VII','VIII','IX','X','XI','XII'];
const TERM_TITLE={'1st':'FIRST TERM','2nd':'SECOND TERM','3rd':'THIRD TERM','final':'FINAL TERM'};

// V46: Classes 1–5, and Classes 6–10 First/Second Term (2083), show one value per subject.
export function v46SingleColumn(classNo,term){
 const n=Number(classNo);
 return n<=5||(n>=6&&n<=10&&['1st','2nd'].includes(term));
}
export function v46LedgerIdentity(mode){
 return mode==='grade'
  ?['S.No.','School Name','School Code','Student Name','Dob','Father Name','Mother Name','Symbol Number']
  :['S.No.','School Name','School Code','Student Name','Symbol Number'];
}
// Sub-columns per subject, as V46: '' = one column under the subject name.
export function v46SubjectColumns(mode,classNo,term){
 if(v46SingleColumn(classNo,term))return [''];
 const annual=term==='final';
 return mode==='grade'?(annual?['IN','TH','Total']:['IN','Total']):(annual?['IN','TH']:['IN']);
}
export function v46StudentIdentity(st,index,{mode,schoolName,schoolCode}){
 const name=String(st.studentNameEnglish??st.nameEnglish??st.nameEn??st.studentName??st.name??'');
 const symbol=String(st.symbolNo??st.symbolNumber??st.examSymbolNo??'');
 return mode==='grade'
  ?[index+1,schoolName,schoolCode,name,String(st.dob??st.dateOfBirth??st.dobBs??''),String(st.fatherName??''),String(st.motherName??''),symbol]
  :[index+1,schoolName,schoolCode,name,symbol];
}
// Split a verified mark row into V46's IN (internal) and TH (theory) obtained values.
export function v46InTheory(parts,values){
 let th=null,inn=0,hasTheory=false;
 for(const c of parts){
  const v=Number(values?.[c.key]);if(!Number.isFinite(v))continue;
  if(iemisComponentKey(c.name)==='theory'){hasTheory=true;th=(th??0)+v}else inn+=v;
 }
 return {in:inn,th:hasTheory?th:null};
}
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// The heading V46 prints above its IEMIS ledgers.
export function v46LedgerHeadingHtml({school,classNo,term,mode,academicYear='2083'}){
 const kind=mode==='grade'?'GRADEWISE LEDGER':mode==='entry'?'MARK ENTRY LEDGER':'MARKWISE LEDGER';
 const logo=String(school?.logoUrl??school?.logoDataUrl??'');
 const safeLogo=/^https:\/\//.test(logo)||/^data:image\//.test(logo);
 return '<div class="v46-ledger-heading">'+(safeLogo?'<img src="'+esc(logo)+'" alt="">':'')
  +'<h2>'+esc(String(school?.nameEnglish??school?.name??'').toUpperCase())+'</h2>'
  +(school?.addressEnglish?'<h3>'+esc(String(school.addressEnglish).toUpperCase())+'</h3>':'')
  +'<h3>'+esc((TERM_TITLE[term]??String(term).toUpperCase())+' EXAMINATION OF THE ACADEMIC YEAR '+academicYear)+'</h3>'
  +'<h3>'+kind+'</h3><h3>GRADE '+esc(ROMAN[Number(classNo)]??classNo)+'</h3></div>';
}
export const V46_LEDGER_HEADING_CSS='.v46-ledger-heading{position:relative;text-align:center;color:#d92d46;margin:14px 0 18px;padding:0 4px}.v46-ledger-heading img{position:absolute;left:4px;top:0;width:72px;height:72px;object-fit:contain}.v46-ledger-heading h2,.v46-ledger-heading h3{color:#d92d46!important;text-align:center}.v46-ledger-heading h2{margin:0 0 4px;font-size:1.15em}.v46-ledger-heading h3{margin:2px 0;font-size:.95em}@media(min-width:700px){.v46-ledger-heading{padding-left:84px;padding-right:84px}}';

// V46 subject column order (iemisLedger): same rules, applied to V47 subject records ({name}).
export function v46OrderSubjects(subjects,mode,classNo,term){
 const n=Number(classNo),middle=[6,7,8].includes(n)&&['1st','2nd'].includes(term),secondary=[9,10].includes(n)&&['1st','2nd'].includes(term);
 const names=subjects.map(s=>s.name);
 let ordered=iemisSubjects(names,middle&&term==='1st'&&mode==='number'?'grade':mode,n);
 if(secondary&&mode==='number'){
  const order=['computer science','opt.ii computer science','opt.i environment science','social studies','science & technology','mathematics','english','nepali'];
  const rank=x=>{const i=order.indexOf(iemisSubjectKey(x));return i<0?order.length:i};
  ordered=[...ordered].sort((a,b)=>rank(a)-rank(b));
 }
 const left=[...subjects],out=[];
 for(const name of ordered){const i=left.findIndex(s=>s.name===name);if(i>=0)out.push(...left.splice(i,1))}
 return [...out,...left];
}
