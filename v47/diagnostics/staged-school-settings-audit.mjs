// Authorized Cloud Shell operator only. GET requests to the target school;
// no Firebase Admin write API, source reads, Auth export or credential logs.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {createRequire} from 'node:module';
import {validSchoolClass,SCHOOL_CLASSES} from '../class-catalog.mjs';
import {mkdtemp,writeFile} from 'node:fs/promises';
import {homedir} from 'node:os';
import {join} from 'node:path';
import {excelWorkbook} from '../excel-workbook.mjs';
import {auditAllTermSettingsCoverage,auditEntrySettingsCoverage} from '../entry-settings-coverage.mjs';
import {prepareNewSubjectExamSettings} from '../create-subject-exam-settings.mjs';
import {previewV46MarkSettingsMigration,isLegacyPrimaryAchievement,legacySettingsSubjectKey as candidateKey,legacySettingsClassValue as classValue} from '../preview-v46-mark-settings-migration.mjs';
import {previewV46PrimaryAchievementSettings} from '../preview-v46-primary-achievement-settings.mjs';
import {prepareLegacyGradeReport} from '../legacy-grade-report-preview.mjs';
import {resolveScopedReportExam} from '../scoped-legacy-report-exam.mjs';
import {isActiveEnrolledStudent} from '../student-enrollment-status.mjs';
import {DISPLAY_NAME_FIELDS,buildDisplayRosterCandidate} from '../display-roster-candidate.mjs';
import {prepareNamedRosterBootstrap} from '../named-roster-bootstrap.mjs';
import {prepareObservationPortfolio,prepareIndicatorPortfolio} from '../primary-assessment-portfolio.mjs';
const project='smss-exam-portal-v47',terms=['1st','2nd','3rd','final'];
const classes=Array.from({length:10},(_,i)=>String(i+1));
const requireScope=sid=>{if(typeof sid!=='string'||!/^\d{5,20}$/.test(sid))throw Error('Invalid school ID')};
function decode(v){
 if(!v||typeof v!=='object'||Object.keys(v).length!==1)throw Error('Invalid Firestore value');
 if('stringValue'in v)return v.stringValue;
 if('booleanValue'in v)return v.booleanValue;
 if('integerValue'in v){const n=Number(v.integerValue);if(!Number.isSafeInteger(n))throw Error('Invalid integer');return n}
 if('doubleValue'in v){if(typeof v.doubleValue!=='number'||!Number.isFinite(v.doubleValue))throw Error('Invalid number');return v.doubleValue}
 if('nullValue'in v)return null;
 if('arrayValue'in v)return (v.arrayValue.values??[]).map(decode);
 if('mapValue'in v)return Object.fromEntries(Object.entries(v.mapValue.fields??{}).map(([k,x])=>[k,decode(x)]));
 throw Error('Unsupported masked field type');
}
export function decodeScopedDocument(doc,prefix){
 if(typeof doc?.name!=='string'||!doc.name.startsWith(prefix)||!doc.name.slice(prefix.length)||doc.name.slice(prefix.length).includes('/'))throw Error('Unexpected target document path');
 const fields=Object.fromEntries(Object.entries(doc.fields??{}).map(([k,v])=>[k,decode(v)]));
 const id=doc.name.slice(prefix.length);
 return {id,fields};
}
const groups={'1-3':['1','2','3'],'4-5':['4','5'],'6-8':['6','7','8'],'9-10':['9','10']};
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLocaleLowerCase('en'):'';
const termAliases=new Map(Object.entries({'1st':'1st','first':'1st','2nd':'2nd','second':'2nd','3rd':'3rd','third':'3rd','final':'final','annual':'final'}));
const termValue=v=>termAliases.get(norm(v));
const present=v=>v!==undefined&&v!==null&&v!=='';
const countBy=(rows,key)=>Object.fromEntries([...new Set(rows.map(key))].sort().map(k=>[k,rows.filter(r=>key(r)===k).length]));
// Count possible exact-name/class mappings, never assume a term or fan out a
// group setting to all exams. All raw labels, IDs, and scores stay in memory.
// Use existing V46/V47 subject aliases for candidate discovery only.
// Never replace a subject ID, assign a teacher or choose an exam from aliases.
function legacyCandidateRows({schoolId,subjects,settings}){
 const rows=[];
 for(const {id,fields:d} of settings){
  const group=typeof d.classGroup==='string'&&Object.hasOwn(groups,d.classGroup)?groups[d.classGroup]:null,specific=classValue(d.className);
  let kind='Unsupported scope',validComponents=0,candidates=[];
  if(group&&(!present(d.className)||specific&&group.includes(specific))&&typeof d.subject==='string'&&d.subject.trim()){
   const scope=specific?[specific]:group;
   const eligible=subjects.filter(r=>r.fields.active===true&&scope.includes(r.fields.class));
   const exact=eligible.filter(r=>norm(r.fields.name)===norm(d.subject));
   const aliases=eligible.filter(r=>candidateKey(r.fields.name,r.fields.class)&&candidateKey(r.fields.name,r.fields.class)===candidateKey(d.subject,r.fields.class));
   // Exact name is not sufficient when another alias in the same class could conflict.
   candidates=exact.length?[...new Map([...exact,...aliases].map(r=>[r.id,r])).values()]:aliases;
   if(!candidates.length)kind='No existing alias candidate';
   else if(new Set(candidates.map(r=>r.fields.class)).size!==candidates.length)kind='Ambiguous within class';
   else if(!specific&&candidates.length>1)kind='Group expansion review required';
   else{
    kind=exact.length?'Unique exact name/class candidate':'Unique existing alias candidate';
    for(const r of candidates)try{
     // The preview validator takes a term; a fixed validation-only sentinel
     // checks legacy components without declaring an actual term or producing a write.
     const args={schoolId,classId:r.fields.class,subjectId:r.id,examId:'1st',verifiedSubjectName:r.fields.name,legacy:{...d,subject:r.fields.name,...(specific?{className:specific}:{})}};
     (Number(r.fields.class)<=5&&isLegacyPrimaryAchievement(args.legacy)?previewV46PrimaryAchievementSettings:previewV46MarkSettingsMigration)(args);
     validComponents++;
    }catch{}
   }
  }
  rows.push({id,legacy:d,kind,validComponents,candidates,bucket:specific??'group or unknown'});
 }
 return rows;
}
export function summarizeLegacySubjectCandidates(args){
 const counts=legacyCandidateRows(args),classCounts={};
 const targetCounts=new Map();
 for(const {kind,validComponents,candidates,bucket} of counts){
  if(kind.startsWith('Unique ')&&validComponents===1&&candidates.length===1){
   const target=candidates[0].id;
   targetCounts.set(target,(targetCounts.get(target)??0)+1);
  }
  classCounts[bucket]??={records:0,uniqueCandidates:0,componentShapeValid:0};
  classCounts[bucket].records++;
  if(kind.startsWith('Unique '))classCounts[bucket].uniqueCandidates++;
  classCounts[bucket].componentShapeValid+=validComponents;
 }
 return {records:counts.length,classification:countBy(counts,r=>r.kind),componentShapeValid:counts.reduce((n,r)=>n+r.validComponents,0),distinctValidatedTargetSubjects:targetCounts.size,conflictingTargetSubjects:[...targetCounts.values()].filter(n=>n>1).length,byClass:classCounts,termAssigned:false,writeAuthorized:false};
}
// Preview a term-specific canonical settings shape without authorizing that
// term. The original source components/maxima are preserved; the primary
// derived Full Marks column is omitted only in the candidate schema.
function validatedCandidateSettings(row,schoolId,examId){
 const target=row.candidates[0],classId=target.fields.class,subjectId=target.id;
 const legacy={...row.legacy,subject:target.fields.name,...(row.bucket!=='group or unknown'?{className:row.bucket}:{})};
 const args={legacy,schoolId,classId,subjectId,examId,verifiedSubjectName:target.fields.name};
  let components;
  if(Number(classId)<=5&&isLegacyPrimaryAchievement(legacy)){
   const p=previewV46PrimaryAchievementSettings(args);
   components=[{key:'count',name:'No. of Learning Achievement',fullMarks:p.learningAchievementCount},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:p.obtainedAchievementMaximum}];
  }else{
   components=previewV46MarkSettingsMigration(args).settings.components;
  }
  return prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId,components});
}
function candidateIssue(row,candidate,schoolId){
 const isolated={...row,candidates:[candidate]};
 try{validatedCandidateSettings(isolated,schoolId,'1st');return 'Valid configured components'}
 catch(error){
  const legacy=row.legacy;
  if(Number(candidate.fields.class)<=5&&isLegacyPrimaryAchievement(legacy)){
   try{
    const p=previewV46PrimaryAchievementSettings({legacy:{...legacy,subject:candidate.fields.name,...(row.bucket!=='group or unknown'?{className:row.bucket}:{})},schoolId,classId:candidate.fields.class,subjectId:candidate.id,examId:'1st',verifiedSubjectName:candidate.fields.name});
    if(p.learningAchievementCount===0)return 'Zero achievement placeholder (not an entry setting)';
   }catch(e){
    if(e.message==='Primary learning-achievement derived full marks mismatch')return 'Primary count and maximum mismatch';
    if(e.message==='Primary legacy total mismatch')return 'Primary legacy total mismatch';
    if(e.message==='Invalid primary learning-achievement fields'||e.message==='Expected exactly three learning-achievement fields')return 'Invalid primary field structure';
   }
  }
  return 'Other invalid or unverified component structure';
 }
}
function termCompatibility(row,schoolId,examId){
 try{
  const target=row.candidates[0],classId=target.fields.class,subjectId=target.id;
  const settings=validatedCandidateSettings(row,schoolId,examId);
  const audit=auditEntrySettingsCoverage({schoolId,classId,examId,subjects:[{id:subjectId,name:target.fields.name,active:true}],settings:[settings]});
  return audit.rows[0].status==='Common settings valid'?'Schema compatible':audit.rows[0].status==='Configured settings valid'?'Configured settings valid':'Invalid candidate settings';
 }catch{return 'Invalid candidate settings'}
}
export function summarizeTermCompatibility({schoolId,subjects,settings}){
 const rows=legacyCandidateRows({schoolId,subjects,settings});
 const byTarget=new Map();
 for(const row of rows)if(row.kind.startsWith('Unique ')&&row.validComponents===1&&row.candidates.length===1){
  const id=row.candidates[0].id,group=byTarget.get(id)??[];group.push(row);byTarget.set(id,group);
 }
 // A collision is not resolved by picking the first or last record.
 const unique=[...byTarget.values()].filter(g=>g.length===1).map(g=>g[0]);
 const details=unique.map(row=>({row,statuses:Object.fromEntries(terms.map(t=>[t,termCompatibility(row,schoolId,t)]))}));
 const byTerm=Object.fromEntries(terms.map(t=>[t,countBy(details,r=>r.statuses[t])]));
 return {distinctSingleSourceSubjects:unique.length,conflictingTargets:[...byTarget.values()].filter(g=>g.length>1).length,byTerm,
  noCompatibleTerm:details.filter(r=>terms.every(t=>!['Schema compatible','Configured settings valid'].includes(r.statuses[t]))).length,
  termAssigned:false,writeAuthorized:false,iemisVerified:false};
}
// Review every registered subject, including group-only sources and overlaps.
// Never choose a group setting over a class-specific setting (or vice versa)
// without independently verified precedence. No term assignment or writes.
function registeredSubjectRows({schoolId,subjects,settings}){
 const rows=legacyCandidateRows({schoolId,subjects,settings});
 const active=subjects.filter(r=>r.fields.active===true&&classes.includes(r.fields.class));
 const byId=new Map(active.map(r=>[r.id,[]]));
 for(const row of rows)for(const candidate of row.candidates)if(byId.has(candidate.id))byId.get(candidate.id).push({row,candidate});
 return active.map(candidate=>{
  const sources=byId.get(candidate.id),classId=candidate.fields.class;
  let status='No candidate source',overlap='Not applicable';
  if(sources.length>1){
   status='Overlapping source records';
   if(sources.some(({row})=>row.kind==='Ambiguous within class'))overlap='Ambiguous subject identity';
   else{
    try{
     // Match the actual ordered labels and maxima, not totals or the IEMIS reference.
     // Preserve component ordering and labels exactly; no alias-based equivalence.
     const signatures=sources.map(({row})=>{
      const cfg=validatedCandidateSettings({...row,candidates:[candidate]},schoolId,'1st');
      return JSON.stringify(cfg.components.map(c=>[c.name,c.fullMarks]));
     });
     overlap=new Set(signatures).size===1?'Identical validated components':'Different configured components';
    }catch{overlap='Invalid or unverified source components'}
   }
  }
  else if(sources.length===1){
   const {row}=sources[0];
   if(row.kind==='Ambiguous within class')status='Ambiguous subject identity';
   else{
    const isolated={...row,candidates:[candidate]};
    const valid=termCompatibility(isolated,schoolId,'1st');
    status=valid==='Invalid candidate settings'?'Invalid source components':row.bucket==='group or unknown'?'Group source review required':'Single class source valid';
   }
  }
  return {classId,status,overlap,candidate,sources,issues:sources.map(({row})=>candidateIssue(row,candidate,schoolId))};
 });
}
export function summarizeRegisteredSubjectCoverage(args){
 const coverage=registeredSubjectRows(args);
 const overlaps=coverage.filter(r=>r.status==='Overlapping source records');
 return {registeredSubjects:coverage.length,classification:countBy(coverage,r=>r.status),
  overlapClassification:countBy(overlaps,r=>r.overlap),
  unresolvedSourceIssues:countBy(coverage.flatMap(r=>r.issues).filter(v=>v!=='Valid configured components'),v=>v),
  byClass:classes.map(classId=>({classId,counts:countBy(coverage.filter(r=>r.classId===classId),r=>r.status),overlaps:countBy(overlaps.filter(r=>r.classId===classId),r=>r.overlap)})),
  termAssigned:false,writeAuthorized:false};
}
function orphanAssignmentCandidates({subjects,assignments}){
 const ids=new Set(subjects.map(r=>r.id));
 return assignments.filter(r=>r.fields.subjectId!=='attendance'&&!ids.has(r.fields.subjectId)).map(r=>{
  const a=r.fields,labels=[a.subjectName,a.subject].filter(v=>typeof v==='string'&&v.trim());
  const label=labels.length&&new Set(labels.map(norm)).size===1?labels[0]:'';
  const key=label?candidateKey(label,a.classId):null;
  const matches=label?subjects.filter(r=>r.fields.class===a.classId&&r.fields.active===true&&
   (norm(r.fields.name)===norm(label)||!!key&&candidateKey(r.fields.name,a.classId)===key)):[];
  const status=labels.length&&!label?'Conflicting stored labels':!label?'No stored subject label':matches.length===1?'Unique label candidate':matches.length>1?'Ambiguous label candidate':'No matching class subject';
  return {r,label,matches,status};
 });
}
export function summarizeLegacySettings({schoolId,subjects,settings}){
 const results=[];
 for(const row of settings){
  // Do not treat malformed legacy metadata as a mapped setting.
  const d=row.fields,group=typeof d.classGroup==='string'&&Object.hasOwn(groups,d.classGroup)?groups[d.classGroup]:null,specific=classValue(d.className);
  const record={kind:'Unrecognized legacy structure',term:'Unspecified',candidates:0,validPreviews:0};
  const rawTerms=[d.examId,d.term,d.examName].filter(present),mapped=rawTerms.map(termValue);
  if(rawTerms.length)record.term=mapped.every(Boolean)&&new Set(mapped).size===1?mapped[0]:'Unresolved or conflicting';
  if(group&&typeof d.subject==='string'&&d.subject.trim()&&Array.isArray(d.components)){
   if(present(d.className)&&(!specific||!group.includes(specific)))record.kind='Class-specific identity conflict';
   else{
    const scope=specific?[specific]:group;
    const candidates=subjects.filter(r=>r.fields.active===true&&scope.includes(r.fields.class)&&norm(r.fields.name)===norm(d.subject));
    record.candidates=candidates.length;
    if(!candidates.length)record.kind='No exact registered subject';
    else if(new Set(candidates.map(r=>r.fields.class)).size!==candidates.length)record.kind='Ambiguous subject within class';
    else if(!terms.includes(record.term))record.kind='Explicit term review required';
    else if(!specific&&candidates.length>1)record.kind='Class-group expansion review required';
    else{
     record.kind='Invalid legacy components';
     for(const candidate of candidates)try{
      const classId=candidate.fields.class,legacy={...d,...(specific?{className:specific}:{})};
      const args={legacy,schoolId,classId,subjectId:candidate.id,examId:record.term,verifiedSubjectName:candidate.fields.name};
      (Number(classId)<=5&&isLegacyPrimaryAchievement(args.legacy)?previewV46PrimaryAchievementSettings:previewV46MarkSettingsMigration)(args);
      record.validPreviews++;
     }catch{}
     if(record.validPreviews===candidates.length)record.kind='Exact mapping preview only';
    }
   }
  }
  results.push(record);
 }
 return {records:results.length,classification:countBy(results,r=>r.kind),termClassification:countBy(results,r=>r.term),exactNameClassCandidates:results.reduce((n,r)=>n+r.candidates,0),validatedPreviews:results.reduce((n,r)=>n+r.validPreviews,0),writeAuthorized:false};
}
export function summarizeStagedSettings({schoolId,school,subjects,settings,members,assignments}){
 requireScope(schoolId);
 if(school?.id!==schoolId||typeof school.active!=='boolean')throw Error('Target registry identity mismatch');
 const check=(rows,cap)=>{if(!Array.isArray(rows)||rows.length>cap||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>r.fields?.schoolId!==schoolId))throw Error('Incomplete or foreign staged inventory')};
 check(subjects,1000);check(settings,4000);check(members,300);check(assignments,1000);
 const subjectsById=new Map(subjects.map(r=>[r.id,r.fields])),membersById=new Map(members.map(r=>[r.id,r.fields]));
 const activeSubjects=subjects.filter(r=>r.fields.active===true&&classes.includes(r.fields.class));
 const scoped=settings.filter(r=>classes.includes(r.fields.classId)&&typeof r.fields.subjectId==='string');
 const idMismatch=scoped.filter(r=>r.fields.id!==r.id).length;
 const recognized=scoped.filter(r=>r.fields.id===r.id&&r.id===r.fields.classId+'_'+r.fields.subjectId);
 const reports=classes.map(classId=>auditAllTermSettingsCoverage({schoolId,classId,subjects:activeSubjects.filter(r=>r.fields.class===classId).map(r=>({id:r.id,name:r.fields.name,active:true})),settings:recognized.filter(r=>r.fields.classId===classId&&r.fields.id===r.id).map(r=>r.fields)}));
 const matrix=reports.flatMap(r=>r.reports.map(t=>({classId:r.classId,term:t.examId,matched:t.matched,reviewRequired:t.reviewRequired,statusCounts:Object.fromEntries([...new Set(t.rows.map(x=>x.status))].sort().map(s=>[s,t.rows.filter(x=>x.status===s).length]))})));
 const badMembers=members.filter(r=>r.fields.uid!==r.id||!['school_admin','teacher','viewer'].includes(r.fields.role)||typeof r.fields.active!=='boolean').length;
 const assignmentReasons=assignments.map(r=>{const a=r.fields,m=membersById.get(a.uid),s=subjectsById.get(a.subjectId);
  if(typeof a.active!=='boolean')return 'Invalid active flag';
  if(r.id!==[schoolId,a.uid,a.classId,a.subjectId].join(':'))return 'Noncanonical assignment ID';
  if(!m||m.role!=='teacher'||m.uid!==a.uid)return 'Missing or wrong teacher membership';
  if(!validSchoolClass(a.classId))return 'Invalid assignment class';
  if(a.subjectId==='attendance')return a.active===true&&m.active!==true?'Teacher membership inactive':'Structurally valid attendance duty';
  if(!s)return 'Missing subject ID';
  if(s.class!==a.classId)return 'Subject registered to different class';
  if(a.active===true&&s.active!==true)return 'Inactive subject';
  if(a.active===true&&m.active!==true)return 'Teacher membership inactive';
  return 'Structurally valid';
 });
 const badAssignments=assignmentReasons.filter(r=>!['Structurally valid','Structurally valid attendance duty'].includes(r)).length;
 const legacySettings=settings.filter(r=>!recognized.includes(r));
 const legacyMapping=summarizeLegacySettings({schoolId,subjects,settings:legacySettings});
 const legacySubjectCandidates=summarizeLegacySubjectCandidates({schoolId,subjects,settings:legacySettings});
 return {schoolActive:school.active,activeClassSubjects:activeSubjects.length,totalSettings:settings.length,recognizedEntrySettings:recognized.length,settingsIdentityMismatches:idMismatch,otherOrLegacySettings:settings.length-recognized.length,matchedClassTermSubjects:matrix.reduce((n,r)=>n+r.matched,0),reviewClassTermSubjects:matrix.reduce((n,r)=>n+r.reviewRequired,0),members:members.length,activeAdmins:members.filter(r=>r.fields.role==='school_admin'&&r.fields.active===true&&r.fields.uid===r.id).length,invalidMemberRecords:badMembers,teacherAssignments:assignments.length,invalidAssignmentRecords:badAssignments,assignmentReviewReasons:countBy(assignmentReasons,r=>r),legacyMapping,legacySubjectCandidates,registeredSubjectCoverage:summarizeRegisteredSubjectCoverage({schoolId,subjects,settings:legacySettings}),orphanAssignmentReview:countBy(orphanAssignmentCandidates({subjects,assignments}),r=>r.status),termCompatibility:summarizeTermCompatibility({schoolId,subjects,settings:legacySettings}),matrix,writeAuthorized:false,liveIemisVerified:false,activationAuthorized:false};
}
// Optional private operator workbooks. No student records, scores, email,
// passwords, tokens, or raw data dumps; CI never creates these files.
export function buildLocalReviewWorkbooks(inputs){
 const result=summarizeStagedSettings(inputs);
 const {schoolId,subjects,settings,assignments}=inputs;
 const legacy=settings.filter(r=>!(classes.includes(r.fields.classId)&&terms.includes(r.fields.examId)&&typeof r.fields.subjectId==='string'));
 const candidates=legacyCandidateRows({schoolId,subjects,settings:legacy});
 const str=v=>typeof v==='string'?v:'';
 const components=d=>Array.isArray(d.components)?d.components.map(c=>str(c?.name)+' / '+(typeof c?.fullMarks==='number'?c.fullMarks:'?')).join(' | '):'';
 const targetCounts=new Map();
 for(const row of candidates)if(row.kind.startsWith('Unique ')&&row.validComponents===1&&row.candidates.length===1){
  const id=row.candidates[0].id;targetCounts.set(id,(targetCounts.get(id)??0)+1);
 }
 const rows=[];
 for(const r of candidates){
  const d=r.legacy;
  const choices=r.candidates.length?r.candidates:[null];
  const status=Object.fromEntries(terms.map(t=>[t,r.kind.startsWith('Unique ')&&r.validComponents===1&&r.candidates.length===1&&(targetCounts.get(r.candidates[0].id)??0)===1?termCompatibility(r,schoolId,t):'Review required']));
  if(rows.length+choices.length>50000)throw Error('Private review row limit exceeded');
  for(const choice of choices)rows.push([schoolId,r.id,str(d.classGroup),r.bucket,str(d.subject),components(d),r.kind,r.validComponents===1?'Shape valid':'Review required',choice?.fields.class??'',choice?.id??'',choice?.fields.name??'',choice&&(targetCounts.get(choice.id)??0)>1?'Conflicting legacy records':'',...terms.map(t=>status[t]),'', 'Review only; no term or write approved']);
 }
 const settingsBlob=excelWorkbook(['School ID','Legacy settings ID','Class group','Legacy class','Legacy subject','Saved component maxima','Candidate status','Component check','Candidate class','Candidate subject ID','Candidate subject','Target conflict','1st schema','2nd schema','3rd schema','Final schema','Approved term (operator review only)','Notice'],rows,{sheetName:'Legacy mapping review'});
 const assignmentRows=orphanAssignmentCandidates({subjects,assignments}).map(({r,label,matches,status})=>{
  const a=r.fields;
  return [schoolId,r.id,str(a.uid),str(a.classId),str(a.subjectId),label,matches.length,matches.length===1?matches[0].id:'',matches.length===1?matches[0].fields.name:'',status,'Review only — no teacher assignment authorized'];
 });
 const assignmentBlob=excelWorkbook(['School ID','Assignment ID','Teacher UID','Class','Missing subject ID','Stored subject label','Candidate count','Unique candidate ID','Unique candidate name','Review status','Notice'],assignmentRows,{sheetName:'Missing assignment IDs'});
 const coverageRows=registeredSubjectRows({schoolId,subjects,settings:legacy}).flatMap(({classId,status,overlap,candidate,sources,issues})=>(sources.length?sources:[null]).map((source,i)=>[schoolId,classId,candidate.id,candidate.fields.name,status,overlap,source?.row.id??'',source?str(source.row.legacy.subject):'',source?components(source.row.legacy):'',issues[i]??'No source','', 'Review only; preserve original settings']));
 const coverageBlob=excelWorkbook(['School ID','Class','Subject ID','Subject','Source status','Overlap comparison','Legacy settings ID','Legacy subject label','Original component maxima','Component validation','Approved source ID (operator review only)','Notice'],coverageRows,{sheetName:'Registered subject review'});
 return {settingsBlob,assignmentBlob,coverageBlob,settingsRows:rows.length,assignmentRows:assignmentRows.length,coverageRows:coverageRows.length,writeAuthorized:result.writeAuthorized};
}
// Existing migrated records, not a live source reconciliation or official result.
// Only aggregate counts and fixed status labels leave this process.
export async function summarizeMigratedReportCoverage({schoolId,school,students,subjects,exams,marks}){
 requireScope(schoolId);
 if(school?.id!==schoolId||school.active!==true)throw Error('Active school required for report coverage');
 const scoped=(rows,cap)=>{
  if(!Array.isArray(rows)||rows.length>cap||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!r.id||r.fields?.schoolId!==schoolId))throw Error('Incomplete or foreign staged inventory');
  return rows.map(r=>({...r.fields,id:r.id}));
 };
 const roster=scoped(students,2000),catalog=scoped(subjects,1000),historical=scoped(exams,500),records=scoped(marks,5000);
 const examById=new Map(historical.map(x=>[x.id,x]));
 const output=[];
 for(const classNo of ['1','6','9'])for(const term of ['1st','2nd','final']){
  const classStudents=roster.filter(x=>x.class===classNo),classSubjects=catalog.filter(x=>x.class===classNo);
  const matching=records.filter(x=>x.class===classNo&&x.term===term);
  const examIds=[...new Set([...historical.filter(x=>x.class===classNo&&x.term===term&&String(x.academicYear)==='2083'&&x.active!==false).map(x=>x.id),...matching.map(x=>x.examId)])].sort();
  const counts={classNo,term,students:classStudents.length,activeStudents:classStudents.filter(isActiveEnrolledStudent).length,subjects:classSubjects.length,records:matching.length,examCount:examIds.length,completePreviews:0,blockedExams:0,missingFullGridPairs:0,duplicatePairs:0,outsideGridRecords:0,unsupportedRecords:0};
  const studentIds=new Set(classStudents.map(x=>x.id)),subjectIds=new Set(classSubjects.map(x=>x.id));
  for(const examId of examIds){
   const subset=matching.filter(x=>x.examId===examId),pairs=new Set();
   for(const x of subset){
    if(!studentIds.has(x.studentId)||!subjectIds.has(x.subjectId)){counts.outsideGridRecords++;continue}
    const pair=JSON.stringify([x.studentId,x.subjectId]);
    if(pairs.has(pair))counts.duplicatePairs++;pairs.add(pair);
    if(!Array.isArray(x.scores))counts.unsupportedRecords++;
   }
   counts.missingFullGridPairs+=Math.max(0,classStudents.length*classSubjects.length-pairs.size);
   try{
    if(!subset.length||typeof examId!=='string')throw Error('Empty exam');
    const verified=await resolveScopedReportExam({schoolId,classNo,term,records:subset,readDocument:async path=>examById.get(path.split('/').at(-1))??null,assertCurrent:()=>{}});
    if(verified!==examId)throw Error('Wrong exam');
    const report=prepareLegacyGradeReport({schoolId,school:{nameEnglish:'Private diagnostic'},classNo,term,examId,students:classStudents,subjects:classSubjects,records:subset});
    if(report.previewOnly!==true||report.summary?.complete!==true||report.publicationAllowed!==false)throw Error('Unexpected preview');
    counts.completePreviews++;
   }catch{counts.blockedExams++}
  }
  output.push(counts);
 }
 return {schoolId,rows:output,recordsInInventory:records.length,readOnly:true,officialAssessmentApproved:false,liveIemisCompared:false,fullGridNote:'Full-grid missing pairs are diagnostic only; optional eligibility and inactive records require review.'};
}
// Only the previously configured V47 service-account secret is accepted in CI.
// This does not request extra IAM grants, nor expose tokens or raw fields.
export function validateTargetCredential(value){
 if(value?.type!=='service_account'||value.project_id!==project||typeof value.client_email!=='string'||typeof value.private_key!=='string')throw Error('Unexpected target credential');
 return value;
}
async function operatorToken(){
 const raw=process.env.V47_TARGET_AUDIT_CREDENTIAL;
 delete process.env.V47_TARGET_AUDIT_CREDENTIAL;
 if(process.env.GITHUB_ACTIONS==='true'){
  if(process.env.GITHUB_REF!=='refs/heads/smss-v47-multischool-work'||!raw)throw Error('Dedicated V47 audit branch and credential required');
  const requireAdmin=createRequire(new URL('../../v47-runtime/package.json',import.meta.url));
  const {cert}=requireAdmin('firebase-admin/app');
  return (await cert(validateTargetCredential(JSON.parse(raw))).getAccessToken()).access_token;
 }
 if(raw)throw Error('Use gcloud operator authentication outside CI');
 return execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8',stdio:['ignore','pipe','ignore'],timeout:30000}).trim();
}
export async function readMigratedReportCoverage({schoolId,list,registry,before,log=()=>{}}){
 requireScope(schoolId);
 if(before?.fields?.id!==schoolId||before.fields.active!==true)throw Error('Active school required for report coverage');
  // The report adapter does not require real names or registration numbers
  // for aggregate readiness. Do not fetch them in CI.
  const roster=await list('students',['schoolId','class','active'],2000);
  const students=roster.map((r,i)=>({id:r.id,fields:{...r.fields,name:'Diagnostic student '+(i+1)}}));
  log('Target student inventory read: OK; '+students.length+' documents');
  const exams=await list('exams',['schoolId','class','term','termKey','academicYear','active'],500);
  log('Target exam inventory read: OK; '+exams.length+' documents');
  const marks=await list('marks',['schoolId','class','term','termKey','academicYear','examId','studentId','subjectId','subject','scores','isAbsent','assessmentType','totalFullMarks','totalObtained'],5000);
  log('Target marks inventory read: OK; '+marks.length+' documents');
  // Credit is required by the exact existing report adapter; no default.
  const reportSubjects=await list('subjects',['schoolId','class','name','active','creditHour'],1000);
  log('Target report subject inventory read: OK; '+reportSubjects.length+' documents');
  const after=await registry();
  if(!before.updateTime||before.updateTime!==after.updateTime||before.fields.id!==schoolId||after.fields.id!==schoolId||after.fields.active!==true)throw Error('Registry changed during audit');
  const result=await summarizeMigratedReportCoverage({schoolId,school:after.fields,students,subjects:reportSubjects,exams,marks});
 return result;
}

export function summarizeClassSectionCoverage({schoolId,school,students,classNo='5'}){
 requireScope(schoolId);
 if(school?.id!==schoolId||school.active!==true)throw Error('Active school required for report coverage');
 if(!classes.includes(classNo)||!Array.isArray(students)||students.length>2000||new Set(students.map(x=>x.id)).size!==students.length||students.some(x=>!x.id||x.fields?.schoolId!==schoolId))throw Error('Incomplete or foreign staged inventory');
 const rows=students.filter(x=>String(x.fields.class)===classNo);
 const counts=new Map();let unknown=0,inactive=0;
 for(const {fields:f} of rows){
  if(!isActiveEnrolledStudent(f)){inactive++;continue}
  // Missing or blank means unknown; never infer the only section.
  if(typeof f.section!=='string'||!f.section.trim()||f.section.length>80){unknown++;continue}
  const label=f.section.trim();
  counts.set(label,(counts.get(label)??0)+1);
 }
 return {schoolId,classNo,students:rows.length,activeStudents:rows.length-inactive,inactiveOrInvalidActive:inactive,unknownSection:unknown,distinctRecordedSections:counts.size,sectionSizes:[...counts.values()].sort((a,b)=>a-b),allActiveStudentsHaveOneExplicitSection:rows.length>inactive&&unknown===0&&counts.size===1,readOnly:true,activationAuthorized:false,sourceDutyCompared:false};
}
// Build a compact class manifest candidate in memory from the exact V47
// student schema. Never write it or log IDs. This is not authority to Save.
function rosterManifestCandidates(schoolId,rows){
 requireScope(schoolId);
 if(!Array.isArray(rows)||rows.length>2000)throw Error('Incomplete or foreign staged inventory');
 const seen=new Set(),buckets=new Map(SCHOOL_CLASSES.map(c=>[c,{ids:[],inactive:0}]));
 for(const r of rows){
  if(typeof r?.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(r.id)||seen.has(r.id)||r.fields?.schoolId!==schoolId||!validSchoolClass(r.fields.class))throw Error('Incomplete or foreign staged inventory');
  seen.add(r.id);
  const b=buckets.get(r.fields.class);
  if(!isActiveEnrolledStudent(r.fields)){b.inactive++;continue;}
  b.ids.push(r.id);
 }
 return SCHOOL_CLASSES.map(classId=>{
  const b=buckets.get(classId);b.ids.sort();
  return {classId,ids:b.ids,inactive:b.inactive};
 });
}
export async function readRosterManifestAudit({schoolId,list,registry,before}){
 requireScope(schoolId);
 if(before?.fields?.id!==schoolId||before.fields.active!==true||!before.updateTime)throw Error('Active school required for report coverage');
 const fields=['schoolId','class','active'];
 const first=rosterManifestCandidates(schoolId,await list('students',fields,2000));
 const second=rosterManifestCandidates(schoolId,await list('students',fields,2000));
 const after=await registry();
 if(after?.fields?.id!==schoolId||after.fields.active!==true||after.updateTime!==before.updateTime)throw Error('Registry changed during audit');
 if(JSON.stringify(first)!==JSON.stringify(second))throw Error('Roster changed during audit');
 const byClass=first.map(({classId,ids,inactive})=>{
  const bytes=new TextEncoder().encode(JSON.stringify({schoolId,classId,version:1,ids})).length;
  return {classId,activeStudents:ids.length,inactiveOrInvalidActive:inactive,estimatedManifestJsonBytes:bytes,
   candidateWithinBounds:ids.length>0&&ids.length<=1500&&inactive===0&&bytes<=700000};
 });
 return {schoolId,byClass,totalActive:byClass.reduce((n,r)=>n+r.activeStudents,0),
  totalInactiveOrInvalid:byClass.reduce((n,r)=>n+r.inactiveOrInvalidActive,0),
  stableAcrossTwoReads:true,consistentSnapshot:false,writeAuthorized:false,manifestActivated:false,eligibilityVerified:false};
}
// Aggregate-only candidate audit, never prints names, IDs or document bodies.
export async function readDisplayRosterAudit({schoolId,list,registry,before}){
 requireScope(schoolId);
 if(before?.fields?.id!==schoolId||before.fields.active!==true||!before.updateTime)throw Error('Active school required for display roster audit');
 const fields=['schoolId','class','active',...DISPLAY_NAME_FIELDS];
 const collect=async()=>{
  const rows=await list('students',fields,2000);
  const base=rosterManifestCandidates(schoolId,rows);
  const active=rows.filter(r=>isActiveEnrolledStudent(r.fields));
  return base.map(({classId,ids,inactive})=>{
   const students=active.filter(r=>r.fields.class===classId).map(r=>({
    id:r.id,schoolId:r.fields.schoolId,class:r.fields.class,
    ...Object.fromEntries(['active',...DISPLAY_NAME_FIELDS].filter(key=>Object.hasOwn(r.fields,key)).map(key=>[key,r.fields[key]]))
   })).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
   // Compare selected private fields in memory; never include them in output.
   let candidate=null;
   try{candidate=buildDisplayRosterCandidate({schoolId,classId,students});}catch{}
   return {classId,ids,inactive,students,candidate};
  });
 };
 const first=await collect(),second=await collect();
 const after=await registry();
 if(after?.fields?.id!==schoolId||after.fields.active!==true||after.updateTime!==before.updateTime)throw Error('Registry changed during audit');
 // Compare the selected values, not the REST map's property order.
 if(JSON.stringify(first)!==JSON.stringify(second))throw Error('Display roster changed during audit');
 return {schoolId,byClass:first.map(({classId,ids,inactive,candidate})=>({classId,activeStudents:ids.length,inactiveOrInvalidActive:inactive,namesAndSizeValid:!!candidate,estimatedDisplayJsonBytes:candidate?new TextEncoder().encode(JSON.stringify(candidate)).length:null,candidateWithinBounds:ids.length>0&&inactive===0&&!!candidate})),stableAcrossTwoReads:true,consistentSnapshot:false,writeAuthorized:false,manifestActivated:false};
}
// Reuse the exact bootstrap schema validator. Full profile values remain
// in the authorized read-only process, never printed or written to artifacts.
export async function readNamedBootstrapEligibility({schoolId,list,registry,before}){
 requireScope(schoolId);
 if(before?.fields?.id!==schoolId||before.fields.active!==true||!before.updateTime)throw Error('Active school required for bootstrap eligibility');
 const rows=await list('students',null,2000);
 const existing=await list('class_roster_manifests',['classId'],15);
 const after=await registry();
 if(after?.fields?.id!==schoolId||after.fields.active!==true||after.updateTime!==before.updateTime)throw Error('Registry changed during audit');
 const byClass=SCHOOL_CLASSES.map(classId=>({classId,students:0,compatible:0,reconciliationRequired:0}));
 const seen=new Set();
 for(const row of rows){
  if(seen.has(row.id)||row.fields?.schoolId!==schoolId||!validSchoolClass(row.fields.class))throw Error('Incomplete or foreign staged inventory');
  seen.add(row.id);
  const group=byClass.find(c=>c.classId===row.fields.class);group.students++;
  try{prepareNamedRosterBootstrap({schoolId,students:[row]});group.compatible++;}
  catch{group.reconciliationRequired++;}
 }
 let wholeInventoryCompatible=false;
 try{prepareNamedRosterBootstrap({schoolId,students:rows});wholeInventoryCompatible=true;}catch{}
 return {schoolId,students:rows.length,byClass,compatible:byClass.reduce((n,c)=>n+c.compatible,0),reconciliationRequired:byClass.reduce((n,c)=>n+c.reconciliationRequired,0),wholeInventoryCompatible,existingManifestCount:existing.length,registryMode:['legacy','bootstrap','ready'].includes(before.fields.rosterManifestMode??'legacy')?(before.fields.rosterManifestMode??'legacy'):'unknown',consistentSnapshot:false,writeAuthorized:false,manifestActivated:false};
}
// Aggregate migrated evidence only. Reuse existing portfolio validators;
 // no marks generated, no private field values returned or logged.
export async function readPrimaryEvidenceAudit({schoolId,list,registry,before}){
 requireScope(schoolId);
 if(before?.fields?.id!==schoolId||before.fields.active!==true||!before.updateTime)throw Error('Active school required for evidence audit');
 const students=await list('students',['schoolId','class','active','section'],2000);
 const people=new Map(),byClass=Array.from({length:5},(_,i)=>({classId:String(i+1),activeStudents:0,studentsWithCurrentEvidence:0,currentObservations:0,currentIndicatorBlocks:0}));
 const currentStudents=new Set();
 for(const row of students){
  if(people.has(row.id)||row.fields?.schoolId!==schoolId||!validSchoolClass(row.fields.class))throw Error('Incomplete or foreign staged inventory');
  people.set(row.id,{...row.fields,id:row.id});
  const group=byClass.find(c=>c.classId===row.fields.class);
  if(group&&isActiveEnrolledStudent(row.fields))group.activeStudents++;
 }
 const ordinary=await list('cdc_observations',['schoolId','studentId','academicYear','className','section','subject','unit','topic','date','level','stage'],4000);
 const indicators=await list('cdc_serofero_indicators',['schoolId','studentId','academicYear','className','section','subject','unit','outcomeId','stage','date','indicators','usedTools'],4000);
 const summary={};
 for(const [name,records,validator,maxGrade,field] of [['observations',ordinary,prepareObservationPortfolio,5,'currentObservations'],['indicators',indicators,prepareIndicatorPortfolio,3,'currentIndicatorBlocks']]){
  const counts={total:records.length,current:0,historical:0,otherYear:0,missingYear:0,unmatchedStudent:0,outsideActiveClass:0,reviewRequired:0};
  const seen=new Set(),groups=new Map();
  for(const row of records){
   if(seen.has(row.id)||row.fields?.schoolId!==schoolId)throw Error('Incomplete or foreign staged inventory');
   seen.add(row.id);
   const d=row.fields;
   if(d.academicYear!=='2083'){if(d.academicYear===undefined||d.academicYear===null||d.academicYear==='')counts.missingYear++;else counts.otherYear++;continue}
   const student=people.get(d.studentId);
   if(!student){counts.unmatchedStudent++;continue}
   if(!isActiveEnrolledStudent(student)||!Array.from({length:maxGrade},(_,i)=>String(i+1)).includes(student.class)){counts.outsideActiveClass++;continue}
   const entries=groups.get(student.id)??[];entries.push({id:row.id,data:()=>d});groups.set(student.id,entries);
  }
  for(const [id,docs] of groups){
   const student=people.get(id);
   try{
    const report=validator({schoolId,grade:student.class,student,docs});
    counts.current+=report.rows.length;counts.historical+=report.historical;
    const group=byClass.find(c=>c.classId===student.class);group[field]+=report.rows.length;
    if(report.rows.length)currentStudents.add(id);
   }catch{counts.reviewRequired+=docs.length}
  }
  if(counts.total!==counts.current+counts.historical+counts.otherYear+counts.missingYear+counts.unmatchedStudent+counts.outsideActiveClass+counts.reviewRequired)throw Error('Evidence inventory count mismatch');
  summary[name]=counts;
 }
 for(const id of currentStudents)byClass.find(c=>c.classId===people.get(id).class).studentsWithCurrentEvidence++;
 const after=await registry();
 if(after?.fields?.id!==schoolId||after.fields.active!==true||after.updateTime!==before.updateTime)throw Error('Registry changed during audit');
 return {schoolId,byClass,...summary,consistentSnapshot:false,sourceV46Compared:false,officialAssessmentApproved:false,writeAuthorized:false};
}
async function main(){
 const sid=process.argv[2];requireScope(sid);
 const localReview=process.argv.length===4&&process.argv[3]==='--local-review';
 const reportCoverage=process.argv.length===4&&process.argv[3]==='--report-coverage';
 const sectionCoverage=process.argv.length===4&&process.argv[3]==='--section-coverage';
 const rosterManifestAudit=process.argv.length===4&&process.argv[3]==='--roster-manifest-audit';
 const displayRosterAudit=process.argv.length===4&&process.argv[3]==='--display-roster-audit';
 const bootstrapEligibility=process.argv.length===4&&process.argv[3]==='--bootstrap-eligibility';
 const primaryEvidenceAudit=process.argv.length===4&&process.argv[3]==='--primary-evidence-audit';
 if((process.argv.length!==3&&!localReview&&!reportCoverage&&!sectionCoverage&&!rosterManifestAudit&&!displayRosterAudit&&!bootstrapEligibility&&!primaryEvidenceAudit)||process.env.FIRESTORE_EMULATOR_HOST||localReview&&process.env.GITHUB_ACTIONS==='true')throw Error('Specify one target school ID; private review is local only');
 // The token remains in this process; never print it or put it in URLs.
 const token=await operatorToken();
 if(typeof token!=='string'||!token||/\s/.test(token))throw Error('Operator authentication unavailable');
 const base='https://firestore.googleapis.com/v1/projects/'+project+'/databases/(default)/documents/';
 const prefix='projects/'+project+'/databases/(default)/documents/schools/'+sid;
 const get=async(path,params)=>{
  const u=new URL(base+path);for(const [k,v] of params??[])u.searchParams.append(k,v);
  const res=await fetch(u,{method:'GET',headers:{Authorization:'Bearer '+token},redirect:'error',signal:AbortSignal.timeout(30000)});
  if(!res.ok)throw Error('Target read failed: HTTP '+res.status);
  return res.json();
 };
 const registry=async()=>{const d=await get('schools/'+sid,[['mask.fieldPaths','id'],['mask.fieldPaths','active'],['mask.fieldPaths','rosterManifestMode']]);if(d.name!==prefix)throw Error('Target registry path mismatch');return {fields:decodeScopedDocument(d,prefix.slice(0,-sid.length)).fields,updateTime:d.updateTime}};
 const before=await registry();
 console.log('V47 target registry read: OK; school active: '+String(before.fields.active));
 const list=async(name,fields,cap)=>{
  const out=[],tokens=new Set();let next;
  console.log('Target read starting: '+name);
  do{
   const params=[['pageSize','200'],...(fields??[]).map(f=>['mask.fieldPaths',f])];if(next)params.push(['pageToken',next]);
   const r=await get('schools/'+sid+'/'+name,params);
   try{out.push(...(r.documents??[]).map(d=>{
    if(!bootstrapEligibility||name!=='students')return decodeScopedDocument(d,prefix+'/'+name+'/');
    const scoped=decodeScopedDocument({...d,fields:{}},prefix+'/'+name+'/');
    return {...scoped,fields:Object.fromEntries(Object.entries(d.fields??{}).map(([k,v])=>{try{return [k,decode(v)]}catch{return [k,null]}}))};
   }))}catch{throw Error('Target '+name+' masked document decode failed')}
   if(out.length>cap)throw Error('Target inventory exceeds cap');
   next=r.nextPageToken;if(next){if(tokens.has(next))throw Error('Repeated page token');tokens.add(next)}
  }while(next);
  return out;
 };
 if(primaryEvidenceAudit){
  const result=await readPrimaryEvidenceAudit({schoolId:sid,list,registry,before});
  console.log('PRIMARY EVIDENCE AUDIT (aggregate only): '+JSON.stringify(result));
  console.log('TARGET READ ONLY; FIREBASE WRITES: ZERO; NO STUDENT IDENTITIES OR PRIVATE EVIDENCE VALUES LOGGED; NO GRADES OR SOURCE PARITY APPROVAL');
  return;
 }
 if(bootstrapEligibility){
  const result=await readNamedBootstrapEligibility({schoolId:sid,list,registry,before});
  console.log('NAMED BOOTSTRAP ELIGIBILITY (aggregate only): '+JSON.stringify(result));
  console.log('TARGET READ ONLY; FIREBASE WRITES: ZERO; NO STUDENT IDENTITIES OR PROFILE VALUES LOGGED; NO ACTIVATION');
  return;
 }
 if(displayRosterAudit){
  const result=await readDisplayRosterAudit({schoolId:sid,list,registry,before});
  console.log('DISPLAY ROSTER AUDIT (aggregate only): '+JSON.stringify(result));
  console.log('TARGET READ ONLY; FIREBASE WRITES: ZERO; NO STUDENT NAMES OR IDS LOGGED; NOT MANIFEST ACTIVATION');
  return;
 }
 if(rosterManifestAudit){
  const result=await readRosterManifestAudit({schoolId:sid,list,registry,before});
  console.log('ROSTER MANIFEST AUDIT (aggregate only): '+JSON.stringify(result));
  console.log('TARGET READ ONLY; FIREBASE WRITES: ZERO; NOT A CONSISTENT SNAPSHOT OR MANIFEST ACTIVATION');
  return;
 }
 if(sectionCoverage){
  const students=await list('students',['schoolId','class','active','section'],2000);
  const after=await registry();
  if(!before.updateTime||before.updateTime!==after.updateTime||before.fields.id!==sid||after.fields.id!==sid||after.fields.active!==true)throw Error('Registry changed during audit');
  console.log('CLASS 5 SECTION COVERAGE (aggregate only): '+JSON.stringify(summarizeClassSectionCoverage({schoolId:sid,school:after.fields,students})));
  console.log('TARGET READ ONLY; FIREBASE WRITES: ZERO; SECTION AUTHORIZATION NOT CHANGED');
  return;
 }
 if(reportCoverage){
  const result=await readMigratedReportCoverage({schoolId:sid,list,registry,before,log:console.log});
  console.log('MIGRATED REPORT COVERAGE (aggregate only): '+JSON.stringify(result));
  console.log('TARGET READ ONLY; FIREBASE WRITES: ZERO; NOT A CONSISTENT SNAPSHOT OR LIVE IEMIS COMPARISON');
  return;
 }
 const subjects=await list('subjects',['schoolId','class','name','active'],1000);
 console.log('Target subject inventory read: OK; '+subjects.length+' documents');
 const settings=await list('mark_settings',['schoolId','id','classId','subjectId','examId','active','components','classGroup','className','subject','term','examName','totalFullMarks'],4000);
 console.log('Target settings inventory read: OK; '+settings.length+' documents');
 const members=await list('members',['schoolId','uid','role','active'],300);
 console.log('Target member inventory read: OK; '+members.length+' documents');
 const assignments=await list('teacher_assignments',['schoolId','uid','classId','subjectId','subjectName','subject','active'],1000);
 console.log('Target assignment inventory read: OK; '+assignments.length+' documents');
 console.log('Recheck registry: starting');
 const after=await registry();
 // REST map field ordering is not significant. Compare typed fields, not JSON ordering.
 if(!before.updateTime||!after.updateTime||before.updateTime!==after.updateTime||before.fields.id!==after.fields.id||before.fields.active!==after.fields.active)throw Error('Registry changed during audit');
 console.log('Recheck registry: OK');
 const inputs={schoolId:sid,school:after.fields,subjects,settings,members,assignments};
 console.log('Legacy schema inventory: starting');
 // Explicit aggregate field-shape counts help diagnose old metadata without exposing values.
 const shape={};
 for(const field of ['classGroup','className','subject','classId','subjectId','examId','term','examName','components','totalFullMarks']){
  const types=settings.map(r=>{const v=r.fields[field];return v===undefined?'missing':v===null?'null':Array.isArray(v)?'array':typeof v});
  shape[field]=countBy(types,x=>x);
 }
 console.log('Legacy field shapes: '+JSON.stringify(shape));
 console.log('Scoped settings and membership summary: starting');
 const result=summarizeStagedSettings(inputs);
 console.log(JSON.stringify(result,null,2));
 if(localReview){
  const files=buildLocalReviewWorkbooks(inputs);
  // mkdtemp creates a private 0700 directory on Cloud Shell/Linux. Exclusive
  // 0600 files: never overwrite an earlier review and never upload them.
  const dir=await mkdtemp(join(homedir(),'smss-v47-review-'));
  await writeFile(join(dir,'settings-review.xlsx'),Buffer.from(await files.settingsBlob.arrayBuffer()),{flag:'wx',mode:0o600});
  await writeFile(join(dir,'assignment-review.xlsx'),Buffer.from(await files.assignmentBlob.arrayBuffer()),{flag:'wx',mode:0o600});
  await writeFile(join(dir,'registered-subject-review.xlsx'),Buffer.from(await files.coverageBlob.arrayBuffer()),{flag:'wx',mode:0o600});
  console.log('Private local workbooks saved: '+dir+'; settings rows '+files.settingsRows+'; assignment rows '+files.assignmentRows);
 }
 console.log('TARGET READ ONLY; FIREBASE WRITES: ZERO; NOT A CONSISTENT SNAPSHOT OR RELEASE APPROVAL');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)main().catch(e=>{console.error('Audit stopped: '+(typeof e?.message==='string'&&/^(?:Target read failed: HTTP [0-9]{3}|Target (?:students|exams|marks|subjects|mark_settings|members|teacher_assignments|class_roster_manifests) masked document decode failed)$/.test(e.message)?e.message:['Display roster changed during audit','Roster changed during audit','Active school required for display roster audit','Registry changed during audit','Target registry identity mismatch','Incomplete or foreign staged inventory','Invalid IEMIS settings audit scope','Class settings audit exceeds 800 records','Unexpected class settings identity','Invalid or foreign settings identity','Invalid subject identity'].includes(e?.message)?e.message:'Invalid scope, incomplete inventory or unavailable operator access ('+(e instanceof ReferenceError?'ReferenceError':e instanceof TypeError?'TypeError':e instanceof RangeError?'RangeError':'Error')+')'));process.exitCode=1});
