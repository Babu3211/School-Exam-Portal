// Excel and clipboard use the existing school-validated subject roster and
// V47 XLSX parser. These actions change only the local V46 grid, never Firestore.
import {buildClassMarksExcelSample} from './class-marks-excel-sample.mjs';
import {inspectConfiguredClassMarks} from './configured-mark-preflight.mjs';
import {excelWorkbook} from './excel-workbook.mjs';
import {studentDisplayName} from './student-display-name.mjs';
import {planClassMarksGridPaste} from './class-marks-grid-paste.mjs';

export function selectedGridSubject(grid){
 if(grid.selectedSubjects.size!==1)throw Error('Select exactly one subject for Excel import or export');
 const j=[...grid.selectedSubjects][0],scope=grid.options.scopes[j];
 if(!scope)throw Error('Select a configured subject');
 const students=grid.options.students.filter(s=>scope.studentIds.includes(s.id));
 if(students.length!==scope.studentIds.length||students.some(s=>!grid.allowed(grid.options.students.indexOf(s),j)))throw Error('Verified complete subject roster required');
 return {j,scope,students,args:{...scope.context,settings:scope.settings,students}};
}
export function gridExcelSample(grid){return buildClassMarksExcelSample(selectedGridSubject(grid).args)}
export function gridExcelCurrent(grid){
 const {j,scope,students}=selectedGridSubject(grid),components=scope.settings.components;
 const headers=['Student ID','Student Name','Absent (Yes/No)',...components.map(c=>c.name+' (max '+c.fullMarks+')')];
 const rows=students.map(st=>{
  const d=grid.draft(grid.options.students.indexOf(st),j);
  return [st.id,studentDisplayName(st),d.isAbsent?'Yes':'No',...components.map(c=>{
   const key=scope.schema.find(x=>x.storageKey===c.key)?.key;
   if(!key)throw Error('Unexpected component');
   return d.isAbsent?'':d.values[key];
  })];
 });
 return excelWorkbook(headers,rows,{sheetName:'Marks Entry'});
}
export function applyGridExcel(grid,j,drafts){
 const selected=selectedGridSubject(grid),{scope,students}=selected;
 if(j!==selected.j)throw Error('Selected subject changed');
 const checked=inspectConfiguredClassMarks({...scope.context,settings:scope.settings,expectedStudentIds:scope.studentIds,drafts});
 if(!checked.complete)throw Error('Excel marks are incomplete or outside Examination Settings');
 const entries=new Map(drafts.map(row=>[row.studentId,row]));
 const updates=students.map(st=>{
  const i=grid.options.students.indexOf(st),row=entries.get(st.id);
  return {i,values:Object.fromEntries(scope.schema.filter(c=>!c.readonly).map(c=>[c.key,row.isAbsent?'':String(row.values[c.storageKey])])),isAbsent:row.isAbsent===true};
 });
 for(const update of updates)Object.assign(grid.draft(update.i,j),{values:update.values,isAbsent:update.isAbsent,dirty:true});
 grid.render();
 return updates.length;
}
export function pasteGridSubject(grid,{text,i,j,key}){
 if(grid.search.trim())throw Error('Clear student search before pasting multiple cells');
 if(!grid.selectedSubjects.has(j)||!grid.allowed(i,j))throw Error('Select an editable subject cell');
 const scope=grid.options.scopes[j],schema=scope.schema.filter(c=>!c.readonly);
 const students=grid.options.students;
 // Do not silently skip an elective or absent student in a pasted rectangle.
 const rows=students.map((s,index)=>({id:s.id,absent:!grid.allowed(index,j)||grid.draft(index,j).isAbsent}));
 const plan=planClassMarksGridPaste({text,studentRows:rows,components:schema.map(c=>({key:c.key,name:c.name,fullMarks:c.max})),startRowIndex:i,startComponentIndex:schema.findIndex(c=>c.key===key)});
 for(const update of plan.updates){
  const d=grid.draft(update.rowIndex,j);d.values[update.componentKey]=update.value;d.dirty=true;
 }
 grid.render();
 return plan.cells;
}
