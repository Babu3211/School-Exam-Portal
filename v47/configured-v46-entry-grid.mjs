// Original V46 IEMIS grid with V47 school-configured maxima and full-subject
// private Draft transactions. Never writes official marks or changes V46.
import {IemisEntryGrid,iemisEntryValues} from './iemis-entry.js';
import {achievementLabel} from './teacher-mark-display.mjs';
import {isUpperClass} from './class-scope.mjs';
import {iemisComponentKey,iemisSubjectKey} from './iemis-ledger.js';
import {validateConfiguredMarkComponents,inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
export const gridTerms=Object.freeze({'1st':'first','2nd':'second','3rd':'third',final:'annual'});
export function configuredGridSchema({schoolId,classId,examId,subjectId,settings}){
 const components=validateConfiguredMarkComponents(settings,{schoolId,classId,examId,subjectId});
 // Classes 11/12: the school's own parts (Theory, Internal/Practical) as they stand.
 if(isUpperClass(classId))return components.map(c=>({key:c.key,name:c.name,max:c.fullMarks,label:c.name+' ('+c.fullMarks+')',storageKey:c.key}));
 const primary=Number(classId)<=5;
 const keys=primary?['count','obtained']:['participation','practical','term',...(examId==='final'?['theory']:[])];
 const map=new Map();
 for(const c of components){const key=iemisComponentKey(c.name);if(!keys.includes(key)||map.has(key))throw Error('Use subject-specific entry for custom assessment');map.set(key,c);}
 if(map.size!==keys.length)throw Error('Use subject-specific entry for custom assessment');
 if(primary&&(!Number.isSafeInteger(map.get('count').fullMarks)||map.get('obtained').fullMarks!==map.get('count').fullMarks*4))throw Error('Invalid primary Settings');
 const schema=keys.map(key=>{const c=map.get(key);return {key,name:c.name,max:c.fullMarks,label:achievementLabel(c.name)??(c.name+' ('+c.fullMarks+')'),storageKey:c.key}});
 if(primary)schema.splice(1,0,{key:'full',name:'Full Marks',label:'Full Marks',readonly:true});
 return schema;
}
export class ConfiguredV46Grid extends IemisEntryGrid{
 schema(j){return this.options.scopes[j].schema}
 filter(text){
  this.search=String(text??'');
  const q=this.search.trim().toLowerCase();
  this.root.querySelectorAll('[data-grid-row]').forEach(row=>{
   const student=this.options.students[Number(row.dataset.gridRow)];
   row.hidden=!!q&&!gridStudentSearchText(student).includes(q);
  });
 }
 draft(i,j){
  const key=this.key(i,j);
  if(!this.drafts.has(key)){
   const scope=this.options.scopes[j],row=scope.saved.get(this.options.students[i].id);
   const values=Object.fromEntries(scope.schema.filter(c=>!c.readonly).map(c=>[c.key,row&&!row.isAbsent?String(row.values[c.storageKey]):'']));
   this.drafts.set(key,{values,isAbsent:row?.isAbsent===true,dirty:false,incompatible:false});
  }
  return this.drafts.get(key);
 }
 // The V46 renderer is unchanged. Its partial-row save callback is not used.
 // One complete subject roster must pass the V47 Settings validator.
 prepareSubject(){
  const touched=new Set();
  for(const [key,d] of this.drafts){
   const j=Number(key.split(':')[1]);
   if(d.dirty&&this.selectedSubjects.has(j))touched.add(j);
  }
  if(touched.size!==1)throw Error('Save one complete changed subject at a time; select one changed subject. Other unsaved edits stay in the grid.');
  const j=[...touched][0],scope=this.options.scopes[j];
  const drafts=[];
  for(let i=0;i<this.options.students.length;i++){
   const student=this.options.students[i];
   if(!scope.studentIds.includes(student.id))continue;
   if(!this.selectedStudents.has(student.id)||!this.allowed(i,j))throw Error('Complete assigned roster must remain selected');
   const d=this.draft(i,j);
   if(d.isAbsent)drafts.push({studentId:student.id,isAbsent:true});
   else{
    iemisEntryValues(scope.schema,d);
    drafts.push({studentId:student.id,isAbsent:false,values:Object.fromEntries(scope.schema.filter(c=>!c.readonly).map(c=>[c.storageKey,d.values[c.key]]))});
   }
  }
  const check=inspectConfiguredClassMarks({...scope.context,settings:scope.settings,expectedStudentIds:scope.studentIds,drafts});
  if(!check.complete)throw Error('All marks in this subject must be complete and within Examination Settings');
  return {j,scope,drafts};
 }
 // Friendly pre-save check: every mistake with student and column, so the
 // user sees exactly what to fix before any confirmation or write.
 findMistakes(){
  const touched=new Set();
  for(const [key,d] of this.drafts){const j=Number(key.split(':')[1]);if(d.dirty&&this.selectedSubjects.has(j))touched.add(j)}
  if(touched.size!==1)return {j:null,mistakes:[touched.size?'एकपटकमा एउटा विषय मात्र Save गर्नुहोस्। अर्को विषयका अङ्क पछि Save गर्नुहोस्।':'कुनै अङ्क परिवर्तन गरिएको छैन।'],first:null,absent:0,total:0};
  const j=[...touched][0],scope=this.options.scopes[j],cols=scope.schema.filter(c=>!c.readonly),mistakes=[];let first=null,absent=0,total=0;
  const primary=cols.some(c=>c.key==='count');
  for(let i=0;i<this.options.students.length;i++){
   const st=this.options.students[i];if(!scope.studentIds.includes(st.id))continue;total++;
   const d=this.draft(i,j);if(d.isAbsent){absent++;continue}
   const who=(st.rollNo??st.rollNumber?'Roll '+(st.rollNo??st.rollNumber)+' ':'')+(st.studentNameEnglish||st.nameEnglish||st.studentName||st.name||'विद्यार्थी '+(i+1));
   const bad=(c,why)=>{mistakes.push(who+' — '+(c.label||c.name)+': '+why);if(!first)first={i,j,key:c.key}};
   for(const c of cols){
    const raw=String(d.values[c.key]??'').trim();
    if(raw===''){bad(c,'खाली छ');continue}
    const n=Number(raw);
    if(!Number.isFinite(n)){bad(c,'अङ्क होइन');continue}
    if(n<0){bad(c,'० भन्दा कम हुन मिल्दैन');continue}
    let max=c.max;if(primary&&c.key==='obtained'){const cnt=Number(String(d.values.count??'').trim());if(Number.isFinite(cnt))max=Math.min(max,cnt*4)}
    if(Number.isFinite(max)&&n>max)bad(c,'पूर्णाङ्क '+max+' भन्दा बढी ('+raw+')');
    else if(primary&&c.key==='count'&&!Number.isInteger(n))bad(c,'पूर्ण सङ्ख्या हुनुपर्छ');
   }
  }
  return {j,scope,mistakes,first,absent,total};
 }
 focusCell(cell){if(!cell)return;const el=this.root.querySelector('[data-grid-si="'+cell.i+'"][data-grid-sj="'+cell.j+'"][data-grid-key="'+cell.key+'"]');if(el){const row=el.closest('[data-grid-row]');if(row)row.hidden=false;el.scrollIntoView?.({block:'center'});el.focus?.();el.style.outline='3px solid #d93025'}}
 async save(){throw Error('Use the verified complete-subject Draft Save control')}
}
export function assertDistinctGridSubjects(scopes){
 const seen=new Set();
 for(const s of scopes){const k=iemisSubjectKey(s.name);if(!k||seen.has(k))throw Error('Ambiguous IEMIS subject names; use subject-specific entry');seen.add(k)}
}

// Search the displayed identity without synthesizing missing registration fields.
export function gridStudentSearchText(s){
 return [s.studentNameEnglish||s.nameEnglish||s.studentName||s.name||'',s.rollNo??s.rollNumber??'',s.studentIemisNo||s.iemisStudentNo||s.registrationNo||s.iemisNumber||'',s.symbolNo||s.symbolNumber||s.examSymbolNo||''].join(' ').toLowerCase();
}
// Capture voluntary scope changes before the existing workspace change handlers.
export function guardGridScopeChange({event,filters,previous,busy,dirty,confirmDiscard}){
 if(!busy&&(!dirty||confirmDiscard()))return true;
 filters.forEach((f,i)=>{f.value=previous[i]});
 event.stopImmediatePropagation();
 return false;
}

// Pre-save popup: list mistakes (max 12) and stop. Returns true only when clean.
export function blockSaveOnMistakes(grid,status,alertFn=m=>window.alert(m)){
 let r;try{r=grid.findMistakes()}catch{return true}
 if(!r.mistakes.length)return r;
 const shown=r.mistakes.slice(0,12);
 const msg='⚠️ Save भएन — गल्ती सच्याउनुहोस्\n\n'+shown.join('\n')+(r.mistakes.length>shown.length?'\n… अरू '+(r.mistakes.length-shown.length)+' वटा':'')+'\n\nजम्मा गल्ती: '+r.mistakes.length+'। OK थिचेर सच्याउनुहोस्, अनि फेरि Save गर्नुहोस्।';
 if(status)status.textContent='Save भएन: '+r.mistakes.length+' वटा गल्ती/खाली अङ्क। पहिलो गल्ती रातो घेरामा देखाइएको छ।';
 alertFn(msg);grid.focusCell?.(r.first);return false;
}
