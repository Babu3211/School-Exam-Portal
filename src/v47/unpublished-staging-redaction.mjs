// Trusted maintenance candidate: remove only a pupil's rows from UNPUBLISHED
// staging. Never repair, replace or publish a committed official result.
import {sameMarkJson} from '../../v47/mark-json-equality.mjs';
import {validSchoolClass} from '../../v47/class-catalog.mjs';
import {validateSchoolId} from '../../v47/school-paths.mjs';
const id=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
const digest=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x);
const terms=new Set(['weekly','monthly','1st','2nd','3rd','final']);
const scopeKeys=['schoolId','publicationId','classId','subjectId','examId','digest'];
const pageFormat='smss-v47-staged-page-v1',redactedFormat='smss-v47-redacted-staged-page-v1';
const exact=(o,keys)=>Object.keys(o).sort().join(',')===[...keys].sort().join(',');
const fail=()=>{throw Error('Unreviewed staging or committed publication; no deletion candidate')};
export function planUnpublishedStagingStudentRedaction({schoolId,studentId,records}){
 if(!id(studentId))fail();
 return planStaging({schoolId,records,studentId,kind:'student'});
}
export function planUnpublishedStagingSubjectDeletion({schoolId,classId,subjectId,records}){
 if(!validSchoolClass(classId)||!id(subjectId))fail();
 return planStaging({schoolId,records,classId,subjectId,kind:'subject'});
}
export function planUnpublishedStagingExamDeletion({schoolId,examId,records}){
 if(!terms.has(examId))fail();
 return planStaging({schoolId,records,examId,kind:'exam'});
}
function planStaging({schoolId,studentId,classId,subjectId,examId,records,kind}){
 validateSchoolId(schoolId);
 if(!Array.isArray(records)||records.length>10000)fail();
 const root='schools/'+schoolId+'/',groups=new Map(),committed=new Set(),seen=new Set();
 const hasStaging=records.some(r=>typeof r?.path==='string'&&r.path.startsWith(root+'marks_staging/'));
 for(const r of records){
  if(typeof r?.path!=='string'||!r.path.startsWith(root)||r.data?.schoolId!==schoolId||seen.has(r.path))fail();
  seen.add(r.path);
  const p=r.path.split('/'),d=r.data,c=p[2];
  if(hasStaging&&['official_marks_pointers','official_marks_publications','official_marks_audit','official_read_views'].includes(c)){
   if(!id(d.publicationId))fail();committed.add(d.publicationId);
   if(d.previousPublicationId!==undefined&&d.previousPublicationId!==null){if(!id(d.previousPublicationId))fail();committed.add(d.previousPublicationId);}
  }
  if(c!=='marks_staging')continue;
  if(!id(p[3])||p[3].length<8||d.publicationId!==p[3]||!validSchoolClass(d.classId)||!id(d.subjectId)||!terms.has(d.examId)||!digest(d.digest))fail();
  const g=groups.get(p[3])??{pages:[],manifest:null,scope:Object.fromEntries(scopeKeys.map(k=>[k,d[k]]))};
  if(!sameMarkJson(g.scope,Object.fromEntries(scopeKeys.map(k=>[k,d[k]]))))fail();
  groups.set(p[3],g);
  if(p.length===4){
   if(g.manifest||d.format!=='smss-v47-verified-staging-manifest-v1'||d.state!=='staged_verified_not_published'||d.writeAuthorized!==false||d.publicationAllowed!==false||!Number.isSafeInteger(d.rosterCount)||d.rosterCount<1||d.rosterCount>1500||d.batchCount!==Math.ceil(d.rosterCount/100))fail();
   g.manifest=r;continue;
  }
  if(p.length!==6||p[4]!=='batches'||!Number.isInteger(d.index)||d.index<0||d.index>14||p[5]!=='b'+String(d.index).padStart(4,'0')||![pageFormat,redactedFormat].includes(d.format)||!exact(d,[...scopeKeys,'format','index','count','firstStudentId','lastStudentId','entries'])||!Array.isArray(d.entries)||d.entries.length<1||d.entries.length>100||d.count!==d.entries.length||d.firstStudentId!==d.entries[0]?.studentId||d.lastStudentId!==d.entries.at(-1)?.studentId)fail();
  for(let i=0;i<d.entries.length;i++){
   const e=d.entries[i];
   if(!e||!exact(e,['studentId','isAbsent','values','totalObtained'])||!id(e.studentId)||i>0&&d.entries[i-1].studentId>=e.studentId||typeof e.isAbsent!=='boolean'||!Number.isFinite(e.totalObtained)||e.totalObtained<0||e.isAbsent&&(e.values!==null||e.totalObtained!==0)||!e.isAbsent&&(!e.values||typeof e.values!=='object'||Array.isArray(e.values)||Object.values(e.values).some(n=>!Number.isFinite(n)||n<0)))fail();
  }
  g.pages.push(r);
 }
 const mutations=[],handledPaths=[];
 for(const [publicationId,g] of groups){
  g.pages.sort((a,b)=>a.data.index-b.data.index);
  const ids=g.pages.flatMap(r=>r.data.entries.map(e=>e.studentId));
  if(new Set(ids).size!==ids.length||ids.some((v,i)=>i>0&&ids[i-1]>=v))fail();
  const manifest=g.manifest?.data;
  if(manifest&&(g.pages.length!==manifest.batchCount||ids.length!==manifest.rosterCount||g.pages.some((r,i)=>r.data.index!==i||r.data.format!==pageFormat)))fail();
  if(kind==='subject'&&g.scope.subjectId===subjectId&&g.scope.classId!==classId)fail();
  const affected=kind==='student'?ids.includes(studentId):kind==='subject'?g.scope.subjectId===subjectId&&g.scope.classId===classId:g.scope.examId===examId;
  // All committed records remain outside this candidate, even if only the
  // historical staging pages contain the selected pupil.
  if(affected&&committed.has(publicationId))fail();
  if(committed.has(publicationId))continue;
  handledPaths.push(...g.pages.map(r=>r.path),...(g.manifest?[g.manifest.path]:[]));
  if(!affected)continue;
  if(g.manifest)mutations.push({path:g.manifest.path,operation:'delete'});
  if(kind!=='student'){for(const r of g.pages)mutations.push({path:r.path,operation:'delete'});continue;}
  for(const r of g.pages){
   const d=r.data,entries=d.entries.filter(e=>e.studentId!==studentId);
   if(!entries.length)mutations.push({path:r.path,operation:'delete'});
   else mutations.push({path:r.path,operation:'replace',data:{...d,format:redactedFormat,entries,count:entries.length,firstStudentId:entries[0].studentId,lastStudentId:entries.at(-1).studentId}});
  }
 }
 return {mutations,handledPaths,writeAuthorized:false,publicationAllowed:false};
}
