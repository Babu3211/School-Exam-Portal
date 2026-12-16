// The registered active class Subject Settings catalogue is the source of subject identity.
// Term Assessment Settings independently authorize calculation/entry for those exact IDs.
// Stable registered subject IDs join bilingual labels without guessing a translation.
// Historical V46 review remains a separate explicitly selected source.
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {completeClassDraftId} from './complete-class-draft-document.mjs';
import {validSchoolClass} from './class-catalog.mjs';
import {validateExamTerm} from './term-catalog.mjs';
import {isCustomExamTermId} from './exam-term-identity.mjs';
import {resolveSchoolExamTerm} from './verified-exam-term-resolver.mjs';
export function selectConfiguredSubjects({schoolId,classId,examId,subjects,settings,resolvedTerm=null}){
 if(!/^\d{5,20}$/.test(schoolId)||!validSchoolClass(classId)||!Array.isArray(subjects)||subjects.length>100||!Array.isArray(settings)||settings.length>100)throw Error('Invalid settings subject inventory');
 if(isCustomExamTermId(examId)){if(resolvedTerm?.id!==examId||resolvedTerm.schoolId!==schoolId||resolvedTerm.kind!=='custom'||resolvedTerm.active!==true)throw Error('Verified active custom exam term required');}else validateExamTerm(examId);
 const catalogue=new Map(),selected=[],seen=new Set(),verifiedSettings=new Map();
 for(const s of subjects){
  if(!s||s.schoolId!==schoolId||s.class!==classId||typeof s.name!=='string'||!s.name.trim()||!/^[A-Za-z0-9_-]{1,128}$/.test(s.id??'')||catalogue.has(s.id))throw Error('Foreign or duplicate class subject');
  catalogue.set(s.id,s);
 }
 for(const config of settings){
  if(!config||config.schoolId!==schoolId||config.classId!==classId||config.examId!==examId||config.active!==true||seen.has(config.subjectId))throw Error('Foreign or duplicate active examination settings');
  const subject=catalogue.get(config.subjectId);
  if(!subject||subject.active!==true||config.id!==completeClassDraftId({classId,subjectId:config.subjectId,examId}))throw Error('Invalid configured subject identity');
  const components=validateConfiguredMarkComponents(config,{schoolId,classId,subjectId:subject.id,examId});
  verifiedSettings.set(subject.id,{id:config.id,schoolId,classId,subjectId:subject.id,examId,active:true,components});
  seen.add(subject.id);selected.push(subject);
 }
 selected.sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const registeredSubjects=[...catalogue.values()].filter(s=>s.active===true).sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
 const unconfiguredSubjects=registeredSubjects.filter(s=>!seen.has(s.id));
 return {subjects:selected,registeredSubjects,unconfiguredSubjects,settings:selected.map(s=>verifiedSettings.get(s.id)),unconfiguredCount:unconfiguredSubjects.length};
}
export async function readConfiguredSubjectScope({db,api,schoolId,classId,examId,assertCurrent,subjects,session=null,readDocument=null}){
 assertCurrent();
 const resolvedTerm=isCustomExamTermId(examId)?await resolveSchoolExamTerm({schoolId,termId:examId,session,readDocument}):null;
 assertCurrent();
 const q=api.query(api.collection(db,'schools',schoolId,'mark_settings'),api.where('classId','==',classId),api.where('examId','==',examId),api.where('active','==',true),api.limit(101));
 const snap=await api.getDocsFromServer(q);assertCurrent();
 const settings=snap.docs.map(d=>{const data=d.data();if(data.id!==d.id||d.ref?.path!==undefined&&d.ref.path!=='schools/'+schoolId+'/mark_settings/'+d.id)throw Error('Settings document identity mismatch');return data});
 return {...selectConfiguredSubjects({schoolId,classId,examId,subjects,settings,resolvedTerm}),resolvedTerm};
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
