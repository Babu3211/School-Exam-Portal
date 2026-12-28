// Subject Manager — pure helpers (no Firebase). One simple place for a School Admin to
// add, edit and delete subjects and their per-exam full-marks settings.
import {nebParts} from './neb-subject-catalog.mjs';
import {prepareNewSubjectExamSettings} from './create-subject-exam-settings.mjs';
import {iemisSubjectKey} from './iemis-ledger.js';
import {legacySettingsSubjectKey} from './preview-v46-mark-settings-migration.mjs';
import {englishSubjectName} from './subject-english-name.mjs';
import {isEnglishSubjectName} from './subject-validation.mjs';
import {iemisEntrySchema} from './iemis-entry.js';
import {laterTermSettingsForm} from './later-term-settings-form.mjs';

export const MAIN_TERMS=Object.freeze([['1st','First Term'],['2nd','Second Term'],['3rd','Third Term'],['final','Final Term']]);
export const EXTRA_TERMS=Object.freeze([['weekly','Weekly'],['monthly','Monthly']]);
export const termLabel=t=>[...MAIN_TERMS,...EXTRA_TERMS].find(x=>x[0]===t)?.[1]??t;
export const isPrimaryClass=c=>/^[1-5]$/.test(String(c));
const COUNT='No. of Learning Achievement',OBTAINED='Obtained Learning Achievement';

export function primaryAchievements(settings){
 const c=settings?.components;
 if(!Array.isArray(c)||c.length!==2)return null;
 const count=c.find(x=>/^no\.?\s*of\s*learning achievement$/i.test(String(x?.name).trim()));
 const got=c.find(x=>/^obtained learning achievement$/i.test(String(x?.name).trim()));
 return count&&got?{count:count.fullMarks,full:got.fullMarks}:null;
}
// One short line a teacher understands, e.g. "सिकाइ उपलब्धि १० · पूर्णाङ्क ४०".
export function settingsSummary(settings){
 const p=primaryAchievements(settings);
 if(p)return 'सिकाइ उपलब्धि '+np(p.count)+' · पूर्णाङ्क '+np(p.full);
 const c=Array.isArray(settings?.components)?settings.components:[];
 if(!c.length)return '';
 const total=c.reduce((n,x)=>n+Number(x.fullMarks||0),0);
 return c.map(x=>x.name+' '+np(x.fullMarks)).join(' + ')+' = '+np(total);
}
export const np=n=>String(n).replace(/[0-9]/g,d=>'०१२३४५६७८९'[d]);

// Build validated settings. Primary: one number (achievements); full marks = ×4.
// Other classes: up to 6 parts (name + full marks); existing keys are kept so
// already-entered drafts keep matching their part.
export function buildSettings({schoolId,classId,subjectId,examId,achievements,parts,previous}){
 let components;
 if(isPrimaryClass(classId)){
  const n=Number(achievements);
  if(!Number.isSafeInteger(n)||n<1||n>1250)throw Error('सिकाइ उपलब्धि संख्या १ देखि १२५० सम्मको पूर्ण अङ्क हुनुपर्छ।');
  components=[{key:'count',name:COUNT,fullMarks:n},{key:'obtained',name:OBTAINED,fullMarks:n*4}];
 }else{
  if(!Array.isArray(parts)||parts.length<1||parts.length>6)throw Error('कम्तीमा १ र बढीमा ६ भाग राख्नुहोस्।');
  const old=Array.isArray(previous?.components)?previous.components:[];
  const used=new Set();
  components=parts.map((p,i)=>{
   const name=String(p?.name??'').trim(),full=Number(p?.fullMarks);
   if(!name||name.length>160)throw Error('भाग '+np(i+1)+' को नाम लेख्नुहोस्।');
   if(!Number.isFinite(full)||full<=0||full>100000)throw Error('भाग '+np(i+1)+' को पूर्णाङ्क ० भन्दा बढी हुनुपर्छ।');
   let key=old[i]?.key;
   if(typeof key!=='string'||!/^[A-Za-z][A-Za-z0-9_-]{0,63}$/.test(key)||used.has(key)){const taken=new Set([...used,...old.map(o=>o.key)]);let k=1;while(taken.has('component_'+k))k++;key='component_'+k}
   used.add(key);return {key,name,fullMarks:full};
  });
  if(new Set(components.map(c=>c.name.toLowerCase())).size!==components.length)throw Error('भागका नाम दोहोरिनु हुँदैन।');
 }
 const s=prepareNewSubjectExamSettings({schoolId,classId,subjectId,examId,components});
 return {id:s.id,schoolId:s.schoolId,classId:s.classId,subjectId:s.subjectId,examId:s.examId,active:true,components:s.components.map(c=>({key:c.key,name:c.name,fullMarks:c.fullMarks}))};
}
// Ready-made parts for classes 6+ (editable after choosing).
// Subject-level Theory/Internal split (subject document defaults only).
function subjectLevelParts(classId,name){
 const n=Number(classId),computer=/computer|कम्प्युटर/i.test(String(name));
 if(n>=9&&n<=10&&computer)return [{name:'Theory',fullMarks:50},{name:'Practical',fullMarks:50}];
 if(n>=11&&n<=12)return nebParts(name);
 if(n>=9&&n<=10)return [{name:'Theory',fullMarks:75},{name:'Internal',fullMarks:25}];
 if(n>=6&&n<=8)return [{name:'Theory',fullMarks:50},{name:'Internal',fullMarks:50}];
 return [{name:'Theory',fullMarks:100}];
}
const IEMIS_TERM={'1st':'first','2nd':'second','3rd':'third',final:'annual',weekly:'other',monthly:'other'};
// Ready-made parts for one exam (editable before saving):
// Classes 6-10 = V46 IEMIS (Participation, Practical/Project, Term Examination;
// Final adds Total of Term + TH (Theory)); Classes 11-12 = NEB Theory + Internal/Practical.
export function partTemplates(classId,name,term='1st'){
 const n=Number(classId);
 if(n>=6&&n<=10)return iemisEntrySchema(String(n),IEMIS_TERM[term]||'first',String(name)).map(c=>({name:c.name,fullMarks:c.max}));
 if(n>=11&&n<=12)return nebParts(name);
 return [{name:'Theory',fullMarks:100}];
}
// Suggestion for a new exam's Settings from this subject's other exams.
// Classes 1-5: same Learning Achievement count. Classes 6-10: keep the school's
// own 1st-term maxima with the V46 later-term names (Final adds TH (Theory)).
export function suggestFromOtherTerms({schoolId,classId,subject,term,own}){
 const others=(own||[]).filter(x=>x&&x.examId!==term&&x.subjectId===subject.id);
 if(isPrimaryClass(classId)){
  for(const t of ['1st','2nd','3rd','final','weekly','monthly']){const p=primaryAchievements(others.find(x=>x.examId===t));if(p)return {achievements:p.count,from:t}}
  return null;
 }
 const first=others.find(x=>x.examId==='1st');
 if(first&&['11','12'].includes(String(classId)))return {parts:first.components.map(c=>({name:c.name,fullMarks:c.fullMarks})),from:'1st'};
 if(first&&['2nd','3rd','final'].includes(term)){
  try{return {parts:laterTermSettingsForm({schoolId,classId:String(classId),subject:{...subject,schoolId,class:String(classId),active:true},first,examId:term}).settings.components.map(c=>({name:c.name,fullMarks:c.fullMarks})),from:'1st'}}catch{}
 }
 return null;
}
// First Term's settings for a later term, every class together. Only what the later term does not have yet is
// copied; a subject set there with other full marks is listed in changes. Final has its own Theory paper and is not copied.
export const COPY_TERMS=Object.freeze(['2nd','3rd']);
export function firstTermCopies({schoolId,term,subjects,settings}){
 if(!COPY_TERMS.includes(term))throw Error('Unsupported term');
 const has=new Map(settings.filter(s=>s.examId===term).map(s=>[s.classId+'_'+s.subjectId,s])),byId=new Map(subjects.map(s=>[s.id,s])),copies=[],changes=[],failed=[],marks=s=>(s.components??[]).map(c=>Number(c.fullMarks)).join();
 for(const first of settings){
  const subject=byId.get(first.subjectId),classId=first.classId;
  if(first.examId!=='1st'||first.active===false||!subject||subject.active===false||subject.class!==classId)continue;
  const previous=has.get(classId+'_'+subject.id);
  const hint=suggestFromOtherTerms({schoolId,classId,subject,term,own:[first]});
  const [a,b,more]=first.components??[]; // Classes 1–5 with other part names: count and count × 4 are still the same marks
  try{
   const data=buildSettings({schoolId,classId,subjectId:subject.id,examId:term,previous,achievements:hint?.achievements??(b&&!more&&b.fullMarks===a.fullMarks*4?a.fullMarks:undefined),parts:hint?.parts??first.components.map(c=>({name:c.name,fullMarks:c.fullMarks}))});
   if(!previous)copies.push({subject,classId,data});else if(marks(previous)!==marks(data))changes.push({subject,classId,data});
  }catch{failed.push('Class '+classId+' '+subject.name)}
 }
 return {copies,changes,failed};
}
export function newSubjectId(classId,name,existing){
 const base=('c'+String(classId)+'_'+String(name).toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'_').replace(/^_|_$/g,'')).slice(0,60)||'c'+classId+'_subject';
 let id=base,i=2;while(existing.has(id))id=base+'_'+i++;
 return id;
}
// Subject fields required by the existing create rule; settings decide real marks.
export function defaultSubjectMarks(classId,name){
 const n=Number(classId);
 if(n>=1&&n<=5)return {theoryFullMarks:0,practicalFullMarks:0};
 const [a,b]=subjectLevelParts(classId,name);
 return {theoryFullMarks:a.fullMarks,practicalFullMarks:b?.fullMarks??0};
}
// Renaming breaks the name match old (V46) marks use in reports; allow only same key.
export function renameKeepsOldMarks(oldName,newName,classId){
 if(iemisSubjectKey(oldName)===iemisSubjectKey(newName))return true;
 const key=legacySettingsSubjectKey(oldName,classId);return !!key&&key===legacySettingsSubjectKey(newName,classId);
}
// Subjects still named in Nepali, with the English name to offer ('' when it is not known).
export function nepaliNamedSubjects(subjects){
 return subjects.filter(s=>s.active===true&&!isEnglishSubjectName(s.name)).map(s=>({...s,english:englishSubjectName(s.name)??''}));
}
// Split deletes into batches; the first batch must contain the anchor (subject or setting).
export function deleteBatches(anchor,dependents,size=450){
 const all=[...anchor,...dependents];const out=[];
 for(let i=0;i<all.length;i+=size)out.push(all.slice(i,i+size));
 return out;
}
export function countsText(counts){
 const label={settings:'मूल्याङ्कन सेटिङ',saves:'सेभ गरिएका कक्षाका अङ्क',drafts:'Draft',teacherDrafts:'शिक्षकका Draft',marks:'अङ्क (पुराना सहित)',assignments:'शिक्षक तोकाइ',studentSubjects:'विद्यार्थी–विषय तोकाइ',electives:'ऐच्छिक सूची'};
 return Object.entries(counts).filter(([,n])=>n>0).map(([k,n])=>'• '+(label[k]??k)+': '+np(n)).join('\n')||'• सम्बन्धित अभिलेख छैन';
}
