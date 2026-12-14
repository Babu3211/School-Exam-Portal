// Bounded, aggregate-only readiness audit of the live ready-roster entry path.
// Not a source reconciliation, grade computation or authority to publish.
import {completeClassDraftId} from '../complete-class-draft-document.mjs';
import {validateConfiguredMarkComponents} from '../configured-mark-preflight.mjs';
import {verifyStoredCompleteClassDraft} from '../restore-complete-class-draft.mjs';
import {materializeDisplayRoster} from '../display-roster-candidate.mjs';
import {sameDraftSnapshot} from '../private-class-draft-review.mjs';
import {sameMarkJson} from '../mark-json-equality.mjs';
import {SCHOOL_CLASSES} from '../class-catalog.mjs';
import {validateSchoolId} from '../school-paths.mjs';
const terms=['1st','2nd','3rd','final'];
const validId=id=>typeof id==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(id);
const byId=(rows,schoolId,cap)=>{
 if(!Array.isArray(rows)||rows.length>cap||rows.some(r=>!validId(r.id)||r.fields?.schoolId!==schoolId)||new Set(rows.map(r=>r.id)).size!==rows.length)throw Error('Invalid bounded tenant inventory');
 return new Map(rows.map(r=>[r.id,r.fields]));
};
export async function summarizePublicationEntryCoverage({schoolId,school,subjects,settings,manifests,members,drafts,readReview}){
 validateSchoolId(schoolId);
 if(school?.id!==schoolId||school.active!==true||school.rosterManifestMode!=='ready'||typeof readReview!=='function')throw Error('Ready school required');
 const subjectMap=byId(subjects,schoolId,1000),settingMap=byId(settings,schoolId,4000),manifestMap=byId(manifests,schoolId,15),memberMap=byId(members,schoolId,300),draftMap=byId(drafts,schoolId,100);
 if(manifestMap.size!==SCHOOL_CLASSES.length)throw Error('All class manifests required');
 const rosterByClass=new Map();
 for(const classId of SCHOOL_CLASSES){
  const m=manifestMap.get(classId);
  if(!m||m.classId!==classId||!Number.isSafeInteger(m.version)||m.version<1||!Array.isArray(m.ids))throw Error('Invalid manifest scope');
  if(m.ids.length===0){
   if(!sameMarkJson(m.names,{}))throw Error('Invalid empty roster');
   rosterByClass.set(classId,[]);
  }else{
   rosterByClass.set(classId,materializeDisplayRoster({schoolId,classId,manifest:m,expectedIds:m.ids,expectedVersion:m.version}).studentIds);
  }
 }
 const groups=Array.from({length:10},(_,i)=>({classId:String(i+1),students:rosterByClass.get(String(i+1)).length,terms:terms.map(term=>({term,subjects:0,configured:0,missingSettings:0,invalidSettings:0,completeDraft:0,invalidDraft:0,noDraft:0,currentPrivateReview:0,reviewMissing:0,reviewInvalid:0}))}));
 const inspected=new Set();
 for(const [subjectId,subject] of subjectMap){
  if(subject.active!==true)continue;
  const group=groups.find(g=>g.classId===subject.class);
  if(!group)continue;
  if(typeof subject.name!=='string'||!subject.name.trim())throw Error('Active subject name missing');
  for(const row of group.terms){
   row.subjects++;
   const scope={schoolId,classId:group.classId,subjectId,examId:row.term};
   const id=completeClassDraftId(scope),raw=settingMap.get(id),draft=draftMap.get(id);
   if(draft)inspected.add(id);
   if(!raw){row.missingSettings++;continue}
   let cfg;
   try{
    if(raw.id!==id||raw.classId!==scope.classId)throw Error('Settings identity mismatch');
    cfg={...raw,settingsId:id};validateConfiguredMarkComponents(cfg,scope);
   }catch{row.invalidSettings++;continue}
   row.configured++;
   if(!draft){row.noDraft++;continue}
   let restored;
   try{restored=verifyStoredCompleteClassDraft({...scope,settings:cfg,expectedStudentIds:rosterByClass.get(group.classId),stored:draft})}
   catch{row.invalidDraft++;continue}
   row.completeDraft++;
   const review=await readReview(id,restored.revision);
   if(!review){row.reviewMissing++;continue}
   const member=memberMap.get(review.reviewedBy),t=review.reviewedAt;
   if(Object.keys(review).sort().join(',')==='components,draft,draftId,format,reviewedAt,reviewedBy,schoolId'&&review.format==='smss-v47-private-class-review-v1'&&review.schoolId===schoolId&&review.draftId===id&&validId(review.reviewedBy)&&member?.uid===review.reviewedBy&&member.role==='school_admin'&&member.active===true&&t&&Number.isSafeInteger(t.seconds)&&Number.isInteger(t.nanoseconds)&&t.nanoseconds>=0&&t.nanoseconds<1000000000&&sameDraftSnapshot(review.draft,draft)&&sameMarkJson(review.components,raw.components))row.currentPrivateReview++;
   else row.reviewInvalid++;
  }
 }
 const rows=groups.flatMap(g=>g.terms);
 const byTerm=terms.map(term=>({term,...Object.fromEntries(Object.keys(rows[0]).filter(k=>k!=='term').map(k=>[k,rows.filter(r=>r.term===term).reduce((n,r)=>n+r[k],0)]))}));
 return {schoolId,rosterMode:'ready',scope:'classes 1–10; 1st, 2nd, 3rd, final',students:groups.reduce((n,g)=>n+g.students,0),savedAdminDraftDocuments:drafts.length,unmatchedOrOutsideScopeDrafts:draftMap.size-inspected.size,byTerm,byClass:groups,teacherPrivateDraftsInspected:false,sourceV46Compared:false,officialPublicationAuthorized:false,writeAuthorized:false};
}
