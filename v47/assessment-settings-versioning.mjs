import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {validateSchoolId} from './school-paths.mjs';
import {validateExamTerm} from './term-catalog.mjs';

export const ASSESSMENT_SETTINGS_VERSION_FORMAT='smss-v47-assessment-settings-version-v1';
const classes=new Set(['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))]);
const safeId=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
export function assessmentSettingsVersionId(settingsId,version){
 if(!safeId(settingsId)||!Number.isSafeInteger(version)||version<1||version>1000000)throw Error('Invalid assessment settings version identity');
 return settingsId+'_v'+version;
}
export function prepareAssessmentSettingsVersion({settings,components,version,createdBy,createdAt=null,previousVersionId=null}){
 if(!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('Existing assessment settings required');
 const {id,schoolId,classId,subjectId,examId}=settings;
 validateSchoolId(schoolId);
 if(!classes.has(classId)||!safeId(subjectId))throw Error('Invalid assessment settings scope');
 validateExamTerm(examId);
 if(id!==classId+'_'+subjectId+'_'+examId||id.length>128)throw Error('Assessment settings identity mismatch');
 if(!Number.isSafeInteger(version)||version<1||version>1000000)throw Error('Invalid assessment settings version');
 if(!safeId(createdBy))throw Error('Verified administrator identity required');
 if(previousVersionId!==null&&previousVersionId!==assessmentSettingsVersionId(id,version-1))throw Error('Previous settings version mismatch');
 const normalized=validateConfiguredMarkComponents({schoolId,classId,subjectId,examId,active:true,components},{schoolId,classId,subjectId,examId});
 if(normalized.length<1||normalized.length>6||new Set(normalized.map(c=>c.key)).size!==normalized.length)throw Error('Invalid assessment components');
 const versionId=assessmentSettingsVersionId(id,version);
 return Object.freeze({format:ASSESSMENT_SETTINGS_VERSION_FORMAT,versionId,settingsId:id,schoolId,classId,subjectId,examId,version,previousVersionId,components:Object.freeze(normalized.map(c=>Object.freeze({...c}))),createdBy,createdAt});
}
export function legacyAssessmentSettingsVersion(settings){
 if(!settings||typeof settings!=='object'||Array.isArray(settings))throw Error('Legacy assessment settings required');
 return prepareAssessmentSettingsVersion({settings,components:settings.components,version:1,createdBy:'legacy_import',createdAt:null,previousVersionId:null});
}
export function resolveAssessmentSettingsVersion({settings,head,versions=[]}){
 if(!settings||typeof settings!=='object'||Array.isArray(settings)||!Array.isArray(versions))throw Error('Assessment settings history required');
 if(!head){
  if(versions.length)throw Error('Orphan assessment settings versions; manual review required');
  return legacyAssessmentSettingsVersion(settings);
 }
 const keys=['format','settingsId','schoolId','classId','subjectId','examId','activeVersion','versionId','updatedBy'];
 if(typeof head!=='object'||Array.isArray(head)||Object.keys(head).sort().join(',')!==keys.sort().join(','))throw Error('Invalid active assessment settings pointer');
 if(head.format!=='smss-v47-assessment-settings-head-v1'||head.settingsId!==settings.id||head.schoolId!==settings.schoolId||head.classId!==settings.classId||head.subjectId!==settings.subjectId||head.examId!==settings.examId||!Number.isSafeInteger(head.activeVersion)||head.activeVersion<1||head.versionId!==assessmentSettingsVersionId(settings.id,head.activeVersion)||!safeId(head.updatedBy))throw Error('Assessment settings pointer scope mismatch');
 if(versions.length!==1)throw Error('Exactly one active immutable settings version must be supplied');
 const version=versions[0];
 if(!version||version.format!==ASSESSMENT_SETTINGS_VERSION_FORMAT||version.versionId!==head.versionId||version.settingsId!==settings.id||version.schoolId!==settings.schoolId||version.classId!==settings.classId||version.subjectId!==settings.subjectId||version.examId!==settings.examId||version.version!==head.activeVersion)throw Error('Active assessment settings version mismatch');
 const verified=prepareAssessmentSettingsVersion({settings,components:version.components,version:version.version,createdBy:version.createdBy,createdAt:version.createdAt,previousVersionId:version.previousVersionId});
 if(verified.versionId!==version.versionId)throw Error('Assessment settings version integrity failure');
 return verified;
}
