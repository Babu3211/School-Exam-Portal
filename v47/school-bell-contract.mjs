// Shared validation for the independent school bell schedule. No academic data.
export const VOICE_PACK_VERSION = 2;
export const BELL_TONES = ['classic', 'double', 'soft'];
export const VOICE_LABELS = {
 'voice-assembly':'प्रार्थना', 'voice-period1':'पहिलो पिरियड', 'voice-period2':'दोस्रो पिरियड', 'voice-period3':'तेस्रो पिरियड', 'voice-period4':'चौथो पिरियड',
 'voice-period5':'पाँचौँ पिरियड', 'voice-period6':'छैटौँ पिरियड', 'voice-period7':'सातौँ पिरियड', 'voice-period8':'आठौँ पिरियड',
 'voice-lunch-start':'खाजा सुरु', 'voice-lunch-end':'खाजा समाप्त', 'voice-break-start':'विश्राम सुरु', 'voice-break-end':'विश्राम समाप्त',
 'voice-school-start':'विद्यालय सुरु', 'voice-school-end':'विद्यालय छुट्टी', 'voice-exam-start':'परीक्षा सुरु', 'voice-exam-end':'परीक्षा समाप्त', 'voice-gather':'सभामा उपस्थित'
};
export const VOICE_SOUNDS = Object.keys(VOICE_LABELS);
export const BELL_SOUNDS = [...BELL_TONES,...VOICE_SOUNDS];
export const isVoice = sound => Object.hasOwn(VOICE_LABELS,sound);
const aliases = [
 ['voice-assembly','assembly','morning assembly','प्रार्थना','प्रार्थना सभा'],
 ['voice-period1','first period','period 1'],['voice-period2','second period','period 2'],['voice-period3','third period','period 3'],['voice-period4','fourth period','period 4'],
 ['voice-period5','fifth period','period 5'],['voice-period6','sixth period','period 6'],['voice-period7','seventh period','period 7'],['voice-period8','eighth period','period 8'],
 ['voice-lunch-start','lunch','lunch break','खाजा छुट्टी','खाजा खाने समय'],
 ['voice-lunch-end','lunch end','end of lunch','खाजा सकियो'],
 ['voice-break-start','break','short break','recess','विश्राम','ब्रेक'],
 ['voice-break-end','break end','recess end','विश्राम सकियो'],
 ['voice-school-start','school starts','school start'],['voice-school-end','school ends','school end','dismissal','school dismissal','छुट्टी','विद्यालय समाप्त'],
 ['voice-exam-start','exam start'],['voice-exam-end','exam end'],['voice-gather','gather','सभा']
];
export function voiceForLabel(label){
 const key=String(label).trim().toLowerCase().normalize('NFC').replace(/\s+/g,' ');
 for(const [id,...names] of aliases)if([VOICE_LABELS[id],...names].some(x=>x.normalize('NFC')===key))return id;
 return null;
}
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
