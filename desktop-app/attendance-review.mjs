// Portal-side attendance handoff. This source is bundled in the desktop app
// and serialized as a fixed function by the trusted host; never exposed as IPC.
export async function prepareAttendanceReview({T,grid,owner,examTerm,overwrite,session,readSaved,reviewCapturedForm,requestFor,fillDigest,fillSource,fillTarget,fillChanges,attendancePeriods,verifyCalendar,monthSelection=''}){
 const same=(a,b)=>a?.id&&a.id===b?.id&&a.schoolCode===b.schoolCode&&a.year===b.year&&/^(?:20|21)\d{2}$/.test(a.year)&&a.admin===true&&b.admin===true&&a.active===true&&b.active===true;
 const check=async()=>{if(!same(owner,await session()))throw Error('Admin Login changed');};
 await check();
 if(grid?.mode!=='attendance'||grid.loadVerified!==true||!['first','second','third','final'].includes(examTerm)||grid.context.nativeExamTerm&&grid.context.nativeExamTerm!==examTerm||grid.context.schoolCode!==owner.schoolCode||(!/^(?:20|21)\d{2}$/.test(grid.context.year)||grid.context.year!==owner.year&&owner.selectedYear!==true))throw Error('Verified attendance scope and term required');
 const request=requestFor(grid,examTerm),period=attendancePeriods(grid,monthSelection),selected={...request,columns:period.columns};
 let source=null,calendarHash=null;
 const result=await reviewCapturedForm({T,grid,owner,examTerm,replaceExisting:overwrite,session,readSaved:async r=>{
  if(JSON.stringify(r)!==JSON.stringify(request))throw Error('Attendance request changed');
  const before=await verifyCalendar(selected,period.months,true);
  const reply=await readSaved(selected);
  const after=await verifyCalendar(selected,period.months,false);
  if(!before||before!==after)throw Error('Attendance Sync Calendar changed; review again');
  calendarHash=after;source=structuredClone(reply.grid);return reply;
 }});
 await check();
 if(!source||source.columns.length!==selected.columns.length||source.columns.some((c,i)=>c.index!==i+4||T.subjectKey(c.subject)!=='attendance')||new Set(source.columns.map(c=>T.columnKey(c.subject,c.label))).size!==source.columns.length||!source.columns.every(c=>selected.columns.some(x=>T.columnKey(x.subject,x.label)===T.columnKey(c.subject,c.label)))||source.rows.some(r=>r.length!==source.columns.length+4||r.slice(4).some(v=>typeof v!=='number'||!Number.isInteger(v)||v<0||v>366)))throw Error('Complete integer saved attendance required');
 if(result.changes.some(c=>T.subjectKey(c.subject)!=='attendance'||!Number.isInteger(c.value)||c.value<0||c.value>366))throw Error('Attendance change out of range');
 const handoff=result.changes.length?{request,overwrite,monthSelection,months:period.months,calendarHash,sourceHash:await fillDigest(fillSource(source)),targetHash:await fillDigest({target:fillTarget(grid),nativeExamTerm:grid.context.nativeExamTerm??null}),planHash:await fillDigest(fillChanges({students:result.matchedStudents,changes:result.changes}))}:null;
 await check();
 return {result:{...result,loadVerified:true},handoff,source};
}
