// Original V46 IEMIS grid with V47 school-configured maxima and full-subject
// private Draft transactions. Never writes official marks or changes V46.
import {IemisEntryGrid,iemisEntryValues} from './iemis-entry.js';
import {achievementLabel} from './teacher-mark-display.mjs';
import {iemisComponentKey,iemisSubjectKey} from './iemis-ledger.js';
import {validateConfiguredMarkComponents,inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
export const gridTerms=Object.freeze({'1st':'first','2nd':'second','3rd':'third',final:'annual'});
export function configuredGridSchema({schoolId,classId,examId,subjectId,settings}){
 const components=validateConfiguredMarkComponents(settings,{schoolId,classId,examId,subjectId});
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
