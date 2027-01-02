// Shared validation for the independent school bell schedule. No academic data.
export const BELL_SOUNDS = ['classic', 'double', 'soft'];
export const newBellSchedule = () => ({enabled:false, entries:[], holidays:[]});
const validDate = d => typeof d==='string' && /^\d{4}-\d{2}-\d{2}$/.test(d) && !isNaN(Date.parse(d+'T00:00:00Z')) && new Date(d+'T00:00:00Z').toISOString().slice(0,10)===d;
const secondsOK = x => Number.isInteger(x) && x>=1 && x<=30;
export function validateBellSchedule(value){
 if(!value || typeof value.enabled!=='boolean'||!Array.isArray(value.entries)||value.entries.length>80||!Array.isArray(value.holidays)||value.holidays.length>370)throw Error('Invalid bell schedule.');
 const taken=new Set(),entries=value.entries.map(row=>{
  if(!row||typeof row.label!=='string'||!row.label.trim()||row.label.trim().length>80||typeof row.time!=='string'||!/^([01]\d|2[0-3]):[0-5]\d$/.test(row.time)||!secondsOK(row.seconds)||!BELL_SOUNDS.includes(row.sound)||!Array.isArray(row.days)||!row.days.length||row.days.some(d=>!Number.isInteger(d)||d<0||d>6))throw Error('Check the label, time, days, duration and sound.');
  const days=[...new Set(row.days)].sort(); for(const day of days){const k=day+' '+row.time;if(taken.has(k))throw Error('Two bells cannot share the same day and time.');taken.add(k)}
  return {label:row.label.trim(),time:row.time,seconds:row.seconds,sound:row.sound,days};
 }).sort((a,b)=>a.time.localeCompare(b.time));
 if(value.holidays.some(d=>!validDate(d)))throw Error('Holiday dates must be valid Gregorian YYYY-MM-DD dates.');
 if(value.enabled&&!entries.length)throw Error('Add at least one bell before enabling automatic mode.');
 return {enabled:value.enabled,entries,holidays:[...new Set(value.holidays)].sort()};
}
export function validateBellCommand(value){
 if(value?.kind==='stop')return {kind:'stop'};
 if(value?.kind!=='ring'||!secondsOK(value.seconds)||!BELL_SOUNDS.includes(value.sound))throw Error('Invalid manual bell command.');
 return {kind:'ring',seconds:value.seconds,sound:value.sound};
}
