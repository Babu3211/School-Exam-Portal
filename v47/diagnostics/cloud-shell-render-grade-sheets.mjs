// Read-only: render V47 Grade Sheets and Grade Ledger from live V47 data with the app's
// own report functions, into ~/grade-sheets/<term>/class-<n>/ for review. No writes.
// Usage: node v47/diagnostics/cloud-shell-render-grade-sheets.mjs [term=1st] [classes=1-10]
import {execFileSync} from 'node:child_process';
import {mkdirSync,writeFileSync} from 'node:fs';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {selectConfiguredLegacyReportSubjects,filterLegacyReportMarksToConfiguredSubjects} from '../legacy-grade-report-subject-scope.mjs';
import {prepareLegacyGradeReport} from '../legacy-grade-report-preview.mjs';
import {isActiveEnrolledStudent} from '../student-enrollment-status.mjs';
const P='smss-exam-portal-v47',SID='300160003';
const term=process.argv[2]??'1st',classes=(process.argv[3]??'1,2,3,4,5,6,7,8,9,10').split(',');
const tok=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
const H={Authorization:'Bearer '+tok,'x-goog-user-project':P};
const base=`https://firestore.googleapis.com/v1/projects/${P}/databases/(default)/documents/schools/${SID}`;
const dec=v=>!v||typeof v!=='object'?undefined:'stringValue' in v?v.stringValue:'integerValue' in v?Number(v.integerValue):'doubleValue' in v?Number(v.doubleValue):'booleanValue' in v?v.booleanValue:'nullValue' in v?null:'timestampValue' in v?v.timestampValue:'mapValue' in v?Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,dec(x)])):'arrayValue' in v?(v.arrayValue.values??[]).map(dec):undefined;
async function list(c){const out=[];let t='';do{const r=await fetch(base+'/'+c+'?pageSize=300'+(t?'&pageToken='+encodeURIComponent(t):''),{headers:H});if(r.status!==200)throw Error(c+' HTTP '+r.status);const j=await r.json();for(const d of j.documents??[])out.push({id:d.name.split('/').pop(),...Object.fromEntries(Object.entries(d.fields??{}).map(([k,v])=>[k,dec(v)]))});t=j.nextPageToken}while(t);return out}
const get=async p=>{const r=await fetch(base+(p?'/'+p:''),{headers:H});if(r.status===404)return null;if(r.status!==200)throw Error(p+' HTTP '+r.status);const j=await r.json();return Object.fromEntries(Object.entries(j.fields??{}).map(([k,v])=>[k,dec(v)]))};
const [registry,profile,subjects,settings,marks,students]=await Promise.all([get(''),get('school_settings/profile'),list('subjects'),list('mark_settings'),list('marks'),list('students')]);
const school={nameEnglish:profile?.nameEnglish||registry.name,nameNepali:profile?.nameNepali||'',addressEnglish:profile?.addressEnglish||'',addressNepali:profile?.addressNepali||''};
const root=join(homedir(),'grade-sheets',term);mkdirSync(root,{recursive:true});
const index=['<meta charset="utf-8"><h1>Grade Sheets — '+term+'</h1><ul>'];
for(const cls of classes){
 try{
  const reg=subjects.filter(s=>s.class===cls);
  const sets=settings.filter(s=>s.classId===cls&&s.examId===term).map(s=>({id:s.id,data:s}));
  const subs=selectConfiguredLegacyReportSubjects({schoolId:SID,classNo:cls,term,registeredSubjects:reg,settingsDocs:sets});
  const roster=students.filter(s=>s.class===cls&&isActiveEnrolledStudent(s)).sort((a,b)=>String(a.rollNo??'').localeCompare(String(b.rollNo??''),undefined,{numeric:true})||String(a.name).localeCompare(String(b.name)));
  const classMarks=marks.filter(m=>m.class===cls&&m.term===term);
  const {records,excludedCount}=filterLegacyReportMarksToConfiguredSubjects({subjects:subs,records:classMarks});
  const exams=[...new Set(records.map(r=>r.examId))];
  if(exams.length!==1)throw Error('exam ids '+JSON.stringify(exams));
  const missing=subs.map(s=>[s.name,roster.length-records.filter(r=>r.subject&&r.subjectId===s.id||(!r.subjectId&&r.subject===s.name)).length]).filter(x=>x[1]);
  const r=prepareLegacyGradeReport({schoolId:SID,school,classNo:cls,term,examId:exams[0],students:roster,subjects:subs,records});
  const dir=join(root,'class-'+cls);mkdirSync(dir,{recursive:true});
  writeFileSync(join(dir,'ledger.html'),r.ledger);
  const links=[];
  for(const st of roster){writeFileSync(join(dir,st.id+'.html'),r.printFor(st.id));links.push('<li><a href="'+st.id+'.html">'+(st.rollNo??'')+' '+st.name+'</a></li>')}
  writeFileSync(join(dir,'index.html'),'<meta charset="utf-8"><h2>Class '+cls+'</h2><p><a href="ledger.html">Grade Ledger</a></p><ol>'+links.join('')+'</ol>');
  index.push('<li><a href="class-'+cls+'/index.html">Class '+cls+'</a> — '+roster.length+' students, '+subs.length+' subjects</li>');
  console.log('CLASS',cls,'OK students',roster.length,'subjects',subs.length,'excluded marks',excludedCount,missing.length?'missing '+JSON.stringify(missing):'');
 }catch(e){console.log('CLASS',cls,'NOT READY:',e.message,e.missingSubjectNames?JSON.stringify(e.missingSubjectNames):'');index.push('<li>Class '+cls+' — '+e.message+'</li>')}
}
writeFileSync(join(root,'index.html'),index.join('')+'</ul>');
console.log('WRITTEN:',root,'— READ ONLY, NO WRITES');
