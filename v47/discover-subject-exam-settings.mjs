import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
// Find the unique common active Settings record for a verified school/class/subject.
// examId is validated as a marks-term selector only; it is not part of Settings identity.
// Fail closed on zero or multiple matches. No default marks or hardcoded Computer maxima.
export async function discoverVerifiedSubjectExamSettings({db,api,schoolId,subjectId,examId,classId,revalidate}){
 if(!db||!api||['collection','query','where','limit','getDocs'].some(k=>typeof api[k]!=='function')||typeof revalidate!=='function')throw new Error('Verified Firestore settings discovery required');
 for(const [key,value] of Object.entries({schoolId,subjectId,examId,classId}))if(typeof value!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(value))throw new Error('Invalid '+key);
 if(!/^\d{5,20}$/.test(schoolId))throw new Error('Invalid IEMIS school ID');
 await revalidate();
 const scoped=api.query(api.collection(db,'schools',schoolId,'mark_settings'),api.where('id','==',classId+'_'+subjectId),api.where('subjectId','==',subjectId),api.where('classId','==',classId),api.where('active','==',true),api.limit(2));
 const snapshot=await api.getDocs(scoped);
 await revalidate();
 if(!Array.isArray(snapshot?.docs)||snapshot.docs.length>2)throw new Error('Examination settings list too large or invalid');
 const matches=[];
 for(const doc of snapshot.docs){
  const data=doc.data();
  if(data?.subjectId!==subjectId||String(data?.classId)!==classId||data?.active!==true)throw new Error('Examination settings query returned an unexpected record');
  if(data?.schoolId!==schoolId)throw new Error('Examination settings belong to another school');
  if(typeof doc.id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(doc.id)||data.id!==doc.id)throw new Error('Invalid examination settings identity');
  const components=validateConfiguredMarkComponents(data,{schoolId,subjectId,classId});
  matches.push(Object.freeze({settingsId:doc.id,schoolId,subjectId,classId,active:true,components}));
 }
 if(matches.length!==1)throw Object.assign(new Error(matches.length?'Multiple active subject examination settings found':'No active subject examination settings found'),{code:matches.length?'smss/duplicate-exam-settings':'smss/no-exam-settings'});
 return matches[0];
}
