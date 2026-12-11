import {attendancePeriods} from '../desktop-app/attendance-period.cjs';
// Use the same selected-year provider already used by desktop. Do not claim
// historical SMSS data exists when the deployed provider is unavailable.
export function buildMobileSavedProviderSource(){
 return `(function(grid,year){
 const valid=/^(?:20|21)\\d{2}$/;
 if(!valid.test(year))throw Error('Invalid academic year');
 const v1=globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__,read1=globalThis.__SMSS_IEMIS_READ_SAVED_V1__;
 const v2=globalThis.__SMSS_IEMIS_DESKTOP_SESSION_V2__,read2=globalThis.__SMSS_IEMIS_DESKTOP_READ_V2__;
 const currentYear=year==='2083',session=async()=>{
  if(currentYear){if(typeof v1!=='function'||typeof read1!=='function')throw Error('Saved data unavailable');return await v1();}
  if(typeof v2!=='function'||typeof read2!=='function'||!grid||grid.context.year!==year)throw Error('Selected-year SMSS provider unavailable; use Excel');
  const s=await v2();
  if(!s?.id||s.admin!==true||s.active!==true||s.schoolCode!==grid.context.schoolCode||!valid.test(s.year))throw Error('Admin session changed');
  return {...s,year,selectedYear:true};
 };
 const readSaved=async request=>{
  if(request.context.year!==year)throw Error('Requested academic year changed');
  if(currentYear)return await read1(request);
  const owner=await session();if(owner.schoolCode!==request.context.schoolCode)throw Error('School mismatch');
  const months=request.mode==='attendance'?request.columns.map(c=>{const all=(${attendancePeriods.toString()})(grid),i=grid.columns.findIndex(x=>x.subject===c.subject&&x.label===c.label);if(i<0)throw Error('Attendance scope changed');return Number(all.options[i].value);}):[];
  const data=await read2({...request,desktopRoster:grid.rows.map(r=>r.slice(0,4)),desktopMonths:months});
  const next=await session();if(next.id!==owner.id||next.schoolCode!==owner.schoolCode)throw Error('Admin session changed');
  return data;
 };
 return {session,readSaved};
 })`;
}
export function allowSelectedYear(source){
 // Only native bundled copies; checked-in portal and legacy entrypoints remain unchanged.
 return source.replaceAll("c.year!=='2083'","!/^(?:20|21)\\d{2}$/.test(c.year)")
 .replaceAll("q.context.year!=='2083'","!/^(?:20|21)\\d{2}$/.test(q.context.year)")
 .replaceAll("before.context.year==='2083'","/^(?:20|21)\\d{2}$/.test(before.context.year)")
 .replaceAll("before.data.context.year==='2083'","/^(?:20|21)\\d{2}$/.test(before.data.context.year)")
 .replaceAll("s.year!=='2083'","!/^(?:20|21)\\d{2}$/.test(s.year)")
 .replaceAll("a.year==='2083'&&b.year==='2083'","/^(?:20|21)\\d{2}$/.test(a.year)&&a.year===b.year")
 .replaceAll("a.year==='2083'","/^(?:20|21)\\d{2}$/.test(a.year)")
 .replaceAll("grid.context?.year!=='2083'","grid.context?.year!==owner.year");
}
