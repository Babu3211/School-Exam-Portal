// Native mobile read-only attendance comparison. No Fill handoff or writes.
import {attendancePeriods,verifyAttendanceCalendar} from '../desktop-app/attendance-period.cjs';
export async function compareMobileAttendance({T,grid,session,sessionId,schoolCode,term,monthLabel='',readSaved,reviewCapturedForm,requestFor,periods,verifyCalendar,guard=()=>{}}){
 const check=async()=>{guard();const s=await session();guard();if(s?.id!==sessionId||s.schoolCode!==schoolCode||s.year!=='2083'||s.admin!==true||s.active!==true)throw Error('Admin session changed');return s;};
 const owner=await check();
 if(grid?.mode!=='attendance'||grid.loadVerified!==true||grid.context?.schoolCode!==schoolCode||grid.context.year!==owner.year||!['first','second','third','final'].includes(term)||grid.context.nativeExamTerm&&grid.context.nativeExamTerm!==term)throw Error('Verified attendance scope required');
 const all=periods(grid);
 const matches=monthLabel?grid.columns.flatMap((c,i)=>c.label===monthLabel?[all.options[i].value]:[]):[];
 if(monthLabel&&matches.length!==1)throw Error('Selected month not loaded');
 const period=periods(grid,matches[0]||'');
 const request=requestFor(grid,term),selected={...request,columns:period.columns};
 const result=await reviewCapturedForm({T,grid,owner,session,examTerm:term,replaceExisting:true,guard,readSaved:async r=>{
  if(JSON.stringify(r)!==JSON.stringify(request))throw Error('Attendance scope changed');
  const before=await verifyCalendar(selected,period.months,true);guard();
  const reply=await readSaved(selected);await check();
  const after=await verifyCalendar(selected,period.months,false);
  if(!before||before!==after)throw Error('Attendance Sync Calendar changed; review again');
  const g=reply?.grid,expected=new Set(selected.columns.map(c=>T.columnKey(c.subject,c.label)));
  if(!g||!Array.isArray(g.columns)||g.columns.length!==selected.columns.length||expected.size!==g.columns.length||g.columns.some((c,i)=>c.index!==i+4||T.subjectKey(c.subject)!=='attendance'||!expected.delete(T.columnKey(c.subject,c.label)))||expected.size||!Array.isArray(g.rows)||g.rows.some(row=>row.length!==g.columns.length+4||row.slice(4).some(v=>typeof v!=='number'||!Number.isInteger(v)||v<0||v>366)))throw Error('Complete saved attendance required');
  return reply;
 }});
 await check();
 if(result.changes.some(c=>T.subjectKey(c.subject)!=='attendance'||!Number.isInteger(c.value)||c.value<0||c.value>366))throw Error('Attendance value out of range');
 return {result:{...result,loadVerified:true,canWrite:false},handoff:null};
}
export function buildMobileAttendanceCompareSource(){
 return '(async function(options){const p=await import("/mobile-iemis-connector/preview.mjs"),m=await import("/mobile-iemis-connector/capture-review.mjs?v=7"),h=await import("/mobile-iemis-connector/fill-handoff.mjs");const T=globalThis.SmssIemisTransfer;return await ('+compareMobileAttendance.toString()+')({...options,T,periods:('+attendancePeriods.toString()+'),verifyCalendar:(request,months,allowMissing)=>('+verifyAttendanceCalendar.toString()+')({T,request,months,allowMissing,storage:localStorage,convert:date=>new globalThis.DateConverter(date).toBs(),digest:h.fillDigest}),requestFor:p.requestFor,reviewCapturedForm:m.reviewCapturedForm});})';
}
