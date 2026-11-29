// Exact proposed first-term settings from the existing Admin legacy editor.
 // No writes, no term inference, no official grade approval.
import {createHash} from 'node:crypto';
import {prepareLegacySettingsEditor} from '../preview-v46-mark-settings-migration.mjs';
import {validateSchoolId} from '../school-paths.mjs';
const groups={'1-3':['1','2','3'],'4-5':['4','5'],'6-8':['6','7','8'],'9-10':['9','10']};
export function buildFirstTermSettingsProposal({schoolId,subjects,settings}){
 validateSchoolId(schoolId);
 for(const [rows,cap] of [[subjects,1000],[settings,4000]]){
  if(!Array.isArray(rows)||rows.length>cap||rows.some(r=>typeof r?.id!=='string'||!r.id||r.fields?.schoolId!==schoolId)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid bounded school inventory');
 }
 const proposed=[],byClass=[];
 for(let n=1;n<=10;n++){
  const classId=String(n),examId='1st',group=Object.keys(groups).find(g=>groups[g].includes(classId));
  const catalog=subjects.filter(r=>r.fields.class===classId).map(r=>({id:r.id,name:r.fields.name,active:r.fields.active}));
  const records=settings.filter(r=>r.fields.classGroup===group);
  if(catalog.length>100||records.length>200)throw Error('Editor inventory cap');
  const row={classId,subjects:0,existingProtected:0,reviewCandidates:0,primaryReviewCandidates:0,reviewRequired:0};
  for(const s of catalog.filter(s=>s.active===true)){
   row.subjects++;
   const id=classId+'_'+s.id+'_'+examId;
   if(settings.some(r=>r.id===id||(r.fields.classId===classId&&r.fields.subjectId===s.id&&r.fields.examId===examId))){row.existingProtected++;continue}
   let candidate;
   try{candidate=prepareLegacySettingsEditor({schoolId,classId,subjectId:s.id,examId,subjects:catalog,records})}catch{row.reviewRequired++;continue}
   if(n<=5)row.primaryReviewCandidates++;else row.reviewCandidates++;
   proposed.push({sourceId:candidate.sourceId,sourceSubject:candidate.sourceSubject,sourceScope:candidate.sourceScope,settings:candidate.settings});
  }
  byClass.push(row);
 }
 proposed.sort((a,b)=>a.settings.id<b.settings.id?-1:a.settings.id>b.settings.id?1:0);
 const digest=createHash('sha256').update(JSON.stringify({format:'v47-first-term-settings-proposal-v1',schoolId,proposed})).digest('hex');
 return {proposed,summary:{schoolId,term:'1st',byClass,proposedCount:proposed.length,digest,termAssignmentApproved:false,primaryOfficialApproval:false,sourceV46Compared:false,writeAuthorized:false}};
}

export function planFirstTermSettings(args){return buildFirstTermSettingsProposal(args).summary}

// School administrator review sheet, with no student records, user identities,
// raw source IDs or invented component maxima. Primary achievement counts and
// their derived maximum are displayed separately, never added together.
export function firstTermSettingsReviewSheet(args){
 const {proposed,summary}=buildFirstTermSettingsProposal(args);
 const candidates=new Map(proposed.map(x=>[x.settings.id,x]));
 const rows=[];
 for(const s of args.subjects.filter(s=>s.fields.active===true&&/^(?:[1-9]|10)$/.test(s.fields.class))){
  const classId=s.fields.class,id=classId+'_'+s.id+'_1st',candidate=candidates.get(id);
  const protectedExisting=args.settings.some(r=>r.id===id||(r.fields.classId===classId&&r.fields.subjectId===s.id&&r.fields.examId==='1st'));
  const base={classId,subject:String(s.fields.name),status:protectedExisting?'existing_protected':candidate?'review_candidate':'manual_review_required'};
  if(!candidate){rows.push(base);continue}
  const components=candidate.settings.components.map(c=>({name:c.name,fullMarks:c.fullMarks}));
  const count=candidate.settings.components.find(c=>c.key==='count'),obtained=candidate.settings.components.find(c=>c.key==='obtained');
  rows.push({...base,sourceScope:candidate.sourceScope,sourceSubject:candidate.sourceSubject,components,
   ...(Number(classId)<=5&&count&&obtained?{mode:'learning_achievement',learningAchievementCount:count.fullMarks,totalFullMarks:obtained.fullMarks}:{mode:'ordinary_components',totalFullMarks:components.reduce((sum,c)=>sum+c.fullMarks,0)})});
 }
 rows.sort((a,b)=>Number(a.classId)-Number(b.classId)||a.subject.localeCompare(b.subject,'en'));
 return {schoolId:args.schoolId,term:'1st',academicYear:'2083',proposalDigest:summary.digest,rows,sourceV46Compared:false,termAssignmentApproved:false,writeAuthorized:false,officialPublicationAuthorized:false};
}
