import {streamGroups,technicalSubjects} from './stream-subject-catalog.mjs';
// Common subjects of Classes 11 and 12 with the National Examinations Board's credit hours and
// full marks (Theory / Internal or Practical). A starting point: the school may change any of them.
const T=[75,25],H=[50,50];
export const NEB_SUBJECT_GROUPS=Object.freeze([
 ['अनिवार्य विषय',[['Nepali',3,T],['English',4,T],['Social Studies and Life Skills',5,T],['Mathematics',5,T]]],
 ['विज्ञान',[['Physics',5,T],['Chemistry',5,T],['Biology',5,T],['Computer Science',5,H]]],
 ['व्यवस्थापन',[['Accountancy',5,T],['Economics',5,T],['Business Studies',5,T],['Business Mathematics',5,T],['Hotel Management',5,H],['Marketing',5,T],['Finance',5,T],['Tourism and Mountaineering Studies',5,T],['Cooperative Management',5,T]]],
 ['मानविकी, शिक्षा र कानुन',[['Sociology',5,T],['Psychology',5,T],['History',5,T],['Geography',5,T],['Political Science',5,T],['Optional English',5,T],['Optional Nepali',5,T],['Mass Communication',5,T],['Rural Development',5,T],['Education and Development',5,T],['Health and Physical Education',5,T],['Procedural Law',5,T],['Legal Drafting',5,T],['Constitutional Law',5,T],['Jurisprudence and Legal Theory',5,T]]]
].map(([group,rows])=>Object.freeze({group,subjects:Object.freeze(rows.map(([name,creditHour,[theory,internal]])=>Object.freeze({name,creditHour,theory,internal})))})));
const key=v=>String(v??'').toLowerCase().replace(/&/g,'and').replace(/^(?:comp(?:ulsory)?\.?)\s+/,'').replace(/[^a-z]/g,'');
// Every other subject of the General and Technical streams; one without known marks starts from 75 + 25.
const streamList=['11','12'].flatMap(c=>[...streamGroups(c,'General').flatMap(g=>g.subjects),...streamGroups(c,'Technical').flatMap(g=>technicalSubjects(c,g.name))]);
export const nebSubject=name=>[...NEB_SUBJECT_GROUPS.flatMap(g=>g.subjects),...streamList.filter(s=>s.theory!==null)].find(s=>key(s.name)===key(name))??null;
export const nebKey=key;
// Theory with Internal; half and half where the subject is mostly practical.
export function nebParts(name){
 const s=nebSubject(name)??(/computer|hotel|कम्प्युटर|कम्प्यूटर/i.test(String(name))?{theory:50,internal:50}:{theory:75,internal:25});
 return [{name:'Theory',fullMarks:s.theory},{name:'Internal / Practical',fullMarks:s.internal}];
}
