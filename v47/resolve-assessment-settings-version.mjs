import {resolveAssessmentSettingsVersion,assessmentSettingsVersionId} from './assessment-settings-versioning.mjs';

// Resolve the exact active immutable settings revision. Legacy root documents
// are accepted only when no version history exists; orphan history fails closed.
export async function loadResolvedAssessmentSettingsVersion({db,api,settings,revalidate}){
 if(!db||!api||typeof api.doc!=='function'||typeof api.getDoc!=='function'||
    typeof api.collection!=='function'||typeof api.query!=='function'||
    typeof api.limit!=='function'||typeof api.getDocs!=='function'||
    typeof revalidate!=='function')throw Error('Version-aware Assessment Settings reader required');
 const {id,schoolId}=settings??{};
 if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||
    typeof schoolId!=='string'||!/^[0-9]{5,20}$/.test(schoolId))throw Error('Invalid versioned Assessment Settings identity');
 const headRef=api.doc(db,'schools',schoolId,'mark_settings_heads',id);
 await revalidate();
 const headSnap=await api.getDoc(headRef);
 await revalidate();
 if(!headSnap?.exists?.()){
  const versionsQuery=api.query(api.collection(db,'schools',schoolId,'mark_settings',id,'versions'),api.limit(1));
  const orphan=await api.getDocs(versionsQuery);
  await revalidate();
  if(!Array.isArray(orphan?.docs)||orphan.docs.length>1)throw Error('Invalid legacy settings history lookup');
  if(orphan.docs.length)throw Error('Orphan assessment settings versions; manual review required');
  return resolveAssessmentSettingsVersion({settings,head:null,versions:[]});
 }
 const head=headSnap.data();
 if(!head||typeof head.versionId!=='string')throw Error('Invalid active assessment settings pointer');
 const expected=assessmentSettingsVersionId(id,head.activeVersion);
 if(head.versionId!==expected)throw Error('Assessment settings pointer version mismatch');
 const versionRef=api.doc(db,'schools',schoolId,'mark_settings',id,'versions',expected);
 const versionSnap=await api.getDoc(versionRef);
 await revalidate();
 if(!versionSnap?.exists?.())throw Error('Active immutable Assessment Settings version missing');
 return resolveAssessmentSettingsVersion({settings,head,versions:[versionSnap.data()]});
}
