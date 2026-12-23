// Saved CDC assessment records of Classes 1–5: read once per scope, looked up per outcome.
// The same create-only collections V46 uses; nothing here grades, changes or deletes a record.
import {primarySubjectKey} from './primary-assessment-teacher-worksheet.mjs';
import {indicatorOutcomeId,isIndicatorModel,themeSlots} from './primary-assessment-cdc-form.mjs';

const YEAR='2083';
const plain=s=>String(s??'').normalize('NFC').toLowerCase().replace(/\s+/g,' ').trim();
const millis=v=>typeof v?.toMillis==='function'?v.toMillis():Number.isFinite(v?.seconds)?v.seconds*1000:typeof v==='number'?v:Date.parse(v)||0;
const newestFirst=(a,b)=>millis(b.createdAt)-millis(a.createdAt)||String(b.date??'').localeCompare(String(a.date??''))||String(b.id).localeCompare(String(a.id));
const collectionOf=r=>Array.isArray(r.indicators)?'cdc_serofero_indicators':'cdc_observations';
const key=(...parts)=>parts.join('\u0001');

export function createAssessmentRecordStore({db,api,schoolId,check}){
 const cache=new Map();
 const covers=(outer,inner)=>Object.entries(outer).every(([k,v])=>inner[k]===v);
 const query=(name,scope)=>api.query(api.collection(db,'schools',schoolId,name),api.where('schoolId','==',schoolId),api.where('academicYear','==',YEAR),...Object.entries(scope).map(([k,v])=>api.where(k,'==',v)));
 const cached=(name,scope)=>[...cache.values()].find(c=>c.name===name&&covers(c.scope,scope));
 return Object.freeze({
  /** scope: any of className, subjectId, unit, studentId. confirmRead(n) may refuse a large read. */
  async read(names,scope,{confirmRead=null}={}){
   const missing=names.filter(n=>!cached(n,scope));
   if(confirmRead&&missing.length){
    let n=0;for(const name of missing){check();n+=(await api.getCountFromServer(query(name,scope))).data().count}
    check();if(!await confirmRead(n))return null;
   }
   for(const name of missing){
    check();const snap=await api.getDocsFromServer(query(name,scope));check();
    const records=snap.docs.map(d=>({...d.data(),id:d.id}));
    if(records.some(r=>r.schoolId!==schoolId))throw Error('Foreign assessment record');
    cache.set(key(name,JSON.stringify(scope)),{name,scope:{...scope},records});
   }
   return names.flatMap(name=>cached(name,scope).records.filter(r=>covers(scope,r)));
  },
  add(records){
   for(const r of records)for(const c of cache.values())if(c.name===collectionOf(r)&&covers(c.scope,r)&&!c.records.some(o=>o.id===r.id))c.records.push(r);
  },
  clear(){cache.clear()}
 });
}

/**
 * Newest record for every student, theme, outcome and stage of one subject.
 * knownSubjectIds lets records moved from V46 under an older subject ID be matched by subject name.
 */
export function indexSubjectRecords(model,records,knownSubjectIds=new Set([model.subjectId])){
 const binary=isIndicatorModel(model),latest=new Map(),counts=new Map();
 const mine=records.filter(r=>Array.isArray(r.indicators)===binary&&(r.subjectId===model.subjectId||!knownSubjectIds.has(r.subjectId)&&primarySubjectKey(r.subject)===model.key)).sort(newestFirst);
 for(const r of mine){
  const valid=binary?r.indicators.length===4&&r.indicators.every(v=>typeof v==='boolean'):Number.isInteger(r.level)&&r.level>=1&&r.level<=4;
  if(!valid)continue;
  // Records saved before the two stages were separated belong to regular assessment.
  const k=key(r.studentId,plain(r.unit),binary?r.outcomeId:plain(r.topic),r.stage==='support'?'support':'regular'),rank=r.stage?1:0,old=latest.get(k);
  counts.set(k,(counts.get(k)??0)+1);
  if(!old||rank>old.rank)latest.set(k,{r,rank});
 }
 const keyOf=(studentId,themeIndex,i,stage)=>key(studentId,plain(model.themes[themeIndex].theme),binary?indicatorOutcomeId(model,themeIndex,i):plain(themeSlots(model,themeIndex)[i].sourceText?.title),stage);
 return Object.freeze({
  cell(studentId,themeIndex,i,stage){
   const r=latest.get(keyOf(studentId,themeIndex,i,stage))?.r;if(!r)return null;
   return {v:binary?r.indicators:r.level,date:r.date??'',note:r.feedback??'',method:r.method??'',tools:r.usedTools??['','','','']};
  },
  count:(studentId,themeIndex,i,stage)=>counts.get(keyOf(studentId,themeIndex,i,stage))??0
 });
}
/** One entry of the worksheet in the shape saveCanonicalCdcAssessment stores. */
export function assessmentRecord({model,themeIndex,slotIndex,stage,value,date,note='',method='',tools=[],revision=0}){
 const theme=model.themes[themeIndex],source=themeSlots(model,themeIndex)[slotIndex].sourceText,common={unit:theme.theme,stage,date,...(revision?{revision}:{})};
 if(isIndicatorModel(model))return {kind:'indicator',...common,outcomeId:indicatorOutcomeId(model,themeIndex,slotIndex),indicators:[...value],...(tools.some(Boolean)?{usedTools:[...tools]}:{})};
 return {kind:'observation',...common,unitEn:theme.en||undefined,topic:source.title,topicAlt:source.titleEn||source.alt||undefined,level:value,method,evidence:'',feedback:note};
}
/** The same entry as a stored document, so the page shows it without reading it again. */
export function savedRecord({model,student,record,id,now=Date.now()}){
 const {kind,revision,...rest}=record;
 return {...rest,id,schoolId:model.schoolId,studentId:student.id,className:model.grade,section:String(student.section??''),subjectId:model.subjectId,subject:model.subjectName,academicYear:YEAR,createdAt:now};
}
