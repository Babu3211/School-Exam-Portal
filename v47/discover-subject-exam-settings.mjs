import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {loadResolvedAssessmentSettingsVersion} from './resolve-assessment-settings-version.mjs';
// Find the unique active settings record for a verified school/class/exam/subject.
// Resolve its immutable active version before returning marks-entry components.
// Legacy settings remain readable as v1; orphan or mismatched history fails closed.
export async function discoverVerifiedSubjectExamSettings({db,api,schoolId,subjectId,examId,classId,revalidate}){
 if(!db||!api||['collection','query','where','limit','getDocs','doc','getDoc'].some(k=>typeof api[k]!=='function')||typeof revalidate!=='function')throw new Error('Verified Firestore settings discovery required');
 for(const [key,value] of Object.entries({schoolId,subjectId,examId,classId}))if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(value))throw new Error('Invalid '+key);
 if(!/^\d{5,20}$/.test(schoolId))throw new Error('Invalid IEMIS school ID');
 await revalidate();
 const scoped=api.query(api.collection(db,'schools',schoolId,'mark_settings'),api.where('subjectId','==',subjectId),api.where('examId','==',examId),api.where('classId','==',classId),api.where('active','==',true),api.limit(2));
 const snapshot=await api.getDocs(scoped);
 await revalidate();
 if(!Array.isArray(snapshot?.docs)||snapshot.docs.length>2)throw new Error('Examination settings list too large or invalid');
 const matches=[];
 for(const doc of snapshot.docs){
  const data=doc.data();
  if(data?.subjectId!==subjectId||data?.examId!==examId||String(data?.classId)!==classId||data?.active!==true)throw new Error('Examination settings query returned an unexpected record');
  if(data?.schoolId!==schoolId)throw new Error('Examination settings belong to another school');
  if(typeof doc.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(doc.id)||data.id!==doc.id)throw new Error('Invalid examination settings identity');
  const base=validateConfiguredMarkComponents(data,{schoolId,subjectId,examId,classId});
  const resolved=await loadResolvedAssessmentSettingsVersion({db,api,settings:{...data,components:base},revalidate});
  const components=validateConfiguredMarkComponents({...data,components:resolved.components},{schoolId,subjectId,examId,classId});
  matches.push(Object.freeze({settingsId:doc.id,schoolId,subjectId,examId,classId,active:true,settingsVersion:resolved.version,components}));
 }
 if(matches.length!==1)throw Object.assign(new Error(matches.length?'Multiple active subject examination settings found':'No active subject examination settings found'),{code:matches.length?'smss/duplicate-exam-settings':'smss/no-exam-settings'});
 return matches[0];
}
