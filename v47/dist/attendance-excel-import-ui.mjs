import {readV47StudentXlsx} from './read-v47-student-xlsx.mjs';
import {previewDailyAttendanceExcel,saveDailyAttendanceExcelImport} from './daily-attendance-excel-import.mjs';
import {buildDailyAttendanceExcelImportTemplate} from './daily-attendance-excel-import-template.mjs';

const STATUS_HEADER='Expected Attendance Status';

export function validateDailyAttendanceExcelSnapshot(preview,snapshot){
 if(!preview||!Array.isArray(preview.entries)||!snapshot||!Array.isArray(snapshot.roster)||!Array.isArray(snapshot.records)||
  preview.count!==preview.entries.length||preview.count!==snapshot.roster.length)
  throw new Error('Workbook must include the complete active class roster and current attendance snapshot');
 if(snapshot.roster.some(student=>typeof student?.id!=='string'||!student.id))throw new Error('Active roster contains a missing student ID');
 const rosterIds=new Set(snapshot.roster.map(student=>student.id));
 if(rosterIds.size!==snapshot.roster.length)throw new Error('Active roster contains duplicate student IDs');
 const current=new Map(snapshot.records.map(record=>[record?.studentId,record]));
 if(current.size!==snapshot.records.length||current.size!==snapshot.roster.length)throw new Error('Current attendance does not exactly match the active roster');
 const seen=new Set();
 for(const entry of preview.entries){
  if(!entry||!rosterIds.has(entry.studentId)||seen.has(entry.studentId))throw new Error('Workbook has missing, unknown or duplicate active students');
  seen.add(entry.studentId);
  const record=current.get(entry.studentId);
  if(!record||typeof record.present!=='boolean'||record.present!==entry.expectedPresent)
   throw new Error('Attendance changed since the template was downloaded. Download a fresh template and review again.');
 }
 if(seen.size!==rosterIds.size)throw new Error('Workbook must include every active student in the selected class');
 return true;
}

export function mountDailyAttendanceExcelImport({host,getSession,prepareSnapshot,onComplete=()=>{}}){
 const doc=host.ownerDocument??document;
 const section=doc.createElement('section');
 section.id='dailyAttendanceExcelImport';
 section.hidden=true;
 const heading=doc.createElement('h3');heading.textContent='Daily Attendance Excel Import';
 const note=doc.createElement('p');
 note.className='notice';
 note.textContent='School Admin मात्र। पहिले पूरा सक्रिय विद्यार्थी र हालको हाजिरी जाँचिन्छ। Template मा Expected Attendance Status नबदल्नुहोस्; Attendance Status मात्र सम्पादन गर्नुहोस्। Import ले पहिल्यै रहेको हाजिरी मात्र सच्याउँछ, नयाँ रेकर्ड बनाउँदैन।';
 const templateButton=doc.createElement('button');templateButton.type='button';templateButton.textContent='Download Import Template (Excel)';
 const fileLabel=doc.createElement('label');fileLabel.textContent='Edited Excel workbook ';
 const file=doc.createElement('input');file.type='file';file.accept='.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';fileLabel.append(file);
 const previewButton=doc.createElement('button');previewButton.type='button';previewButton.textContent='Validate & Preview';
 const saveButton=doc.createElement('button');saveButton.type='button';saveButton.textContent='Confirm Import';saveButton.disabled=true;
 const message=doc.createElement('p');message.setAttribute('role','status');message.setAttribute('aria-live','polite');
 const tableWrap=doc.createElement('div');tableWrap.style.overflow='auto';
 const table=doc.createElement('table');
 const body=doc.createElement('tbody');
 tableWrap.append(table);
 section.append(heading,note,templateButton,fileLabel,previewButton,saveButton,message,tableWrap);
 host.append(section);
 let currentPreview=null,currentRosterIds=null,currentScope=null,busy=false,revision=0,commitStarted=false;
 const setMessage=value=>{message.textContent=value;};
 const clearPreview=()=>{currentPreview=null;currentRosterIds=null;currentScope=null;saveButton.disabled=true;body.replaceChildren();table.querySelector('thead')?.remove();};
 const sameScope=(a,b)=>!!a&&!!b&&a.schoolId===b.schoolId&&a.classId===b.classId&&a.date===b.date;
 function renderPreview(preview){
  const thead=doc.createElement('thead'),row=doc.createElement('tr');
  for(const label of ['Student ID','Expected status','New status','Change']){const th=doc.createElement('th');th.textContent=label;row.append(th);}
  thead.append(row);table.replaceChildren(thead,body);body.replaceChildren();
  for(const entry of preview.entries.slice(0,25)){
   const tr=doc.createElement('tr');
   for(const value of [entry.studentId,entry.expectedPresent?'Present':'Absent',entry.present?'Present':'Absent',entry.expectedPresent===entry.present?'No change':'Update']){
    const td=doc.createElement('td');td.textContent=String(value);tr.append(td);
   }
   body.append(tr);
  }
  if(preview.entries.length>25){const tr=doc.createElement('tr'),td=doc.createElement('td');td.colSpan=4;td.textContent='Showing first 25 of '+preview.entries.length+' rows.';tr.append(td);body.append(tr);}
 }
 function refresh(){
  const session=getSession();
  const visible=!!session&&session.actor?.role==='school_admin'&&session.actor.active===true&&session.actor.schoolId===session.schoolId;
  section.hidden=!visible;
  if(!visible){revision++;clearPreview();file.value='';setMessage('');}
  return visible;
 }
 function invalidate(){revision++;clearPreview();setMessage('कक्षा वा मिति परिवर्तन भयो। फेरि Preview गर्नुहोस्।');}
 async function downloadTemplate(){
  if(busy||!refresh())return;
  busy=true;const request=++revision;templateButton.disabled=previewButton.disabled=true;
  try{
   const snapshot=await prepareSnapshot();snapshot.assertSession();
   if(request!==revision||!refresh())throw Error('Attendance selection changed');
   const result=buildDailyAttendanceExcelImportTemplate({schoolId:snapshot.schoolId,classId:snapshot.classId,date:snapshot.date,records:snapshot.records});
   const url=URL.createObjectURL(result.blob),link=doc.createElement('a');link.href=url;link.download=result.filename;
   try{doc.body.append(link);link.click();}finally{link.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);}
   setMessage(result.count+' पूर्ण हाजिरी रेकर्डको Excel Template तयार भयो। '+STATUS_HEADER+' snapshot जस्ताको तस्तै राख्नुहोस्।');
  }catch(error){if(request===revision)setMessage('Template बनाउन सकिएन: '+(error?.message??String(error)));}
  finally{busy=false;templateButton.disabled=previewButton.disabled=false;refresh();}
 }
 async function validateFile(){
  if(busy||!refresh())return;
  clearPreview();
  const selectedFile=file.files?.[0];if(!selectedFile){setMessage('पहिले Excel file छान्नुहोस्।');return;}
  busy=true;const request=++revision;templateButton.disabled=previewButton.disabled=true;
  try{
   const snapshot=await prepareSnapshot();snapshot.assertSession();
   const rows=await readV47StudentXlsx(selectedFile,{columns:6,maxDataRows:1500,textColumns:[1,2,3,4,5,6]});
   snapshot.assertSession();
   const preview=previewDailyAttendanceExcel({schoolId:snapshot.schoolId,classId:snapshot.classId,date:snapshot.date,rows,roster:snapshot.roster});
   validateDailyAttendanceExcelSnapshot(preview,snapshot);
   const session=getSession();
   if(request!==revision||!sameScope(snapshot,session)||!session||session.actor?.role!=='school_admin')throw Error('School, class, date or session changed during Excel validation');
   currentPreview=preview;currentRosterIds=snapshot.roster.map(s=>s.id).sort();currentScope={schoolId:snapshot.schoolId,classId:snapshot.classId,date:snapshot.date};
   renderPreview(preview);saveButton.disabled=false;
   const changed=preview.entries.filter(e=>e.present!==e.expectedPresent).length;
   setMessage('Preview PASS: '+preview.count+' rows checked; '+changed+' changes and '+(preview.count-changed)+' unchanged. First 25 rows shown. Confirm only after reviewing.');
  }catch(error){if(request===revision)setMessage('Excel validation रोकियो: '+(error?.message??String(error)));clearPreview();}
  finally{busy=false;templateButton.disabled=previewButton.disabled=false;refresh();}
 }
 async function confirmImport(){
  if(busy||!currentPreview||!refresh())return;
  const session=getSession();
  if(!sameScope(currentScope,session)||session.actor?.role!=='school_admin'){invalidate();return;}
  const changed=currentPreview.entries.filter(e=>e.present!==e.expectedPresent).length;
  if(!window.confirm('Import '+currentPreview.count+' existing attendance records for Class '+currentPreview.classId+' on '+currentPreview.date+'? '+changed+' records will change. Writes run in batches of 10; a later failure may leave earlier batches committed.'))return;
  busy=true;commitStarted=false;const request=++revision;templateButton.disabled=previewButton.disabled=saveButton.disabled=true;
  try{
   const latest=await prepareSnapshot();latest.assertSession();
   if(request!==revision||!sameScope(currentScope,latest))throw Error('School, class or date changed. Review the workbook again.');
   const latestIds=latest.roster.map(s=>s.id).sort();
   if(latestIds.length!==currentRosterIds.length||latestIds.some((id,i)=>id!==currentRosterIds[i]))throw Error('Active class roster changed after Preview. Download a new template and review again.');
   const currentSession=getSession();
   if(!sameScope(currentScope,currentSession)||currentSession?.actor?.role!=='school_admin')throw Error('School Admin session changed');
   commitStarted=true;
   const result=await saveDailyAttendanceExcelImport({
    db:currentSession.db,api:currentSession.api,actor:currentSession.actor,schoolId:currentSession.schoolId,
    preview:currentPreview,assertSession:latest.assertSession,
    onProgress:({saved,total,changed:done})=>setMessage('Import progress: '+saved+' / '+total+' rows processed; '+done+' changed.')
   });
   if(request!==revision)throw Error('Workspace changed after import completed');
   clearPreview();file.value='';
   setMessage('Import सफल भयो: '+result.saved+' records checked; '+result.changed+' changed, '+result.unchanged+' unchanged.');
   onComplete();
  }catch(error){
   if(request===revision)setMessage((commitStarted?'Import बीचमै रोकियो। पहिलेका 10-row batches सुरक्षित भइसकेका हुन सक्छन्; फेरि प्रयास गर्नुअघि Attendance Reload गरेर जाँच्नुहोस्। ':'Import सुरु भएन: ')+(error?.message??String(error)));
   clearPreview();
  }finally{busy=false;templateButton.disabled=previewButton.disabled=false;saveButton.disabled=!currentPreview;refresh();}
 }
 templateButton.addEventListener('click',()=>void downloadTemplate());
 previewButton.addEventListener('click',()=>void validateFile());
 saveButton.addEventListener('click',()=>void confirmImport());
 file.addEventListener('change',()=>{invalidate();});
 host.addEventListener('change',event=>{if(event.target?.id==='schoolClass'||event.target?.id==='date')invalidate();});
 refresh();
 return {refresh,invalidate,dispose(){revision++;section.remove();}};
}
