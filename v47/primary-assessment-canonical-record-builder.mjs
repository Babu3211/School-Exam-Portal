// Convert the existing V47 worksheet values into the exact V46 append-only
// CDC record shape. This module does not calculate grades or publish results.
import {draftThemeSlots} from './primary-assessment-teacher-worksheet.mjs';
import {validAssessmentDate2083} from './assessment-date-2083.mjs';

const dateAt=(rowDates,index,date)=>rowDates?.slice(index*10,index*10+10)||date;
const clean=(value,max=500)=>typeof value==='string'&&value.trim().length>0&&value.length<=max&&!Array.from(value).some(ch=>ch.charCodeAt(0)<32||ch.charCodeAt(0)===127);

export function buildCanonicalCdcRecords({model,themeIndex,stage,ratings,date,rowDates,remarks,previousRatings,previousDate,previousRowDates,previousRemarks,methods,previousMethods,usedTools,previousUsedTools}){
 const slots=draftThemeSlots(model,themeIndex),theme=model.themes[themeIndex],binary=model.key==='serophero';
 const width=binary?4:1,expected=slots.length*width;
 if(typeof ratings!=='string'||ratings.length!==expected||
    (binary?!/^[01_]+$/.test(ratings)||!/[01]/.test(ratings):!/^[1-4_]+$/.test(ratings)||!/[1-4]/.test(ratings))||
    !validAssessmentDate2083(date)||
    (rowDates!==undefined&&(typeof rowDates!=='string'||rowDates.length!==slots.length*10||
      !Array.from({length:slots.length},(_,i)=>validAssessmentDate2083(dateAt(rowDates,i,date)))))||
    (remarks!==undefined&&(!Array.isArray(remarks)||remarks.length!==slots.length||remarks.some(v=>typeof v!=='string'||v.length>200)))||\n    (methods!==undefined&&(!Array.isArray(methods)||methods.length!==slots.length||methods.some(v=>typeof v!=='string'||v.length>180)))||\n    (previousMethods!==undefined&&(!Array.isArray(previousMethods)||previousMethods.length!==slots.length||previousMethods.some(v=>typeof v!=='string'||v.length>180)))||
    (usedTools!==undefined&&(!binary||!Array.isArray(usedTools)||usedTools.length!==expected||usedTools.some(v=>typeof v!=='string'||v.length>200)))||
    (previousUsedTools!==undefined&&(!binary||!Array.isArray(previousUsedTools)||previousUsedTools.length!==expected||previousUsedTools.some(v=>typeof v!=='string'||v.length>200))))
  throw Error('Invalid V46 assessment worksheet values');
 if(binary&&!['regular','support'].includes(stage))throw Error('Serofero stage required');
 if(stage!==undefined&&!['regular','support'].includes(stage))throw Error('Invalid assessment stage');
 const records=[];
 if(binary){
  let offset=1;
  for(let i=0;i<themeIndex;i++)offset+=Number(model.themes[i]?.scoreBlocks??0);
  for(let i=0;i<slots.length;i++){
   const values=ratings.slice(i*4,i*4+4),prior=previousRatings?.slice(i*4,i*4+4);
   if(prior&&[...prior].some((v,j)=>v!=='_'&&values[j]==='_'))throw Error('Canonical CDC indicators cannot be erased; enter a corrected assessment instead');
   if(!/[01]/.test(values))continue;
   const selectedDate=dateAt(rowDates,i,date),oldDate=dateAt(previousRowDates,i,previousDate||'');
   const source=slots[i].sourceText;
   if(!Array.isArray(source?.indicators)||source.indicators.length!==4)throw Error('V46 Serofero source indicators unavailable');
   const tools=usedTools?.slice(i*4,i*4+4)??previousUsedTools?.slice(i*4,i*4+4)??['','','',''];
   if(!Array.isArray(tools)||tools.length!==4||tools.some(v=>typeof v!=='string'||v.length>200))throw Error('Invalid V46 assessment tools');
   const priorTools=previousUsedTools?.slice(i*4,i*4+4)??['','','',''];
   if(previousRatings?.slice(i*4,i*4+4)===values&&oldDate===selectedDate&&priorTools.every((v,j)=>v===tools[j]))continue;
   records.push({kind:'indicator',unit:theme.theme,outcomeId:'cdc2076-g'+model.grade+'-'+(offset+i),
    stage,date:selectedDate,indicators:[...values].map(v=>v==='1'),
    ...(tools.some(Boolean)?{usedTools:[...tools]}:{})});
  }
 }else{
  for(let i=0;i<slots.length;i++){
   const level=ratings[i];if(previousRatings?.[i]&&previousRatings[i]!=='_'&&level==='_')throw Error('Canonical CDC observations cannot be erased; enter a corrected assessment instead');if(level==='_')continue;
   const selectedDate=dateAt(rowDates,i,date),oldDate=dateAt(previousRowDates,i,previousDate||'');
   const oldNote=previousRemarks?.[i]?.trim()??'',note=remarks?.[i]?.trim()??oldNote;
   const oldMethod=previousMethods?.[i]?.trim()??'',method=methods?.[i]?.trim()??oldMethod;
   if(previousRatings?.[i]===level&&oldDate===selectedDate&&oldNote===note&&oldMethod===method)continue;
   const source=slots[i].sourceText;
   if(!clean(source?.title)||!clean(theme.theme,160))throw Error('V46 learning outcome title unavailable');
   records.push({kind:'observation',unit:theme.theme,unitEn:theme.en||undefined,
    topic:source.title,topicAlt:source.titleEn||source.alt||undefined,
    date:selectedDate,level:Number(level),method,evidence:'',feedback:note,
    ...(stage===undefined?{}:{stage})});
  }
 }
 if(!records.length)throw Error('No changed assessment outcomes to save');
 return Object.freeze(records.map(record=>Object.freeze(record)));
}
