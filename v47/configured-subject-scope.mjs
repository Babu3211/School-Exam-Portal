// One common active class/subject Settings catalogue governs every examination term.
// The selected term scopes marks drafts only; it never changes subject configuration.
// Stable registered subject IDs join bilingual labels without guessing a translation.
// Historical V46 review remains a separate explicitly selected source.
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateExamTerm} from './term-catalog.mjs';
export function selectConfiguredSubjects({schoolId,classId,examId,subjects,settings}){
 if(!/^\d{5,20}$/.test(schoolId)||!validSchoolClass(classId)||!Array.isArray(subjects)||subjects.length>100||!Array.isArray(settings)||settings.length>100)throw Error('Invalid settings subject inventory');
 validateExamTerm(examId);
 const catalogue=new Map(),selected=[],seen=new Set(),verifiedSettings=new Map();
 for(const s of subjects){
  if(!s||s.schoolId!==schoolId||s.class!==classId||typeof s.name!=='string'||!s.name.trim()||!/^[A-Za-z0-9_-]{1,128}$/.test(s.id??'')||catalogue.has(s.id))throw Error('Foreign or duplicate class subject');
  catalogue.set(s.id,s);
 }
 for(const config of settings.filter(x=>x?.id===classId+'_'+x?.subjectId)){
  if(!config||config.schoolId!==schoolId||config.classId!==classId||config.active!==true||seen.has(config.subjectId))throw Error('Foreign or duplicate active examination settings');
  const subject=catalogue.get(config.subjectId);
  if(!subject||subject.active!==true||config.id!==classId+'_'+config.subjectId)throw Error('Invalid configured subject identity');
  const components=validateConfiguredMarkComponents(config,{schoolId,classId,subjectId:subject.id});
  verifiedSettings.set(subject.id,{id:config.id,schoolId,classId,subjectId:subject.id,active:true,components});
  seen.add(subject.id);selected.push(subject);
 }
 selected.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const registeredSubjects=[...catalogue.values()].filter(s=>s.active===true).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const unconfiguredSubjects=registeredSubjects.filter(s=>!seen.has(s.id));
 return {subjects:selected,registeredSubjects,unconfiguredSubjects,settings:selected.map(s=>verifiedSettings.get(s.id)),unconfiguredCount:unconfiguredSubjects.length};
}
export async function readConfiguredSubjectScope({db,api,schoolId,classId,examId,assertCurrent,subjects}){
 assertCurrent();
 if(!Array.isArray(subjects)||subjects.length>100)throw Error('Complete class subject catalogue required');
 const ids=subjects.filter(s=>s?.active===true).map(s=>classId+'_'+s.id);
 const chunks=[];for(let i=0;i<ids.length;i+=30)chunks.push(ids.slice(i,i+30));
 const snapshots=await Promise.all(chunks.map(async chunk=>{
  const q=api.query(api.collection(db,'schools',schoolId,'mark_settings'),api.where('id','in',chunk),api.where('classId','==',classId),api.where('active','==',true),api.limit(31));
  const snap=await api.getDocsFromServer(q);assertCurrent();return snap;
 }));
 const settings=snapshots.flatMap(snap=>snap.docs.map(d=>{const data=d.data();if(data.id!==d.id||d.ref?.path!==undefined&&d.ref.path!=='schools/'+schoolId+'/mark_settings/'+d.id)throw Error('Settings document identity mismatch');return data}));
 return selectConfiguredSubjects({schoolId,classId,examId,subjects,settings});
}

// Full raw subject records are retained for report snapshot comparison; unlike
// the UI projection, no fields may be dropped before the transaction check.
export async function readRegisteredReportSubjects({db,api,schoolId,classId,assertCurrent}){
 if(!/^\d{5,20}$/.test(schoolId)||!validSchoolClass(classId)||typeof assertCurrent!=='function')throw Error('Invalid class subject scope');
 assertCurrent();
 const path='schools/'+schoolId+'/subjects';
 const q=api.query(api.collection(db,'schools',schoolId,'subjects'),api.where('class','==',classId),api.orderBy('__name__'),api.limit(101));
 const snap=await api.getDocsFromServer(q);assertCurrent();
 if(!Array.isArray(snap?.docs)||!snap.docs.length||snap.docs.length>100)throw Error('Complete class subject catalog required');
 const seen=new Set();
 return snap.docs.map(d=>{
  if(typeof d?.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(d.id)||seen.has(d.id)||d.ref?.path!==undefined&&d.ref.path!==path+'/'+d.id)throw Error('Invalid class subject catalog');
  seen.add(d.id);
  const data=d.data();
  if(!data||data.schoolId!==schoolId||data.class!==classId||typeof data.active!=='boolean')throw Error('Invalid class subject catalog');
  return {...data,id:d.id};
 });
}
