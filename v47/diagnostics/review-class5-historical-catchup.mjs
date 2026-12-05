// Exact read-only Class 5 catch-up proposal. Original Firestore typed values
// are retained in the digest, including source subject, maxima and absence.
import {createHash} from 'node:crypto';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {isActiveEnrolledStudent} from '../student-enrollment-status.mjs';
const schoolId='300160003',oldName='Social Studies and Human Values Education',newName='Hamro Serofero';
const str=stringValue=>({stringValue});
const canonical=x=>Array.isArray(x)?x.map(canonical):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,canonical(x[k])])):x;
const json=x=>JSON.stringify(canonical(x)),eq=(a,b)=>json(a)===json(b);
const value=x=>x?.stringValue??null;
const grade=x=>String(x??'').trim().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).replace(/^(class|कक्षा)\s*/i,'');
function decode(x){
 if(!x||Object.keys(x).length!==1)throw Error('Typed metadata required');
 if('stringValue'in x)return x.stringValue;
 if('integerValue'in x){const n=Number(x.integerValue);if(!Number.isSafeInteger(n))throw Error('Invalid integer');return n}
 if('doubleValue'in x&&Number.isFinite(x.doubleValue))return x.doubleValue;
 if('booleanValue'in x)return x.booleanValue;
 if('nullValue'in x)return null;
 if('arrayValue'in x)return (x.arrayValue.values??[]).map(decode);
 if('mapValue'in x)return Object.fromEntries(Object.entries(x.mapValue.fields??{}).map(([k,v])=>[k,decode(v)]));
 throw Error('Unsupported field');
}
const read=(f,keys)=>Object.fromEntries(keys.filter(k=>Object.hasOwn(f,k)).map(k=>[k,decode(f[k])]));
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_:-]{1,256}$/.test(x);
function buildClass5HistoricalCatchup({source,target,sourceClasses,targetClasses,subjects,settings,students,exams},expected=19){
 const maps=[source,target,sourceClasses,targetClasses,subjects,settings,students,exams],caps=[800,800,250,250,250,250,250,100];
 if(maps.some((m,i)=>!(m instanceof Map)||m.size>caps[i])||!Number.isSafeInteger(expected)||expected<1||expected>19)throw Error('Bounded review only');
 for(const m of [target,targetClasses,subjects,settings,students,exams])for(const f of m.values())if(!eq(f.schoolId,str(schoolId)))throw Error('Foreign target');
 for(const m of [source,sourceClasses])for(const f of m.values())if(f.schoolId!==undefined&&!eq(f.schoolId,str(schoolId)))throw Error('Foreign source');
 const original=[...sourceClasses].filter(([,f])=>grade(value(f.className))==='5'&&value(f.subject)===oldName&&f.active?.booleanValue!==false);
 if(original.length!==1)throw Error('Original class identity not unique');
 const [classRecordId,originalClass]=original[0],migratedClass=targetClasses.get(classRecordId);
 if(!migratedClass||grade(value(migratedClass.className))!=='5'||value(migratedClass.subject)!==newName||migratedClass.active?.booleanValue===false||decode(originalClass.creditHour)!==8||decode(migratedClass.creditHour)!==8)throw Error('Class lineage changed');
 const linked=[...subjects].filter(([,s])=>value(s.class)==='5'&&s.active?.booleanValue===true&&Array.isArray(s.sourceClassRecordIds?.arrayValue?.values)&&decode(s.sourceClassRecordIds).includes(classRecordId));
 if(linked.length!==1)throw Error('Subject lineage ambiguous');
 const [subjectId,subject]=linked[0];
 if(!safeId(subjectId)||value(subject.name)!==newName||decode(subject.creditHour)!==8||[...subjects.values()].filter(s=>value(s.class)==='5'&&s.active?.booleanValue===true&&value(s.name)===newName).length!==1)throw Error('Subject identity changed');
 const configs=[...settings].filter(([,s])=>value(s.classId)==='5'&&value(s.subjectId)===subjectId&&value(s.examId)==='1st');
 if(configs.length!==1||configs[0][0]!=='5_'+subjectId+'_1st'||configs[0][1].active?.booleanValue!==true)throw Error('Active exact Settings required');
 const [settingsId,settingsFields]=configs[0],cfg=read(settingsFields,['schoolId','classId','subjectId','examId','active','components']);
 if(cfg.components.length!==2||!cfg.components.some(c=>c.name==='No. of Learning Achievement'&&c.fullMarks===30)||!cfg.components.some(c=>c.name==='Obtained Learning Achievement'&&c.fullMarks===120))throw Error('Reviewed Settings changed');
 const roster=[...students].filter(([,s])=>value(s.class)==='5'&&isActiveEnrolledStudent(read(s,['active','status','isActive','enrollmentStatus']))).map(([id])=>id);
 const missing=[...source].filter(([id])=>!target.has(id));
 if(missing.length!==expected||roster.length!==expected)throw Error('Roster or missing scope changed');
 const candidates=[],rows=[],seen=new Set(),examIds=new Set();
 for(const [id,f] of missing){
  const studentId=value(f.studentId),examId=value(f.examId),exam=exams.get(examId);
  if(!safeId(id)||grade(value(f.className))!=='5'||value(f.subject)!==oldName||value(f.academicYear)!=='2083'||value(f.termKey)!=='first'||value(f.assessmentType)!=='learning-achievement'||!roster.includes(studentId)||seen.has(studentId)||!exam||value(exam.class)!=='5'||value(exam.term)!=='1st'||value(exam.academicYear)!=='2083')throw Error('Original marks scope mismatch');
  if([...target.values()].some(t=>value(t.studentId)===studentId&&value(t.class)==='5'&&value(t.term)==='1st'&&(value(t.subjectId)===subjectId||[oldName,newName].includes(value(t.subject)))))throw Error('Existing equivalent target mark');
  const additions={schoolId:str(schoolId),class:str('5'),term:str('1st'),subjectId:str(subjectId)};
  for(const [k,v] of Object.entries(additions))if(f[k]!==undefined&&!eq(f[k],v))throw Error('Original field collision');
  candidates.push({id,fields:{...f,...additions}});rows.push(read(f,['studentId','examId','academicYear','isAbsent','scores','totalObtained','totalFullMarks']));seen.add(studentId);examIds.add(examId);
 }
 if(examIds.size!==1)throw Error('Multiple exams');
 const result=prepareLegacyDraftPrefill({settings:cfg,studentIds:roster,history:{schoolId,classId:'5',subjectId,term:'1st',rows,readOnly:true,publicationAllowed:false}});
 if(result.loaded!==expected||result.skipped!==0||seen.size!==roster.length)throw Error('Original prefill incomplete');
 const absent=rows.filter(r=>r.isAbsent).length;
 if(expected===19&&(absent!==3||rows.some(r=>r.isAbsent?r.totalFullMarks!==0:r.totalFullMarks!==40)))throw Error('Reviewed historical denominators changed');
 const ordered=candidates.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const digest=createHash('sha256').update(json({schema:'v47-class5-lineage-catchup-v1',schoolId,sourceClass:{id:classRecordId,fields:originalClass},targetClass:migratedClass,subject:{id:subjectId,fields:subject},settings:{id:settingsId,fields:settingsFields},exam:{id:[...examIds][0],fields:exams.get([...examIds][0])},roster:[...roster].sort(),creates:ordered})).digest('hex');
 return {summary:{schoolId,classId:'5',term:'1st',originalSubject:oldName,currentSubject:newName,candidates:ordered.length,validPrefill:result.loaded,absent,creditHour:8,configuredMaxima:[30,120],sourceDenominators:[0,40],digest,readOnly:true,requiresExplicitApproval:true,writeAuthorized:false,publicationAuthorized:false},creates:ordered};
}

export function reviewClass5HistoricalCatchup(input,expected=19){return buildClass5HistoricalCatchup(input,expected).summary}
// Only the exact approved operation can retrieve the private create plan.
// Never serialize this return value to logs, CI artifacts, or repository files.
export function approvedClass5CreatePlan(input,digest){
 const plan=buildClass5HistoricalCatchup(input);
 if(digest!=='2f0b8b0ae68fa879d952e422116ee1f029445c527d92d8bbd8cc81ef67cbed11'||plan.summary.digest!==digest||plan.creates.length!==19)throw Error('Approved digest changed');
 return plan;
}
