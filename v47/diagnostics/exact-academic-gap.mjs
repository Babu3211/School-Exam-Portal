// Aggregate-only diagnostic. Never emits document IDs, names, marks or a write plan.
import {isDeepStrictEqual} from 'node:util';
const SCHOOL='300160003';
const text=v=>v?.stringValue??v?.integerValue??null;
const norm=v=>String(v??'').normalize('NFC').trim().toLowerCase().replace(/\s+/g,' ');
const grade=v=>norm(v).replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(class|कक्षा)\s*/,'');
const terms={first:'1st',second:'2nd',third:'3rd',annual:'final','1st':'1st','2nd':'2nd','3rd':'3rd',final:'final'};
const termOf=v=>Object.hasOwn(terms,v)?terms[v]:null;
const allowedClass=c=>/^(?:[1-9]|1[012]|ecd|lkg|ukg)$/.test(c);
const originalFields=(s,t)=>Object.keys(s).every(k=>Object.hasOwn(t,k)&&isDeepStrictEqual(s[k],t[k]));
function subject(v){const n=norm(v);return ['स्थानीय','स्थानीय विषय','local','local subject','हाम्रो धुनिबेँशी','hamro dhunibeshi','hamro dhunibesi'].includes(n)?'हाम्रो धुनिबेँशी':n}
function identity(name,f){
 const year=text(f.academicYear),c=grade(text(f.className)),section=norm(text(f.section));
 if(year!=='2083'||!allowedClass(c))return null;
 if(name==='marks'){
  const exam=text(f.examId),term=termOf(text(f.termKey)),student=text(f.studentId),sub=subject(text(f.subject)),kind=text(f.assessmentType);
  if(!exam||!term||!student||!sub||!kind)return null;
  return JSON.stringify([year,c,section,exam,term,student,sub,kind]);
 }
 if(name==='attendance'){
  const date=text(f.date),type=text(f.attendanceType),sub=norm(text(f.subject));
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date??'')||!['daily','subject'].includes(type)||type==='subject'&&!sub)return null;
  return JSON.stringify([year,c,section,date,type,type==='subject'?sub:'']);
 }
 return null;
}
function index(name,map){
 const out=new Map();
 for(const [id,f] of map){const key=identity(name,f);if(key!==null){const a=out.get(key)??[];a.push(id);out.set(key,a)}}
 return out;
}
export function compareExactAcademicGap({schoolId,name,source,target}){
 if(schoolId!==SCHOOL||!['marks','attendance','classes','school_public_branding','cdc_observations'].includes(name)||!(source instanceof Map)||!(target instanceof Map)||source.size>1000||target.size>1000)throw Error('Bounded school inventory required');
 for(const [map,destination] of [[source,false],[target,true]])for(const [id,f] of map){
  if(typeof id!=='string'||!id||id.includes('/')||!f||typeof f!=='object'||Array.isArray(f)||((destination||Object.hasOwn(f,'schoolId'))&&f.schoolId?.stringValue!==schoolId))throw Error('Inventory scope mismatch');
 }
 const checkIdentity=['marks','attendance'].includes(name),si=index(name,source),ti=index(name,target);
 const summary={source:source.size,target:target.size,sameIdPreserved:0,sameIdChanged:0,missingId:0,alternateIdPreserved:0,alternateIdConflict:0,ambiguousIdentity:0,unverifiedIdentity:0,noMatchingIdentity:0,notComparedByIdentity:0,targetOnlyId:0,byClassTerm:{},writeAuthorized:false};
 for(const [id,f] of source){
  if(target.has(id)){summary[originalFields(f,target.get(id))?'sameIdPreserved':'sameIdChanged']++;continue}
  summary.missingId++;
  if(name==='marks'){const c=grade(text(f.className)),term=termOf(text(f.termKey));const label=text(f.academicYear)==='2083'&&allowedClass(c)&&term?c+'/'+term:'unverified';summary.byClassTerm[label]=(summary.byClassTerm[label]??0)+1;}
  if(!checkIdentity){summary.notComparedByIdentity++;continue}
  const key=identity(name,f);
  if(key===null){summary.unverifiedIdentity++;continue}
  const matches=ti.get(key)??[];
  if(si.get(key).length!==1||matches.length>1){summary.ambiguousIdentity++;continue}
  if(matches.length===0){summary.noMatchingIdentity++;continue}
  summary[originalFields(f,target.get(matches[0]))?'alternateIdPreserved':'alternateIdConflict']++;
 }
 for(const id of target.keys())if(!source.has(id))summary.targetOnlyId++;
 if(summary.sameIdPreserved+summary.sameIdChanged+summary.missingId!==source.size||summary.sameIdPreserved+summary.sameIdChanged+summary.targetOnlyId!==target.size||summary.alternateIdPreserved+summary.alternateIdConflict+summary.ambiguousIdentity+summary.unverifiedIdentity+summary.noMatchingIdentity+summary.notComparedByIdentity!==summary.missingId)throw Error('Count invariant');
 return summary;
}

// Exact Class 3 First Term slice of the same common-time inventory.
// Only bounded subject labels and counts are exposed. The full comparison
// remains authoritative for record identity; no values or student IDs leave CI.
export function compareClass3FirstTermSubjects({schoolId,source,target}){
 if(schoolId!==SCHOOL||!(source instanceof Map)||!(target instanceof Map)||source.size>1000||target.size>1000)throw Error('Bounded school inventory required');
 const select=(map,destination)=>{
  const result=new Map();let unclassified=0;
  for(const [id,f] of map){
   if(!f||typeof f!=='object'||((destination||Object.hasOwn(f,'schoolId'))&&f.schoolId?.stringValue!==schoolId))throw Error('Inventory scope mismatch');
   const c=grade(text(f.className)??text(f.class)),term=termOf(text(f.termKey)??text(f.term)),year=text(f.academicYear);
   if(c!=='3'||term!=='1st')continue;
   if(year!=='2083'){unclassified++;continue;}
   const label=subject(text(f.subject));
   if(!label||label.length>100||/[\u0000-\u001f\u007f]/.test(label)){unclassified++;continue;}
   if(!result.has(label))result.set(label,new Map());
   result.get(label).set(id,f);
  }
  return {result,unclassified};
 };
 const a=select(source,false),b=select(target,true);
 const names=[...new Set([...a.result.keys(),...b.result.keys()])].sort();
 if(names.length>30)throw Error('Class 3 subject inventory cap');
 const subjects=names.map(name=>{
  const report=compareExactAcademicGap({schoolId,name:'marks',source:a.result.get(name)??new Map(),target:b.result.get(name)??new Map()});
  return {subject:name,sourceRecords:report.source,targetRecords:report.target,sameIdPreserved:report.sameIdPreserved,sameIdChanged:report.sameIdChanged,alternateIdPreserved:report.alternateIdPreserved,alternateIdConflict:report.alternateIdConflict,sourceMissingIdentity:report.noMatchingIdentity,ambiguousIdentity:report.ambiguousIdentity,unverifiedIdentity:report.unverifiedIdentity,targetOnlyId:report.targetOnlyId};
 });
 return {classId:'3',term:'1st',academicYear:'2083',subjects,sourceUnclassified:a.unclassified,targetUnclassified:b.unclassified,writeAuthorized:false,publicationAuthorized:false};
}
