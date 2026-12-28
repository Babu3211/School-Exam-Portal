// Used by the Rules tests only since 2026-12-28 (the page "Bring Earlier Marks" is removed).
// First Save of a subject from the earlier portal when only a part of the class has marks there.
// The same three records as an ordinary Admin Save (Draft, its review, Main Ledger), but holding only the
// students who have marks. The Rules allow this once, while the Main Ledger has nothing for the subject.
import {completeClassDraftId,prepareCompleteClassDraft} from '../../complete-class-draft-document.mjs';
import {verifyStoredCompleteClassDraft} from '../../restore-complete-class-draft.mjs';
import {sameDraftSnapshot} from '../../private-class-draft-review.mjs';
import {sameMarkJson} from '../../mark-json-equality.mjs';
import {refreshElectiveRosterManifests} from '../../elective-roster-manifest.mjs';
const norm=v=>typeof v==='string'?v.normalize('NFC').trim().toLowerCase().replace(/\s+/g,' '):'';

// A student with marks in an optional subject takes that subject: written only where no known subject is chosen.
export async function saveEarlierChoices({db,api,auth,actor,schoolId,classId,choices,check}){
 if(choices.length)await api.runTransaction(db,async tx=>{
  const refs=choices.map(c=>api.doc(db,'schools',schoolId,'students',c.studentId)),now=await Promise.all(refs.map(r=>tx.get(r)));check();
  for(const [i,c] of choices.entries()){
   const d=now[i].exists()?now[i].data():null;
   if(d?.schoolId!==schoolId||d.class!==classId||norm(d[c.slot])!==norm(c.seen)&&norm(d[c.slot])!==norm(c.name))throw Error('Optional subject changed; reload');
  }
  choices.forEach((c,i)=>{if(now[i].data()[c.slot]!==c.name)tx.update(refs[i],{[c.slot]:c.name})});
 },{maxAttempts:2});
 check();
 // Other students of the class may still be without a choice; the lists of those who chose are written all the same.
 try{await refreshElectiveRosterManifests({db,api,auth,actor,schoolId,classId,check})}
 catch(e){if(e?.code!=='smss/elective-selection-incomplete')throw e}
}

export async function saveEarlierPart({db,api,actor,context,settings,drafts,check}){
 const {schoolId,classId}=context,id=completeClassDraftId(context),at=(...p)=>api.doc(db,'schools',schoolId,...p),ids=drafts.map(d=>d.studentId).sort();
 const draftRef=at('class_mark_drafts',id),ledgerRef=at('spark_reviewed_class_saves',id),configRef=at('mark_settings',id);
 const verified=stored=>verifyStoredCompleteClassDraft({...context,settings,expectedStudentIds:ids,stored});
 const revision=await api.runTransaction(db,async tx=>{
  const [ledger,config,prior]=await Promise.all([ledgerRef,configRef,draftRef].map(r=>tx.get(r)));check();
  if(ledger.exists())throw Error('Marks are already in the Main Ledger; reload');
  if(!config.exists()||!sameMarkJson(config.data().components,settings.components))throw Error('Examination Settings changed; reload');
  const planned=prepareCompleteClassDraft({actor,...context,settings,expectedStudentIds:ids,drafts,expectedRevision:prior.exists()?prior.data().revision:0});
  if(prior.exists()){
   // Left from an interrupted try: go on with it, never replace other marks.
   if(!sameMarkJson(verified(prior.data()).entries,planned.data.entries))throw Error('Class Draft changed in another session. Reload before saving.');
   return prior.data().revision;
  }
  tx.set(draftRef,{...planned.data,updatedAt:api.serverTimestamp()});return planned.data.revision;
 },{maxAttempts:2});
 check();
 const reviewRef=at('class_mark_draft_reviews',id,'revisions','r'+revision);
 const draft=await api.runTransaction(db,async tx=>{
  const [source,config,review]=await Promise.all([draftRef,configRef,reviewRef].map(r=>tx.get(r)));check();
  const stored=source.data();if(verified(stored).revision!==revision)throw Error('Draft revision changed; reload');
  if(!review.exists())tx.set(reviewRef,{format:'smss-v47-private-class-review-v1',schoolId,draftId:id,draft:stored,components:config.data().components,reviewedBy:actor.uid,reviewedAt:api.serverTimestamp()});
  else if(!sameDraftSnapshot(review.data().draft,stored))throw Error('Conflicting immutable review; no overwrite');
  return stored;
 },{maxAttempts:2});
 check();
 await api.runTransaction(db,async tx=>{
  const [ledger,source,config,roster]=await Promise.all([ledgerRef,draftRef,configRef,at('class_roster_manifests',classId)].map(r=>tx.get(r)));check();
  if(ledger.exists())throw Error('Marks are already in the Main Ledger; reload');
  if(!sameDraftSnapshot(source.data(),draft)||ids.some(x=>!roster.data().ids.includes(x)))throw Error('Class roster changed; reload');
  tx.set(ledgerRef,{format:'smss-v47-spark-reviewed-class-save-v1',schoolId,classId,subjectId:context.subjectId,examId:context.examId,rosterVersion:roster.data().version,saveRevision:1,savedBy:actor.uid,savedAt:api.serverTimestamp(),draft:source.data(),components:config.data().components});
 },{maxAttempts:2});
 check();
}
