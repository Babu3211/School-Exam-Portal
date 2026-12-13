// Exact school-owned class 2 settings review, no marks access and no writes.
import {createHash} from 'node:crypto';
import {prepareReviewableLegacySettingsEditor,legacySettingsSubjectKey} from '../preview-v46-mark-settings-migration.mjs';
const schoolId='300160003',classId='2',examId='1st';
const canonical=v=>JSON.stringify(Array.isArray(v)?v.map(x=>JSON.parse(canonical(x))):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,JSON.parse(canonical(v[k]))])):v);
export function reviewClass2EquivalentSettings({subjects,settings,sourceSettings}){
 if(![subjects,settings,sourceSettings].every(Array.isArray)||subjects.length>250||settings.length>250||sourceSettings.length>150)throw Error('Bounded inventory required');
 if([...subjects,...settings].some(x=>x.fields?.schoolId!==schoolId))throw Error('Foreign school');
 const catalog=subjects.filter(x=>x.fields.class===classId).map(x=>({id:x.id,name:x.fields.name,active:x.fields.active}));
 const matches=catalog.filter(x=>x.active===true&&legacySettingsSubjectKey(x.name,classId)===legacySettingsSubjectKey('Hamro Serofero',classId));
 if(matches.length!==1)throw Error('Exact subject required');
 const subject=matches[0];
 const args={schoolId,classId,subjectId:subject.id,examId,subjects:catalog};
 const original=prepareReviewableLegacySettingsEditor({...args,records:sourceSettings.filter(x=>x.fields.classGroup==='1-3').map(x=>({id:x.id,fields:{...x.fields,schoolId}}))});
 const target=prepareReviewableLegacySettingsEditor({...args,records:settings.filter(x=>x.fields.classGroup==='1-3')});
 if(!original.equivalentSources||!target.equivalentSources||original.sourceIds.length!==2||canonical(original.sourceIds)!==canonical(target.sourceIds)||canonical(original.settings)!==canonical(target.settings))throw Error('Two equivalent saved sources required in both projects');
 const prepared=target.settings;
 const maxima=prepared.components.map(x=>[x.key,x.fullMarks]);
 if(canonical(maxima)!==canonical([['count',33],['obtained',132]]))throw Error('Reviewed maxima changed');
 if(settings.some(x=>x.id===prepared.id||(x.fields.classId===classId&&x.fields.subjectId===subject.id&&x.fields.examId===examId)))throw Error('Already configured; do not overwrite');
 const digest=createHash('sha256').update(canonical({schoolId,sourceIds:original.sourceIds,prepared})).digest('hex');
 return {prepared,digest,summary:{schoolId,classId,subject:subject.name,examId,sourceCount:2,learningAchievements:33,fullMarks:132,digest,writeAuthorized:false,publicationAuthorized:false}};
}
