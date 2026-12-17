import {prepareReviewableLegacySettingsEditor} from '../preview-v46-mark-settings-migration.mjs';

const terms = Object.freeze(['1st','2nd','final']);
const groups = Object.freeze({'1-3':['1','2','3'],'4-5':['4','5'],'6-8':['6','7','8'],'9-10':['9','10']});
const groupFor = cls => Object.keys(groups).find(group=>groups[group].includes(String(cls))) ?? null;
const norm = value => String(value??'').normalize('NFC').trim().toLocaleLowerCase('en');
function componentSignature(rows){
 if(!Array.isArray(rows)||rows.length<1||rows.length>6)throw Error('Invalid component list');
 return JSON.stringify(rows.filter(row=>!/^TH\b|THEORY/i.test(String(row?.name??'').trim())).map(row=>{
  if(typeof row?.name!=='string'||!row.name.trim()||typeof row.fullMarks!=='number'||!Number.isFinite(row.fullMarks)||row.fullMarks<=0)throw Error('Invalid component');
  return {name:norm(row.name),fullMarks:row.fullMarks};
 }));
}

/**
 * Read-only V46 shared Settings -> V47 term-scoped Settings parity inventory.
 * Only aggregate class/term counts leave the runner; never returns names or marks.
 */
export function summarizeV46SettingsParity({schoolId,legacySettings,subjects,targetSettings}){
 if(typeof schoolId!=='string'||!/^\d{5,20}$/.test(schoolId)||!Array.isArray(legacySettings)||legacySettings.length>500||!Array.isArray(subjects)||subjects.length>500||!Array.isArray(targetSettings)||targetSettings.length>3000)throw Error('Bounded V46/V47 Settings inventory required');
 const legacy=legacySettings.map(row=>({id:row.id,fields:{...row.fields,schoolId}}));
 const activeSubjects=subjects.filter(s=>s?.active===true&&s.schoolId===schoolId&&typeof s.id==='string'&&typeof s.class==='string'&&typeof s.name==='string');
 const scopedSettings=targetSettings.filter(s=>s?.schoolId===schoolId&&s.active===true&&typeof s.classId==='string'&&typeof s.subjectId==='string'&&typeof s.examId==='string');
 const result={
  schoolId,
  sourceLegacySettings:legacySettings.length,
  activeSubjects:activeSubjects.length,
  targetSettings:targetSettings.length,
  targetActiveSettings:scopedSettings.length,
  targetCommonSettings:targetSettings.filter(s=>s?.active===true&&s.id===String(s.classId)+'_'+String(s.subjectId)).length,
  targetTermScopedSettings:scopedSettings.filter(s=>s.id===String(s.classId)+'_'+String(s.subjectId)+'_'+String(s.examId)).length,\n  targetInactiveTermScopedSettings:targetSettings.filter(s=>s?.schoolId===schoolId&&s.active!==true&&typeof s.classId==='string'&&typeof s.subjectId==='string'&&terms.includes(String(s.examId))&&s.id===String(s.classId)+'_'+String(s.subjectId)+'_'+String(s.examId)).length,
  classes:{}
 };
 for(const cls of ['1','2','3','4','5','6','7','8','9','10']){
  const classSubjects=activeSubjects.filter(s=>s.class===cls);
  const group=groupFor(cls);
  const classLegacy=legacy.filter(r=>r.fields?.classGroup===group);
  const row={activeSubjects:classSubjects.length,legacySource:{matched:0,missing:0,equivalentDuplicates:0,ambiguous:0,identity:0,scope:0,invalid:0,missingSubjectIds:[],ambiguousSubjectIds:[],invalidSubjectIds:[]},terms:Object.fromEntries(terms.map(term=>[term,{matched:0,missing:0,duplicate:0,conflict:0,invalid:0,missingSubjectIds:[],duplicateSubjectIds:[],conflictSubjectIds:[],invalidSubjectIds:[],inactiveExistingSubjectIds:[],existingDocumentCounts:{}}]))};
  for(const subject of classSubjects){
   let expected=null;
   try{
    const preview=prepareReviewableLegacySettingsEditor({schoolId,classId:cls,subjectId:subject.id,examId:'1st',subjects:classSubjects,records:classLegacy});
    expected=componentSignature(preview.settings.components);
    row.legacySource.matched++;
    if(preview.equivalentSources===true)row.legacySource.equivalentDuplicates++;
   }catch(error){
    const message=String(error?.message??'');
    if(message==='No matching saved legacy settings'){row.legacySource.missing++;row.legacySource.missingSubjectIds.push(subject.id);}
    else if(message==='Multiple preferred legacy settings'){row.legacySource.ambiguous++;row.legacySource.ambiguousSubjectIds.push(subject.id);}
    else if(message==='Legacy subject identity is ambiguous')row.legacySource.identity++;
    else if(message==='Invalid legacy class-specific scope')row.legacySource.scope++;
    else {row.legacySource.invalid++;row.legacySource.invalidSubjectIds.push(subject.id);}
   }
   for(const term of terms){
    const allMatches=targetSettings.filter(s=>s?.schoolId===schoolId&&s.classId===cls&&s.subjectId===subject.id&&s.examId===term);\n    row.terms[term].existingDocumentCounts[subject.id]=allMatches.length;\n    if(allMatches.some(s=>s.active!==true))row.terms[term].inactiveExistingSubjectIds.push(subject.id);\n    const matches=allMatches.filter(s=>s.active===true);
    if(matches.length===0){row.terms[term].missing++;row.terms[term].missingSubjectIds.push(subject.id);continue;}
    if(matches.length>1){row.terms[term].duplicate++;row.terms[term].duplicateSubjectIds.push(subject.id);continue;}
    if(expected===null){row.terms[term].invalid++;continue;}
    try{
     if(componentSignature(matches[0].components)===expected)row.terms[term].matched++;
     else {row.terms[term].conflict++;row.terms[term].conflictSubjectIds.push(subject.id);}
    }catch{row.terms[term].invalid++;row.terms[term].invalidSubjectIds.push(subject.id);}
   }
  }
  result.classes[cls]=row;
 }
 return result;
}
