// Explicit review of missing term settings, not a curriculum inference.
import {createHash} from 'node:crypto';
import {laterTermSettingsForm} from '../later-term-settings-form.mjs';
import {prepareNewSubjectExamSettings} from '../create-subject-exam-settings.mjs';
export const schoolId='300160003',terms=['1st','2nd','final'];
const eq=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const scope=(s,t)=>s.class+'_'+s.id+'_'+t;
export function planMissingSettings({subjects,settings,term}){
 if(!['2nd','final'].includes(term)||!Array.isArray(subjects)||subjects.length>300||!Array.isArray(settings)||settings.length>1000)throw Error('Exact bounded later-term inventory required');
 if(subjects.some(s=>s.schoolId!==schoolId)||settings.some(s=>s.schoolId!==schoolId))throw Error('Foreign school record');
 const active=subjects.filter(s=>s.active===true);
 if(new Set(active.map(s=>s.id)).size!==active.length)throw Error('Duplicate active subject');
 const counts=Object.fromEntries(terms.map(t=>[t,{valid:0,missing:0,protected:0}]));
 const missing=[],proposals=[],held=[];
 const find=(s,t)=>settings.filter(x=>x.docId===scope(s,t)||(x.classId===s.class&&x.subjectId===s.id&&x.examId===t));
 for(const s of active){
  if(!s.id||!s.name||typeof s.class!=='string')throw Error('Invalid subject');
  for(const t of terms){
   const matches=find(s,t);
   const info={classId:s.class,subject:s.name,term:t};
   if(matches.length){
    try{
     if(matches.length!==1||matches[0].docId!==scope(s,t)||matches[0].id!==matches[0].docId||matches[0].active!==true)throw Error('Existing protected');
     const normalized=prepareNewSubjectExamSettings(matches[0]);
     if(normalized.id!==scope(s,t))throw Error('Settings identity');
     counts[t].valid++;
    }catch{counts[t].protected++;held.push({...info,reason:'existing_invalid_or_inactive_protected'});}
    continue;
   }
   counts[t].missing++;missing.push(info);
   if(t!==term)continue;
   try{
    const first=find(s,'1st');
    if(first.length!==1||first[0].docId!==scope(s,'1st'))throw Error('Unverified source');
    const p=laterTermSettingsForm({schoolId,classId:s.class,subject:s,first:first[0],examId:t});
    proposals.push({subject:s.name,settings:p.settings,theorySuggested:p.theorySuggested});
   }catch{held.push({...info,reason:'manual_full_marks_required'});}
  }
 }
 proposals.sort((a,b)=>a.settings.id.localeCompare(b.settings.id));
 const digest=createHash('sha256').update(JSON.stringify({schoolId,term,proposals})).digest('hex');
 return {schoolId,term,activeSubjects:active.length,counts,missing,proposals,held,digest,termMaximaVerified:false,writeAuthorized:false};
}
export async function executeMissingSettings({db,term,mode='review',expectedDigest,expectedCount}){
 if(!['review','create'].includes(mode)||!['2nd','final'].includes(term))throw Error('Exact mode and term required');
 const root=db.doc('schools/'+schoolId);
 return db.runTransaction(async tx=>{
  const registry=(await tx.get(root)).data();
  if(registry?.id!==schoolId||registry.active!==true||registry.rosterManifestMode!=='ready'||(registry.academicWriteFrozen!==undefined&&registry.academicWriteFrozen!==false))throw Error('School not ready for Settings');
  const read=async(name,cap,fields)=>{
   const s=await tx.get(root.collection(name).limit(cap+1).select(...fields));
   if(s.size>cap)throw Error('Inventory cap');
   return s.docs.map(d=>({...d.data(),docId:d.id,...(name==='subjects'?{id:d.id}:{})}));
  };
  const subjects=await read('subjects',300,['schoolId','class','name','active']);
  const settings=await read('mark_settings',1000,['schoolId','id','classId','subjectId','examId','active','components']);
  const plan=planMissingSettings({subjects,settings,term});
  if(mode==='create'){
   if(!Number.isSafeInteger(expectedCount)||expectedCount<1||expectedCount>300||plan.proposals.length!==expectedCount||plan.digest!==expectedDigest)throw Error('Exact reviewed count and digest changed; no writes');
   for(const row of plan.proposals)tx.create(root.collection('mark_settings').doc(row.settings.id),row.settings);
   return {...plan,createdCount:expectedCount,reviewApprovalMatched:true};
  }
  return {...plan,createdCount:0};
 },mode==='review'?{readOnly:true}:{maxAttempts:1});
}
