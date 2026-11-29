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
