import {readFileSync} from 'node:fs';
import {prepareAttendanceReview} from '../desktop-app/attendance-review.mjs';
import {reviewSelectedForm} from '../desktop-app/selected-review.mjs';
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


 // Attendance Fill uses the same saved-only desktop planner, but the mobile
 // session stays bound to 2083, the native school and the exact calendar.
export function buildMobileAttendanceFillSource(){
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
 const before=(s,m)=>{const i=s.indexOf(m);if(i<0)throw Error('Attendance review boundary changed');return s.slice(0,i);};
 const clean=s=>s.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
 const preview=clean(before(read('./preview.mjs'),'/**\n * Trusted native host'));
 const hashes=clean(read('./fill-handoff.mjs'));
 return `(async function(options){
 const T=globalThis.SmssIemisTransfer;
 const structuredClone=typeof globalThis.structuredClone==='function'?v=>globalThis.structuredClone(v):v=>JSON.parse(JSON.stringify(v));
 const {registrationIds,requestFor,sourceGrid}=(()=>{${preview};return {registrationIds,requestFor,sourceGrid};})();
 const {fillDigest,fillSource,fillTarget,fillChanges}=(()=>{${hashes};return {fillDigest,fillSource,fillTarget,fillChanges};})();
 const guard=options.guard||(()=>{}),session=async()=>{guard();const s=await options.session();guard();if(!s||s.id!==options.sessionId||s.schoolCode!==options.schoolCode||s.year!=='2083'||s.admin!==true||s.active!==true)throw Error('Admin session changed');return s;};
 const owner=await session(),grid=options.grid;
 if(grid?.mode!=='attendance'||grid.loadVerified!==true||grid.context?.year!=='2083'||grid.context.schoolCode!==owner.schoolCode)throw Error('Verified attendance scope required');
 const periods=(${attendancePeriods.toString()}),all=periods(grid),matches=options.monthLabel?grid.columns.flatMap((c,i)=>c.label===options.monthLabel?[all.options[i].value]:[]):[];
 if(options.monthLabel&&matches.length!==1)throw Error('Selected month not loaded');
 const reviewCapturedForm=opts=>(${reviewSelectedForm.toString()})({...opts,requestFor,sourceGrid,registrationIds});
 const verifyCalendar=(request,months,allowMissing)=>(${verifyAttendanceCalendar.toString()})({T,request,months,allowMissing,storage:localStorage,convert:date=>new globalThis.DateConverter(date).toBs(),digest:fillDigest});
 const packet=await (${prepareAttendanceReview.toString()})({T,grid,owner,examTerm:options.term,overwrite:options.overwrite===true,session,readSaved:async r=>{guard();const reply=await options.readSaved(r);await session();const names=new Map(grid.rows.map(row=>[T.clean(row[2]),T.key(row[1])]));if(!reply?.grid?.rows?.every(row=>names.get(T.clean(row[2]))===T.key(row[1])))throw Error('Student identity mismatch');return reply;},reviewCapturedForm,requestFor,fillDigest,fillSource,fillTarget,fillChanges,attendancePeriods:periods,verifyCalendar,monthSelection:matches[0]||''});
 await session();
 if(options.expected){if(!packet.handoff||JSON.stringify(packet.handoff)!==JSON.stringify(options.expected))throw Error('Attendance review changed');return {handoff:packet.handoff,source:packet.source,confirmed:true};}
 return {result:packet.result,handoff:packet.handoff};
 })`;
}
