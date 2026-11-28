/** Review-only connection to shipped reference question banks.
 * Does not certify the current CDC Grid, set generatedPaper, save or print.
 */
import {paperDigits,paperSubjectLabel,paperOptionLabel,paperDisplayText,questionFigure} from './cdc-optional-math-render.mjs';
import {cdcSubjectKey} from './cdc-grid-source-index.mjs';
import {planGrade9MathReference} from './cdc-grade9-compulsory-math-grouped.mjs';
import {planSocial2078ReferencePaper} from './cdc-grade9-social-reference-planner.mjs';
import {planGrade9EnglishReferencePaper} from './cdc-grade9-english-grouped-planner.mjs';
import {planEnvironmentSchoolReference} from './cdc-grade9-environment-reference-bank.mjs';
import {planScienceSchoolReference} from './cdc-grade9-science-school-reference.mjs';
import {planNepaliRevisedMarksPractice} from './cdc-grade9-nepali-grouped-planner.mjs';
const planners={nepali:planNepaliRevisedMarksPractice,science:planScienceSchoolReference,optional_environment:planEnvironmentSchoolReference,math:planGrade9MathReference,social:planSocial2078ReferencePaper,english:planGrade9EnglishReferencePaper};
const draft=q=>q?.gradeNumber===9&&q.bundled===true&&q.reviewStatus==='draft'&&q.teacherReviewRequired===true&&q.officialCdcQuestion===false&&q.sourceStatus==='SMSS_original_reference_draft'&&q.status!=='archived';
export function referencePreviewTopics({grade,subject,questions=[]}={}){
 if(grade!==9||!Object.hasOwn(planners,cdcSubjectKey(subject)))return [];
 return [...new Set(questions.filter(q=>draft(q)&&q.subject===subject&&typeof q.topicId==='string'&&q.topicId.trim()).map(q=>q.topicId))];
}
export function buildGrade9ReferencePreview({grade,subject,fullMarks,durationMinutes,language,questions=[],selectedTopicIds=[],previousSignature='',avoidSignatures=[],rng=Math.random,selectedTopicsOnly=false}={}){
 const key=cdcSubjectKey(subject);
 if(grade!==9||!Object.hasOwn(planners,key))throw Error('No review-only reference generator for this grade and subject');
 const requiredDuration=key==='optional_environment'?135:180;
 if(fullMarks!==75||durationMinutes!==requiredDuration)throw Error('This reference requires 75 marks and '+requiredDuration+' minutes');
 if(!['ne','en','both'].includes(language))throw Error('Select a language');
 if(key==='english'&&language!=='en')throw Error('English assessment must be in English');
 if((key==='nepali'||key==='social')&&language!=='ne')throw Error('Nepali and Social Studies assessments must be in Nepali');
 if(!Array.isArray(questions)||questions.length>5000||!Array.isArray(selectedTopicIds)||!selectedTopicIds.length||new Set(selectedTopicIds).size!==selectedTopicIds.length)throw Error('Select distinct reference topics');
 if(!Array.isArray(avoidSignatures)||avoidSignatures.length>30||avoidSignatures.some(x=>typeof x!=='string'||x.length>20000)||typeof previousSignature!=='string'||previousSignature.length>20000)throw Error('Invalid reference paper history');
 const bank=questions.filter(q=>draft(q)&&q.subject===subject);
 const known=new Set(referencePreviewTopics({grade,subject,questions:bank}));
 if(selectedTopicIds.some(id=>!known.has(id)))throw Error('A selected topic has no reference group; select available reference topics');
 const selected=new Set(selectedTopicIds);
 const partial=key==='science'&&selectedTopicsOnly===true&&selected.size<known.size;
 const plannerArgs={grade,subject,fullMarks,durationMinutes,language,questions:bank,selectedTopicIds:partial?[...known]:selectedTopicIds,previousSignature:partial?'':previousSignature,avoidSignatures:partial?[]:avoidSignatures,rng,allowOriginalReferenceDraft:true,allowOriginalSummaryPractice:key==='nepali',allowOriginalReadingPractice:key==='english',currentCurriculumMapPractice:key==='social'};
 let result=planners[key](plannerArgs);
 if(partial&&result.ready){
  // Retain complete authored question groups (or the chosen Nepali options)
  // from a validated full-year plan. No question from an unselected topic
  // enters the draft. The marks are derived, not inflated to 75.
  const excluded=new Set([previousSignature,...avoidSignatures].filter(Boolean));
  const seenFull=[];
  let accepted=null;
  for(let attempt=0;attempt<Math.min(31,excluded.size+2)&&result.ready;attempt++){
   const whole=result.paper.groups||result.paper.questions;
   const picked=whole.flatMap(g=>{
    if(key!=='nepali')return selected.has(g.topicId)?[g]:[];
    const choices=(g.choices||[]).filter(c=>selected.has(c.topicId));
    if(!choices.length)return [];
    const answerCount=Math.min(g.answerCount,choices.length);
    if(!choices.every(c=>Number(c.marks)===Number(choices[0].marks)))throw Error('Selected Nepali options have inconsistent marks');
    return [{...g,choices,answerCount,marks:answerCount*Number(choices[0].marks)}];
   });
   const covered=new Set(picked.flatMap(g=>key==='nepali'?g.choices.map(c=>c.topicId):[g.topicId]));
   const marks=picked.reduce((n,g)=>n+Number(g.marks??(g.subquestions||g.items||[]).reduce((sum,x)=>sum+Number(x.marks||0),0)),0);
   const signature='topics:'+picked.flatMap(g=>key==='nepali'?g.choices.map(c=>c.id):[g.id]).sort().join('|');
   if(picked.length&&Number.isSafeInteger(marks)&&marks>0&&marks<=75&&[...selected].every(t=>covered.has(t))&&!excluded.has(signature)){
    accepted={...result,signature,referenceLabel:language==='en'?'Selected-topic practice draft — not the full-year CDC Grid.':language==='ne'?'छानिएका विषयवस्तुको अभ्यास प्रश्नपत्र — वार्षिक CDC Grid होइन।':'Selected-topic practice draft — not the full-year CDC Grid. / छानिएका Topic को अभ्यास मात्र।',paper:{...result.paper,fullMarks:marks,durationMinutes:Math.max(15,Math.round(durationMinutes*marks/75)),...(result.paper.groups?{groups:picked}:{questions:picked})}};break;
   }
   seenFull.push(result.signature);
   result=planners[key]({...plannerArgs,avoidSignatures:seenFull});
  }
  if(!accepted)return {ready:false,reason:'छानिएका Topic बाट अर्को फरक प्रश्नपत्र बनाउन पर्याप्त प्रश्न उपलब्ध छैनन्। थप Topic छान्नुहोस्।',referenceOnly:true,currentCdcExactApproved:false,readyForLive:false};
  result=accepted;
 }
 if(!result.ready)return {ready:false,reason:result.reason,missing:result.shortages||result.shortage||[],referenceOnly:true,currentCdcExactApproved:false,readyForLive:false};
 if(result.currentCdcExactApproved!==false||result.paper.referenceOnly!==true||result.readyForLive!==false)throw Error('Unexpected reference preview state');
 const p=result.paper,groups=p.groups||p.questions;
 if(!Array.isArray(groups))throw Error('Missing reference groups');
 const choose=(ne,en)=>key==='english'||language==='en'?String(en||ne||''):language==='ne'?String(ne||en||''):[ne,en].filter(Boolean).join(' / ');
 const lines=[(language==='en'?'REFERENCE DRAFT — NOT FOR EXAM':'REFERENCE DRAFT — NOT FOR EXAM / सन्दर्भ समीक्षा मात्र'),language==='ne'?'कक्षा ९ · '+paperSubjectLabel(subject,language)+' · पूर्णाङ्क: '+p.fullMarks+' · समय: '+p.durationMinutes+' मिनेट':'Grade 9 · '+paperSubjectLabel(subject,language)+' · '+p.fullMarks+' marks · '+p.durationMinutes+' minutes','Current CDC Grid approval and teacher review pending.',result.referenceLabel||'',''];
 const answers=[(language==='en'?'INDICATIVE ANSWER KEY — TEACHER REVIEW ONLY':'INDICATIVE ANSWER KEY — TEACHER REVIEW ONLY / उत्तरकुञ्जिका समीक्षा मात्र'),(language==='ne'?'कक्षा ९ · '+paperSubjectLabel(subject,language):'Grade 9 · '+paperSubjectLabel(subject,language)),'Not an official CDC marking scheme. Review model answers and partial credit before use.',''];
 const figures=[],starts=[];
 if(key==='english')lines.push('General instructions: Read each question carefully and answer in English as directed.','');
 let answerCount=0;
 const answer=(label,value,marks)=>{
  const text=String(value??'').trim();
  if(!text)throw Error('Missing indicative answer: '+subject+' '+label);
  answers.push(label+' ['+marks+'] '+text);
  answerCount++;
 };
 for(const [i,g] of groups.entries()){
  starts.push(lines.length);
  if(key==='nepali'){
   lines.push((i+1)+'. '+g.choices.length+' विकल्पमध्ये '+g.answerCount+' वटाको उत्तर दिनुहोस्। ['+g.marks+']');
   for(const [j,c] of g.choices.entries()){
    lines.push('  '+paperOptionLabel(j,language)+'. '+c.text+' ['+c.marks+']');
    if(c.passage)lines.push(c.passage);
    if(c.practiceSubstitution)lines.push('मौलिक अभ्यास — पाठगत उद्धरण होइन।');
    const label=(i+1)+'.'+paperOptionLabel(j,language);
    answer(label,c.answer,c.marks);
    for(const [k,x] of (c.components||[]).entries()){
     lines.push('    '+paperOptionLabel(k,language,true)+') '+x.text+' ['+x.marks+']');
     answer(label+'.'+paperOptionLabel(k,language,true),x.answer,x.marks);
    }
   }
   lines.push('');continue;
  }
  const figure=questionFigure(g,language);if(figure)figures.push({number:i+1,html:figure});
  const parts=g.subquestions||g.items||[];
  const marks=g.marks??parts.reduce((s,x)=>s+Number(x.marks||0),0);
  lines.push((i+1)+'. '+(key==='english'?g.text:choose(g.contextNe||g.questionText,g.contextEn||g.questionTextEn))+' ['+marks+']');
  if(g.practiceSubstitution===true)lines.push('ORIGINAL PRACTICE — not a seen textbook extract.');
  if(g.passage)lines.push(g.passage);
  if(g.questionType==='mcq')for(const [j,o] of (g.options||[]).entries())lines.push('  '+paperOptionLabel(j,language)+'. '+choose(o,g.optionsEn?.[j]));
  if(Array.isArray(g.mapChoices)){
   for(const [j,c] of g.mapChoices.entries()){
    lines.push((language==='ne'?(j===0?'विकल्प क: ':'अथवा ख: '):(j===0?'Option A: ':'OR / अथवा B: '))+choose(c.textNe,c.textEn)+' [7]');
    answer((i+1)+'.'+paperOptionLabel(j,language),choose(c.answerNe,c.answerEn)+' — '+c.labels.map(l=>choose(l.ne,l.en)).join('; '),7);
   }
  }else if(!parts.length){
   answer(String(i+1),(g.correctOption?g.correctOption+' — ':'')+(key==='english'?g.answer:choose(g.answerNe||g.answer,g.answerEn)),marks);
  }
  for(const [j,x] of parts.entries()){
   lines.push('  '+paperOptionLabel(j,language,true)+') '+(key==='english'?x.text:choose(x.textNe,x.textEn))+' ['+x.marks+']');
   if(Array.isArray(x.options))lines.push('    '+x.options.map((o,k)=>paperOptionLabel(k,language)+'. '+o).join('    '));
   answer((i+1)+'.'+paperOptionLabel(j,language,true),(x.correctOption?x.correctOption+' — ':'')+(key==='english'?String(x.answer??''):choose(x.answerNe||x.answer,x.answerEn)),x.marks);
  }
  lines.push('');
 }
 const introText=paperDisplayText(lines.slice(0,starts[0]).join('\n'),language,subject);
 const blocks=starts.map((start,i)=>({number:i+1,text:paperDisplayText(lines.slice(start,starts[i+1]??lines.length).join('\n'),language,subject),figureHtml:figures.find(f=>f.number===i+1)?.html||''}));
 return {ready:true,referenceOnly:true,currentCdcExactApproved:false,readyForLive:false,selectedTopicsOnly:partial,fullMarks:p.fullMarks,durationMinutes:p.durationMinutes,signature:result.signature,groupCount:groups.length,introText,blocks,text:paperDisplayText(lines.join('\n'),language,subject),answerText:paperDisplayText(answers.join('\n'),language,subject),answerCount,figures,sourceUrl:result.sourceUrl};
}
