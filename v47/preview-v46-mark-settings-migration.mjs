import {englishSubjectName,hasNepaliText} from './subject-english-name.mjs';
import {validateConfiguredMarkComponents} from './configured-mark-preflight.mjs';
import {primarySubjectKey} from './primary-assessment-teacher-worksheet.mjs';
import {iemisSubjectKey} from './iemis-ledger.js';
import {previewV46PrimaryAchievementSettings} from './preview-v46-primary-achievement-settings.mjs';
import {prepareNewSubjectExamSettings} from './create-subject-exam-settings.mjs';

// READ-ONLY V46 -> V47 compatibility preview. No database writes.
// V46 uses classGroup/subject and component name/fullMarks; V47 requires
// an explicit school/class/exam/subject identity. Never guess the exam term.
const groups={'1-3':['1','2','3'],'4-5':['4','5'],'6-8':['6','7','8'],'9-10':['9','10']};
export const isLegacyPrimaryAchievement=legacy=>Array.isArray(legacy?.components)&&legacy.components.some(c=>typeof c?.name==='string'&&/^(?:no\.?\s*of\s*learning achievement|obtained learning achievement)$/i.test(c.name.trim()));
const safeId=value=>typeof value==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(value);
export function previewV46MarkSettingsMigration({legacy,schoolId,classId,subjectId,examId,verifiedSubjectName}){
 if(!/^\d{5,20}$/.test(schoolId)||![...Object.values(groups).flat(),'ECD','LKG','UKG','11','12'].includes(classId)||!safeId(subjectId)||!['weekly','monthly','1st','2nd','3rd','final'].includes(examId))throw new Error('Explicit verified V47 school, class, subject and exam identity required');
 if(!legacy||!groups[legacy.classGroup]?.includes(classId))throw new Error('Legacy class group does not include target class');
 if(typeof legacy.className==='string'&&legacy.className.trim()&&legacy.className.trim()!==classId)throw new Error('Legacy class-specific setting belongs to another class');
 if(typeof legacy.subject!=='string'||!legacy.subject.trim()||typeof verifiedSubjectName!=='string'||legacy.subject.trim().toLocaleLowerCase('en')!==verifiedSubjectName.trim().toLocaleLowerCase('en'))throw new Error('Legacy subject name does not match verified subject');
 if(!Array.isArray(legacy.components)||legacy.components.length<1||legacy.components.length>6)throw new Error('Legacy components missing or exceed V46 six-part limit');
 // V46 primary classes use achievement counts and derived full marks, not
 // ordinary obtained-mark components. These need a dedicated IEMIS mapping.
 if(['1-3','4-5'].includes(legacy.classGroup)&&isLegacyPrimaryAchievement(legacy))throw new Error('Primary learning-achievement settings require dedicated IEMIS migration; ordinary marks conversion forbidden');
 if(legacy.totalFullMarks!==undefined&&(!Number.isFinite(legacy.totalFullMarks)||Math.abs(legacy.components.reduce((n,c)=>n+Number(c?.fullMarks??NaN),0)-legacy.totalFullMarks)>0.000001))throw new Error('Legacy total full marks mismatch');
 const used=new Set();
 const components=legacy.components.map((part,index)=>{
  if(!part||typeof part.name!=='string'||!part.name.trim()||typeof part.fullMarks!=='number'||!Number.isFinite(part.fullMarks)||part.fullMarks<=0||part.fullMarks>5000)throw new Error('Legacy component needs a positive full marks value');
  const key='component_'+String(index+1);
  if(used.has(key))throw new Error('Duplicate generated component key');
  used.add(key);
  return {key,name:part.name.trim(),fullMarks:part.fullMarks};
 });
 const settings={schoolId,classId,subjectId,examId,active:true,components};
 validateConfiguredMarkComponents(settings,{schoolId,classId,subjectId,examId});
 return Object.freeze({settings:Object.freeze({...settings,components:Object.freeze(components.map(x=>Object.freeze(x)))}),writeAuthorized:false,requiresManualApproval:true,warning:'Read-only preview: verify subject identity, term, class and component maxima before any migration'});
}

export const legacySettingsClassValue=v=>(typeof v==='string'||typeof v==='number'?String(v):'').trim().replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d))).match(/^(?:(?:class|कक्षा)\s*)?([1-9]|10)$/i)?.[1];
const hasLegacyValue=v=>v!==undefined&&v!==null&&v!=='';

// Share the existing candidate aliases with the staged audit. Aliases are
// suggestions only; the administrator sees the original label before saving.
export function legacySettingsSubjectKey(label,grade){
 if(typeof label!=='string'||!label.trim())return null;
 // A subject renamed from Nepali to English keeps the marks saved under its earlier name.
 if(hasNepaliText(label))label=englishSubjectName(label)??label;
 // Narrow migration-only aliases from the bilingual saved Settings inventory.
 // Never change the frozen IEMIS grading/display helpers or stored names.
 const normalized=label.normalize('NFC').trim().toLowerCase().replace(/[(),]/g,' ').replace(/\s+/g,' ').trim();
 const n=Number(grade);
 if(n>=1&&n<=5&&normalized==='hamro dhunibeshi')return 'hamrodhunibeshi';
 if(n>=6&&n<=8){
  if(['health physical and creative arts','health physical and creative art','health physical & creative art','health physical & creative arts','स्वास्थ्य शारीरिक तथा सिर्जनात्मक कला'].includes(normalized))return 'health physical & creative art';
  if(['social studies and human values education','social studies and human value education','social studies & human values education','social studies & human value education','सामाजिक अध्ययन तथा मानव मूल्य शिक्षा','सामाजिक अध्ययन तथा मानवमूल्य शिक्षा'].includes(normalized))return 'social studies & human value education';
 }
 return n<=5?primarySubjectKey(label)??iemisSubjectKey(label):iemisSubjectKey(label);
}
// V46 index.html blob 1d5ab6bd9c8d1aed881b32b27cf19c78ecb58515,
// selectedEntrySetting() and updateMarkSubjectOptions(): class-specific
// saved record takes precedence over a group fallback. Never choose between
// multiple records at the preferred precedence or silently repair a bad record.
// This copies SAVED components only, not V46's derived annual theory column.
export function prepareLegacySettingsEditor({schoolId,classId,subjectId,examId,subjects,records}){
 const group=Object.keys(groups).find(g=>groups[g].includes(classId));
 if(!group||!Array.isArray(subjects)||subjects.length>100||!Array.isArray(records)||records.length>200)throw Error('Unsupported legacy settings scope');
 if(new Set(subjects.map(s=>s.id)).size!==subjects.length||new Set(records.map(r=>r.id)).size!==records.length)throw Error('Duplicate catalogue or settings identity');
 const subject=subjects.find(s=>s.id===subjectId&&s.active===true);
 const key=legacySettingsSubjectKey(subject?.name,classId);
 if(!key||subjects.filter(s=>s.active===true&&legacySettingsSubjectKey(s.name,classId)===key).length!==1)throw Error('Legacy subject identity is ambiguous');
 for(const r of records)if(!r||typeof r.id!=='string'||!r.id||r.id.includes('/')||r.fields?.schoolId!==schoolId||r.fields?.classGroup!==group)throw Error('Foreign or invalid legacy settings record');
 const candidates=records.filter(({fields:d})=>legacySettingsSubjectKey(d.subject,classId)===key&&
  !['classId','subjectId','examId','term','examName'].some(k=>d[k]!==undefined&&d[k]!==null&&d[k]!==''));
 // A malformed class-specific source must never masquerade as a group fallback.
 if(candidates.some(({fields:d})=>hasLegacyValue(d.className)&&!groups[group].includes(legacySettingsClassValue(d.className))))throw Error('Invalid legacy class-specific scope');
 const exact=candidates.filter(({fields:d})=>legacySettingsClassValue(d.className)===classId);
 const fallback=candidates.filter(({fields:d})=>!hasLegacyValue(d.className));
 const choices=exact.length?exact:fallback;
 if(choices.length!==1)throw Error(choices.length?'Multiple preferred legacy settings':'No matching saved legacy settings');
 const source=choices[0],legacy={...source.fields,subject:subject.name,...(exact.length?{className:classId}:{className:''})};
 const input={legacy,schoolId,classId,subjectId,examId,verifiedSubjectName:subject.name};
 let components;
 if(Number(classId)<=5&&isLegacyPrimaryAchievement(legacy)){
  const p=previewV46PrimaryAchievementSettings(input);
  components=[{key:'count',name:'No. of Learning Achievement',fullMarks:p.learningAchievementCount},{key:'obtained',name:'Obtained Learning Achievement',fullMarks:p.obtainedAchievementMaximum}];
 }else components=previewV46MarkSettingsMigration(input).settings.components;
 const settings=prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId,components});
 if(settings.components.some(c=>/[,\r\n]/.test(c.name)))throw Error('Legacy component label requires manual entry');
 return Object.freeze({settings,sourceId:source.id,sourceSubject:source.fields.subject,sourceScope:exact.length?'Class-specific':'Group fallback',writeAuthorized:false,requiresManualApproval:true});
}

 // Present a bounded, read-only explanation when the strict editor refuses
 // a source. This never selects an ambiguous source or prepares a write.
 export function explainLegacySettingsReview({schoolId,classId,subjectId,examId,subjects,records},error){
  const message=String(error?.message??'');
  const reason=message==='No matching saved legacy settings'?'missing':message==='Multiple preferred legacy settings'?'multiple':message==='Legacy subject identity is ambiguous'?'identity':message==='Invalid legacy class-specific scope'?'scope':'invalid';
  const labels={missing:'मिल्ने पुरानो Settings भेटिएन। विद्यालयको प्रमाणित शीर्षक र पूर्णाङ्कबाट मात्र नयाँ सेटिङ बनाउनुहोस्।',multiple:'एकभन्दा बढी समान विषयका पुराना Settings भेटिए। कुनै एक अभिलेख स्वतः छानिएको छैन।',identity:'विषयको पहिचान अस्पष्ट छ। दर्ता भएका विषय जाँच्नुहोस्।',scope:'पुरानो Settings को कक्षा पहिचान अमान्य छ।',invalid:'पुरानो शीर्षक वा पूर्णाङ्क प्रमाणित भएन। मूल अभिलेख जाँच्नुहोस्।'};
  const result={reason,notice:labels[reason],sources:[]};
  // Do not show data from malformed, foreign, or ambiguous catalogue scopes.
  if(reason!=='multiple'||!Array.isArray(subjects)||!Array.isArray(records)||records.length>200)return result;
  const group=Object.keys(groups).find(g=>groups[g].includes(classId));
  const sub=subjects.find(s=>s.id===subjectId&&s.active===true);
  const key=legacySettingsSubjectKey(sub?.name,classId);
  if(!group||!key||subjects.filter(s=>s.active===true&&legacySettingsSubjectKey(s.name,classId)===key).length!==1||records.some(r=>r.fields?.schoolId!==schoolId||r.fields?.classGroup!==group))return result;
  const candidates=records.filter(({fields:d})=>legacySettingsSubjectKey(d.subject,classId)===key&&!['classId','subjectId','examId','term','examName'].some(k=>hasLegacyValue(d[k])));
  const exact=candidates.filter(({fields:d})=>legacySettingsClassValue(d.className)===classId);
  const preferred=exact.length?exact:candidates.filter(({fields:d})=>!hasLegacyValue(d.className));
  if(preferred.length<2||preferred.length>10)return result;
  for(const source of preferred){
   try{
    const candidate=prepareLegacySettingsEditor({schoolId,classId,subjectId,examId,subjects,records:[source]});
    const pair=Number(classId)<=5&&isLegacyPrimaryAchievement(source.fields);
    result.sources.push({name:candidate.sourceSubject,components:candidate.settings.components.map(c=>({name:c.name,fullMarks:c.fullMarks})),fullMarks:pair?candidate.settings.components.find(c=>c.key==='obtained').fullMarks:candidate.settings.components.reduce((n,c)=>n+c.fullMarks,0)});
   }catch{result.sources.push({name:String(source.fields.subject),invalid:true})}
  }
  return result;
 }


// Admin-facing review only. The strict single-source editor remains unchanged.
// When every preferred saved source independently produces exactly the same
// validated configuration, show their shared configuration and all source
// identities. Never select a preferred language or modify either original.
export function prepareReviewableLegacySettingsEditor(input){
 try{return prepareLegacySettingsEditor(input)}
 catch(error){
  if(error?.message!=='Multiple preferred legacy settings')throw error;
  const {classId,subjectId,subjects,records}=input;
  const sub=subjects.find(s=>s.id===subjectId&&s.active===true);
  const key=legacySettingsSubjectKey(sub?.name,classId);
  const candidates=records.filter(({fields:d})=>legacySettingsSubjectKey(d.subject,classId)===key&&!['classId','subjectId','examId','term','examName'].some(k=>hasLegacyValue(d[k])));
  const exact=candidates.filter(({fields:d})=>legacySettingsClassValue(d.className)===classId);
  const preferred=exact.length?exact:candidates.filter(({fields:d})=>!hasLegacyValue(d.className));
  if(preferred.length<2||preferred.length>10)throw error;
  const ordered=[...preferred].sort((a,b)=>a.id<b.id?-1:a.id>b.id?1:0);
  let previews;
  try{previews=ordered.map(source=>prepareLegacySettingsEditor({...input,records:[source]}))}
  catch{throw error}
  const shared=JSON.stringify(previews[0].settings);
  if(previews.some(p=>JSON.stringify(p.settings)!==shared||p.sourceScope!==previews[0].sourceScope))throw error;
  // No representative source ID is chosen. Fresh batch review compares the
  // complete ordered source identity list as well as the exact shared settings.
  return Object.freeze({settings:previews[0].settings,sourceId:null,sourceIds:Object.freeze(previews.map(p=>p.sourceId)),sourceSubject:previews.map(p=>p.sourceSubject).join(' / '),sourceScope:previews[0].sourceScope,sourceLabels:Object.freeze(previews.map(p=>p.sourceSubject)),equivalentSources:true,writeAuthorized:false,requiresManualApproval:true});
 }
}
