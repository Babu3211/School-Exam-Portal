// Compare candidate settings to already-migrated 2083 first-term marks.
 // Aggregate only: this does not infer missing values or authorize any write.
import {createHash} from 'node:crypto';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {resolveScopedReportExam} from '../scoped-legacy-report-exam.mjs';
import {legacySettingsSubjectKey} from '../preview-v46-mark-settings-migration.mjs';
import {buildFirstTermSettingsProposal} from './first-term-settings-proposal.mjs';
const allowed=['6','7','8','9','10'];
const safeId=x=>typeof x==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(x);
async function buildFirstTermHistoryEvidence({schoolId,subjects,settings,manifests,marks,exams}){
 const {proposed}=buildFirstTermSettingsProposal({schoolId,subjects,settings});
 for(const [rows,cap] of [[manifests,15],[marks,3000],[exams,500]]){
  if(!Array.isArray(rows)||rows.length>cap||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>typeof r.id!=='string'||!r.id||r.fields?.schoolId!==schoolId))throw Error('Invalid history inventory');
 }
 const byClass=allowed.map(classId=>({classId,candidates:0,noHistory:0,historyConflict:0,partialRosterMatch:0,completeRosterMatch:0}));
 const supported=[],reviewCandidates=[];
 for(const candidate of proposed){
  const cfg=candidate.settings,{classId,subjectId}=cfg;
  if(!allowed.includes(classId))continue;
  const counts=byClass.find(r=>r.classId===classId);counts.candidates++;
  const subject=subjects.find(r=>r.id===subjectId)?.fields;
  const roster=manifests.find(r=>r.id===classId)?.fields;
  if(roster?.classId!==classId||!Array.isArray(roster.ids)||roster.ids.some(id=>!safeId(id))||new Set(roster.ids).size!==roster.ids.length)throw Error('Invalid history roster');
  const rows=marks.filter(r=>r.fields.class===classId&&r.fields.subjectId===subjectId).map(r=>r.fields);
  if(!rows.length){counts.noHistory++;continue}
  try{
   const key=legacySettingsSubjectKey(subject?.name,classId);
   if(!key||rows.some(r=>r.term!=='1st'||r.termKey!=='first'||String(r.academicYear)!=='2083'||!safeId(r.studentId)||legacySettingsSubjectKey(r.subject,classId)!==key||typeof r.isAbsent!=='boolean'||!Array.isArray(r.scores)||r.scores.length>30))throw Error('Unverified mark identity');
   await resolveScopedReportExam({schoolId,classNo:classId,term:'1st',records:rows,readDocument:async path=>{
    const id=path.split('/').pop();return exams.find(r=>r.id===id)?.fields??null;
   },assertCurrent:()=>{}});
   const result=prepareLegacyDraftPrefill({settings:cfg,studentIds:roster.ids,history:{schoolId,classId,subjectId,term:'1st',readOnly:true,publicationAllowed:false,rows}});
   if(!result.loaded||result.skipped||result.loaded!==rows.length){counts.historyConflict++;continue}
   if(result.loaded===roster.ids.length){counts.completeRosterMatch++;supported.push(candidate);reviewCandidates.push({classId,subject:String(subject.name),components:cfg.components.map(c=>({name:c.name,fullMarks:c.fullMarks})),totalFullMarks:cfg.components.reduce((sum,c)=>sum+c.fullMarks,0)})}
   else counts.partialRosterMatch++;
  }catch{counts.historyConflict++}
 }
 const completeDigest=createHash('sha256').update(JSON.stringify({format:'v47-first-term-complete-history-settings-v1',schoolId,supported})).digest('hex');
 return {supported,summary:{schoolId,term:'1st',academicYear:'2083',byClass,completeDigest,completeCount:supported.length,reviewCandidates,sourceV46Compared:false,officialPublicationAuthorized:false,writeAuthorized:false}};
}

// Existing audit output remains aggregate-only. The internal exact candidate
// list can be consumed only after checking the independently reviewed digest.
export async function compareFirstTermHistory(args){
 return (await buildFirstTermHistoryEvidence(args)).summary;
}

// Prepare a bounded CREATE-ONLY settings plan, not an executor. Digest covers
// proposed settings/source identities, NOT pupils' marks or source parity.
// Recompute from a fresh consistent snapshot before any future authorized
// operator transaction; this function itself has no database or write API.
export async function prepareExactFirstTermSettingsCreation({expectedDigest,expectedCount,...args}){
 if(typeof expectedDigest!=='string'||!/^[a-f0-9]{64}$/.test(expectedDigest)||!Number.isSafeInteger(expectedCount)||expectedCount<1||expectedCount>5)throw Error('Exact bounded settings review required');
 const {supported,summary}=await buildFirstTermHistoryEvidence(args);
 if(summary.completeDigest!==expectedDigest||summary.completeCount!==expectedCount)throw Error('Reviewed settings plan changed; no creation allowed');
 return {schoolId:args.schoolId,term:'1st',academicYear:'2083',digest:summary.completeDigest,createOnly:supported.map(c=>c.settings),count:supported.length,sourceV46Compared:false,writeAuthorized:false,publicationAuthorized:false};
}

// Verify the actual installed documents against the ORIGINAL reviewed plan,
// with the exact scoped installations removed only from the in-memory
// proposal inventory. The history classifier must still match every pupil.
// No mutation of the input inventory or Firestore documents.
export async function verifyInstalledFirstTermSettings({expectedDigest,expectedScopes,...args}){
 if(!Array.isArray(expectedScopes)||expectedScopes.length<1||expectedScopes.length>5||expectedScopes.some(s=>!s||!allowed.includes(s.classId)||typeof s.subject!=='string'||!s.subject.trim())||new Set(expectedScopes.map(s=>JSON.stringify([s.classId,s.subject]))).size!==expectedScopes.length)throw Error('Exact installed Settings scopes required');
 const installed=expectedScopes.map(scope=>{
  const matches=args.subjects.filter(r=>r.fields?.schoolId===args.schoolId&&r.fields?.class===scope.classId&&r.fields?.name===scope.subject&&r.fields?.active===true);
  if(matches.length!==1)throw Error('Installed subject identity mismatch');
  const id=scope.classId+'_'+matches[0].id+'_1st';
  const records=args.settings.filter(r=>r.id===id);
  if(records.length!==1)throw Error('Installed Settings missing or duplicated');
  return records[0];
 });
 const ids=new Set(installed.map(r=>r.id));
 const plan=await prepareExactFirstTermSettingsCreation({...args,settings:args.settings.filter(r=>!ids.has(r.id)),expectedDigest,expectedCount:installed.length});
 const rows=installed.map((r,i)=>{
  const expected=plan.createOnly.find(s=>s.id===r.id);
  const actual=r.fields;
  if(!expected||!actual||['id','schoolId','classId','subjectId','examId','active'].some(k=>actual[k]!==expected[k])||!Array.isArray(actual.components)||actual.components.length!==expected.components.length||actual.components.some((c,j)=>['key','name','fullMarks'].some(k=>c[k]!==expected.components[j][k])))throw Error('Installed Settings differ from reviewed source');
  const roster=args.manifests.find(m=>m.id===expected.classId)?.fields;
  return {...expectedScopes[i],rosterCount:roster.ids.length,totalFullMarks:actual.components.reduce((n,c)=>n+c.fullMarks,0)};
 });
 return {schoolId:args.schoolId,term:'1st',academicYear:'2083',verifiedCount:rows.length,rows,reviewedDigest:expectedDigest,sourceV46Compared:false,readOnly:true,writeAuthorized:false,publicationAuthorized:false};
}
