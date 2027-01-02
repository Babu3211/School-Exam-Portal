// Experimental school Admin complete-class Save, Review, internal Main Ledger Save.
// All three ORIGINAL V47 workflows run in one outer own-hosting transaction.
// No public/official result, teacher-review copy, migration, or legacy roster path.
import * as api from './firestore.mjs';
import {completeClassDraftId} from '../v47/complete-class-draft-document.mjs';
import {isLedgerClass,LEDGER_TERMS,hasSubjectLists} from '../v47/class-scope.mjs';
import {compactDraftRoster} from '../v47/draft-roster-source.mjs';
import {inspectConfiguredClassMarks,validateConfiguredMarkComponents} from '../v47/configured-mark-preflight.mjs';
import {saveVerifiedCompleteClassDraft} from '../v47/save-verified-class-draft.mjs';
import {savePrivateClassReview,sameDraftSnapshot} from '../v47/private-class-draft-review.mjs';
import {saveReviewedClass,verifyReviewedClassSnapshot} from '../v47/spark-reviewed-class-save.mjs';
import {verifyStoredCompleteClassDraft} from '../v47/restore-complete-class-draft.mjs';
import {readElectiveDraftCatalogue,recheckElectiveDraftRoster} from '../v47/elective-draft-transaction.mjs';
import {isElectiveSubject,verifyElectiveManifest,electiveManifestId} from '../v47/elective-roster-manifest.mjs';
import {fields,same,invalid,stale,denied,scopeOf,draftOf,replaySigner,multiStage,activeActor,priorReceipt,commitReceipt,originalError} from './offline-multi-replay.mjs';
const MODULE='admin-marks',SCHEMA='smss-v47-offline-admin-marks-basis-v1';
function selection(s){if(!fields(s,['classId','examId','subjectId'])||!isLedgerClass(s.classId)||!LEDGER_TERMS.includes(s.examId))throw invalid();try{completeClassDraftId(s);}catch{throw invalid();}return s;}
function paths(scope,sel){const base='schools/'+scope.schoolId,id=completeClassDraftId(sel);return {base,id,source:base+'/class_mark_drafts/'+id,saved:base+'/spark_reviewed_class_saves/'+id,review:r=>base+'/class_mark_draft_reviews/'+id+'/revisions/r'+r};}
const queryScope=(s,sel)=>({collection:'schools/'+s.schoolId+'/subjects',classId:sel.classId});
const rows=x=>x.entries.map(r=>({studentId:r.studentId,isAbsent:r.isAbsent,...(r.isAbsent?{}:{values:r.values})})).sort((a,b)=>a.studentId<b.studentId?-1:a.studentId>b.studentId?1:0);
async function evidence(stage,scope,sel,school){
 if(school.rosterManifestMode!=='ready'||school.sparkReviewedClassSavesEnabled!==true||school.academicWriteFrozen!==undefined&&school.academicWriteFrozen!==false)throw denied();
 const p=paths(scope,sel),{base,id}=p,full={schoolId:scope.schoolId,...sel};
 const [manifest,settings,subject,source,saved]=await Promise.all([stage.read(base+'/class_roster_manifests/'+sel.classId),stage.read(base+'/mark_settings/'+id),stage.read(base+'/subjects/'+sel.subjectId),stage.read(p.source),stage.read(p.saved)]);
 if(subject?.schoolId!==scope.schoolId||subject.class!==sel.classId||subject.active!==true||typeof subject.name!=='string'||settings?.id!==id)throw denied();
 let roster,studentIds,elective,loadedContext,sourceRows=[],savedRows=[];
 try{
  roster=compactDraftRoster({exists:()=>manifest!==null,data:()=>manifest},scope.schoolId,sel.classId);validateConfiguredMarkComponents(settings,full);
  studentIds=roster.studentIds;loadedContext={rosterVersion:roster.version,components:settings.components};
  if(hasSubjectLists(sel.classId)){
   const list=await stage.read(base+'/elective_roster_manifests/'+electiveManifestId(sel.classId,sel.subjectId));
   if(list||isElectiveSubject(sel.classId,subject.name)){
    elective=list;studentIds=verifyElectiveManifest({...full,manifest,elective});
   }
   // Use the original Admin review's independent catalogue, selections and roster resolution.
   if(list||isElectiveSubject(sel.classId,subject.name)||['11','12'].includes(sel.classId)){
    const opts={db:stage.db,api,schoolId:scope.schoolId,classId:sel.classId,check:()=>{}};
    const catalogue=await readElectiveDraftCatalogue(opts),resolved=await recheckElectiveDraftRoster({...opts,subjectId:sel.subjectId,roster,catalogue,get:r=>api.getDocFromServer(r)});
    if(!same(resolved.studentIds,studentIds))throw stale();
    // Ordinary upper class with no explicit list can follow the original whole-class save.
    if(list||isElectiveSubject(sel.classId,subject.name))loadedContext.electiveStudentIds=studentIds;
   }
  }
  if(source)sourceRows=rows(verifyStoredCompleteClassDraft({...full,settings:{...settings,settingsId:id},expectedStudentIds:studentIds,stored:source}));
  if(saved)savedRows=rows(verifyReviewedClassSnapshot({...full,manifest,settings,saved,elective}));
 }catch(e){originalError(e);}
 const draftRevision=source?.revision??0,saveRevision=saved?.saveRevision??0;
 if(!Number.isSafeInteger(draftRevision)||draftRevision<0||draftRevision>=1000000000||!Number.isSafeInteger(saveRevision)||saveRevision<0||saveRevision>=1000000000)throw stale();
 // Pin both potential review documents. Existing unchanged draft can reuse its
 // precise immutable review; a changed draft must create the next revision.
 if(draftRevision)await stage.read(p.review(draftRevision));
 await stage.read(p.review(draftRevision+1));
 return {ticket:{versions:stage.versions(),draftRevision,saveRevision,studentIds,loadedContext,sourceRows,savedRows},settings,manifest,elective};
}
export function createExperimentalAdminMarksReplay(options){
 const cfg=replaySigner(options,SCHEMA),{storage,rules,now}=cfg;
 async function adminMarksBasis(user,request){
  if(!fields(request,['scope','selection']))throw invalid();
  const scope=scopeOf(request.scope),sel=selection(request.selection);cfg.owner(user,scope);
  return storage.transaction(true,async tx=>{
   const stage=multiStage({rules,tx,now,user,queryScope:queryScope(scope,sel)}),{school}=await activeActor(stage,scope,['school_admin']);
   return cfg.issue(scope,sel,(await evidence(stage,scope,sel,school)).ticket);
  });
 }
 async function replayAdminMarks(user,draft){
  const digest=draftOf(draft,MODULE);
  if(!fields(draft.payload,['selection','drafts','confirmedDraft','confirmedReview','confirmedSave'])||draft.payload.confirmedDraft!==true||draft.payload.confirmedReview!==true||draft.payload.confirmedSave!==true||!Array.isArray(draft.payload.drafts))throw invalid();
  const scope=scopeOf(draft.scope),sel=selection(draft.payload.selection);cfg.owner(user,scope);
  const basis=cfg.verify(draft.basis,scope,sel),p=paths(scope,sel),rev=basis.evidence.draftRevision;
  if(!Number.isSafeInteger(rev)||rev<0||rev>=1000000000)throw invalid();
  return storage.transaction(false,async tx=>{
   const targets=[p.source,p.saved,p.review(rev+1),...(rev?[p.review(rev)]:[])];
   const stage=multiStage({rules,tx,now,user,targets,queryScope:queryScope(scope,sel)}),{school,actor}=await activeActor(stage,scope,['school_admin']);
   const old=await priorReceipt(tx,draft,digest);if(old)return old;
   const e=await evidence(stage,scope,sel,school);cfg.fresh(basis,e.ticket);
   const full={schoolId:scope.schoolId,...sel};
   let inspected;try{inspected=inspectConfiguredClassMarks({...full,settings:e.settings,expectedStudentIds:e.ticket.studentIds,drafts:draft.payload.drafts});}catch{throw invalid();}
   if(!inspected.complete)throw invalid();
   const auth={currentUser:{uid:scope.uid}},assertCurrent=()=>cfg.owner(user,scope),args={db:stage.db,api,auth,actor,...full,assertCurrent};
   let savedDraft,review,ledger,source;
   try{
    savedDraft=await saveVerifiedCompleteClassDraft({...args,drafts:draft.payload.drafts,expectedRevision:rev,loadedContext:e.ticket.loadedContext});
    if(!savedDraft.savedDraft||!savedDraft.rosterReverified||savedDraft.officialMarksWritten!==false||savedDraft.publicationAllowed!==false||![rev,rev+1].includes(savedDraft.revision))throw stale();
    source=await stage.read(p.source);
    review=await savePrivateClassReview({...args,confirmed:true,expectedRevision:savedDraft.revision,expectedDraftSnapshot:source});
    if(!review.reviewSaved||!review.reviewReverified||review.publicationAllowed!==false)throw stale();
    const prior=await stage.read(p.saved);
    // Existing Rules forbid saving the same Admin draft revision twice. An exact
    // already-reviewed and already-saved revision is a verified no-op, not a write.
    if(savedDraft.unchanged&&prior?.draft?.format==='smss-v47-complete-class-draft-v1'&&sameDraftSnapshot(prior.draft,source)){
     if(stage.staged.size!==0||prior.saveRevision!==e.ticket.saveRevision)throw stale();
     const current=verifyReviewedClassSnapshot({...full,manifest:e.manifest,settings:e.settings,saved:prior,elective:e.elective});
     const privateReview=await stage.read(p.review(savedDraft.revision));
     if(current.adminReviewed!==true||current.rosterCount!==inspected.rosterCount||privateReview?.reviewedBy!==scope.uid||!sameDraftSnapshot(privateReview.draft,source))throw stale();
     return commitReceipt(tx,stage,draft,digest,now,{atomic:true,unchanged:true,draftRevision:savedDraft.revision,saveRevision:prior.saveRevision,rosterCount:current.rosterCount,official:false,publicationAllowed:false});
    }
    ledger=await saveReviewedClass({...args,expectedDraftRevision:savedDraft.revision,expectedSaveRevision:e.ticket.saveRevision,expectedDraftSnapshot:source});
   }catch(error){originalError(error);}
   if(ledger.official!==false||ledger.publicationAllowed!==false||ledger.saveRevision!==e.ticket.saveRevision+1||ledger.saved!==inspected.rosterCount)throw stale();
   const [actual,storedReview]=await Promise.all([stage.read(p.saved),stage.read(p.review(savedDraft.revision))]);
   if(!sameDraftSnapshot(actual?.draft,source)||!sameDraftSnapshot(storedReview?.draft,source)||storedReview.reviewedBy!==scope.uid||!stage.staged.has(p.saved)||stage.staged.size>3)throw stale();
   const verified=verifyReviewedClassSnapshot({...full,manifest:e.manifest,settings:e.settings,saved:actual,elective:e.elective});
   if(verified.adminReviewed!==true||verified.rosterCount!==inspected.rosterCount||verified.saveRevision!==ledger.saveRevision)throw stale();
   return commitReceipt(tx,stage,draft,digest,now,{atomic:true,draftRevision:savedDraft.revision,saveRevision:ledger.saveRevision,rosterCount:verified.rosterCount,official:false,publicationAllowed:false});
  });
 }
 return {adminMarksBasis,replayAdminMarks};
}
