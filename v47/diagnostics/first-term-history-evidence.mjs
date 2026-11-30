// Compare candidate settings to already-migrated 2083 first-term marks.
 // Aggregate only: this does not infer missing values or authorize any write.
import {createHash} from 'node:crypto';
import {prepareLegacyDraftPrefill} from '../legacy-draft-prefill.mjs';
import {resolveScopedReportExam} from '../scoped-legacy-report-exam.mjs';
import {iemisSubjectKey} from '../iemis-ledger.js';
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
   const key=iemisSubjectKey(subject?.name);
   if(!key||rows.some(r=>r.term!=='1st'||r.termKey!=='first'||String(r.academicYear)!=='2083'||!safeId(r.studentId)||iemisSubjectKey(r.subject)!==key||typeof r.isAbsent!=='boolean'||!Array.isArray(r.scores)||r.scores.length>30))throw Error('Unverified mark identity');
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
