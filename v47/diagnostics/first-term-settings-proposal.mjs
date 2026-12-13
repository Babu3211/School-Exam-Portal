// Exact proposed first-term settings from the existing Admin legacy editor.
 // No writes, no term inference, no official grade approval.
import {createHash} from 'node:crypto';
import {prepareLegacySettingsEditor,prepareReviewableLegacySettingsEditor,legacySettingsSubjectKey,legacySettingsClassValue} from '../preview-v46-mark-settings-migration.mjs';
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

// Focus only on unresolved subject settings. Show exact existing names and
// component maxima in the same class/group; never choose a different subject,
// derive a missing maximum, or convert a proposed alias into a saved setting.
export function unresolvedFirstTermSettings(args){
 const review=firstTermSettingsReviewSheet(args),rows=[];
 for(const row of review.rows.filter(r=>r.status==='manual_review_required')){
  const {classId,subject}=row,group=Object.keys(groups).find(g=>groups[g].includes(classId));
  const catalog=args.subjects.filter(s=>s.fields.class===classId).map(s=>({id:s.id,name:s.fields.name,active:s.fields.active}));
  const matches=catalog.filter(s=>s.active===true&&s.name===subject);
  const records=args.settings.filter(r=>r.fields.classGroup===group);
  let reason='ambiguous_catalogue_identity';
  if(matches.length===1){
   try{prepareLegacySettingsEditor({schoolId:args.schoolId,classId,subjectId:matches[0].id,examId:'1st',subjects:catalog,records});throw Error('Unexpected resolved subject')}
   catch(e){
    const message=String(e.message);
    reason=message==='No matching saved legacy settings'?'no_matching_legacy_setting':message==='Multiple preferred legacy settings'?'ambiguous_legacy_setting':message==='Legacy subject identity is ambiguous'?'ambiguous_catalogue_identity':message==='Invalid legacy class-specific scope'?'invalid_legacy_class_scope':'invalid_or_unsupported_components';
   }
  }
  const inventory=records.filter(({fields:d})=>!['classId','subjectId','examId','term','examName'].some(k=>d[k]!==undefined&&d[k]!==null&&d[k]!=='')&&(!String(d.className??'').trim()||legacySettingsClassValue(d.className)===classId)).map(({fields:d})=>({
   sourceSubject:typeof d.subject==='string'?d.subject:'',
   sourceScope:String(d.className??'').trim()?'Class-specific':'Group fallback',
   sameNormalizedSubject:legacySettingsSubjectKey(d.subject,classId)===legacySettingsSubjectKey(subject,classId),
   components:Array.isArray(d.components)&&d.components.length<=6?d.components.map(c=>({name:typeof c?.name==='string'?c.name:'',fullMarks:typeof c?.fullMarks==='number'&&Number.isFinite(c.fullMarks)?c.fullMarks:null})):null
  }));
  inventory.sort((a,b)=>a.sourceSubject.localeCompare(b.sourceSubject,'en'));
  // Keep the strict proposal/digest unchanged. Equal preferred sources can
  // be shown separately for explicit school Admin review, never auto-created.
  let equivalentReview;
  if(reason==='ambiguous_legacy_setting'&&matches.length===1){
   try{
    const c=prepareReviewableLegacySettingsEditor({schoolId:args.schoolId,classId,subjectId:matches[0].id,examId:'1st',subjects:catalog,records});
    if(c.equivalentSources===true){
     const components=c.settings.components.map(x=>({name:x.name,fullMarks:x.fullMarks}));
     const count=c.settings.components.find(x=>x.key==='count'),obtained=c.settings.components.find(x=>x.key==='obtained');
     equivalentReview={sourceCount:c.sourceIds.length,sourceLabels:c.sourceLabels,sourceScope:c.sourceScope,components,totalFullMarks:Number(classId)<=5&&count&&obtained?obtained.fullMarks:components.reduce((n,x)=>n+x.fullMarks,0),requiresManualApproval:true,writeAuthorized:false};
    }
   }catch{/* Conflicting or invalid sources remain unresolved. */}
  }
  rows.push({classId,subject,reason,availableLegacySettings:inventory,...(equivalentReview?{equivalentReview}:{})});
 }
 return {schoolId:args.schoolId,term:'1st',unresolvedCount:rows.length,rows,sourceV46Compared:false,writeAuthorized:false};
}
