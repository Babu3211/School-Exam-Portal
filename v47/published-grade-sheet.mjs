// The school's own print of a result the Admin has already published: the same sheet
// without the "unapproved preview" lines. Never used before publication.
import {publishedStudents} from './online-result-publish.mjs?v=2';
const YEAR='2083';
// Students of this class and exam whose result the Admin has put online.
export async function finalStudents({db,api,schoolId,classId,term,studentIds}){
 const snap=await api.getDocFromServer(api.doc(db,'schools',schoolId,'released_exam_catalog','current')),d=snap.exists()?snap.data():null;
 return d?.schoolId===schoolId&&d.active===true?publishedStudents({catalog:d,schoolId,scopeId:YEAR+'_'+classId+'_'+term,studentIds}):new Set();
}
const FOOT='Published online by the school. Opened with the student Result Code.',SCHOOL_FOOT='Published by the school.';
export function finalSheet(report,ids,draft){
 // printFor refuses the published layout for a student with incomplete marks: keep the marked draft then.
 let sheets;try{sheets=ids.map(id=>report.printFor(id,{published:true}))}catch{return draft()}
 if(sheets.some(s=>s?.published!==true))return draft();
 if(sheets.length===1)return {...sheets[0],html:sheets[0].html.replace(FOOT,SCHOOL_FOOT)};
 const pair=draft();if(!pair.ready)return pair;
 const body=sheets.map(s=>s.html.match(/<main class="sheet"[^>]*>[\s\S]*<\/main>/)?.[0]);
 const at=pair.html.indexOf('<div class="terminal-pair">');
 if(body.some(b=>!b)||at<0)return pair;
 return {...pair,published:true,html:pair.html.slice(0,at).replace('<title>Grade Sheet Preview</title>','<title>Grade Sheet</title>')+'<div class="terminal-pair">'+body.join('').replaceAll(FOOT,SCHOOL_FOOT)+'</div></body></html>'};
}
