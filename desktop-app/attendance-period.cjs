'use strict';
// Use official IEMIS context + actual column headers, never the current date.
function attendancePeriods(grid,selection=''){
 const months=['Baisakh','Jestha','Ashadh','Shrawan','Bhadra','Ashwin','Kartik','Mangsir','Poush','Magh','Falgun','Chaitra'];
 const aliases=[['baisakh','baishakh','vaisakh','vaishakh','बैशाख','वैशाख'],['jestha','jeth','jyeshtha','जेष्ठ','जेठ','ज्येष्ठ'],['ashadh','ashad','asadh','asar','असार','आषाढ'],['shrawan','shravan','sawan','saun','साउन','श्रावण'],['bhadra','bhadau','भदौ','भाद्र'],['ashwin','aswin','ashoj','असोज','आश्विन'],['kartik','kārtik','कार्तिक','कात्तिक'],['mangsir','margashirsha','मंसिर','मङ्सिर'],['poush','paush','पुष','पुस','पौष'],['magh','माघ'],['falgun','phagun','फागुन','फाल्गुन'],['chaitra','chait','चैत','चैत्र']];
 const digits=s=>String(s??'').replace(/[०-९]/g,d=>String('०१२३४५६७८९'.indexOf(d)));
 const find=s=>{const tokens=digits(s).toLowerCase().split(/[^\p{L}\p{M}\p{N}]+/u);return aliases.flatMap((a,i)=>a.some(x=>tokens.includes(x))?[i+1]:[]);};
 if(grid?.mode!=='attendance'||!/^\d{4}$/.test(grid.context?.year||'')||!Array.isArray(grid.columns)||!grid.columns.length)throw Error('Official attendance year and month required');
 const parts=grid.context.term.split('/').map(x=>digits(x).trim()),contextMonths=find(parts.slice(1).join(' '));
 const last=parts.at(-1);if(!contextMonths.length&&parts.length>1&&/^(?:[1-9]|1[0-2])$/.test(last))contextMonths.push(Number(last));
 if(contextMonths.length>1)throw Error('Ambiguous attendance month selection');
 const columnPeriods=grid.columns.map(c=>{
  if(!c||typeof c.label!=='string')throw Error('Attendance column missing');
  const found=find(c.label);
  if(found.length>1||contextMonths.length&&found.length&&contextMonths[0]!==found[0])throw Error('Attendance month mismatch');
  const month=found[0]||contextMonths[0];
  if(month)return {month,subject:c.subject,label:c.label};
  if(grid.columns.length===1&&/\b(?:annual|yearly|all months)\b|वार्षिक|सबै महिना/i.test(grid.context.term+' '+c.label))return {month:0,subject:c.subject,label:c.label};
  throw Error('IEMIS मा स्पष्ट महिना वा वार्षिक अवधि छान्नुहोस्।');
 });
 if(new Set(columnPeriods.map(c=>c.month)).size!==columnPeriods.length)throw Error('Ambiguous duplicate attendance months');
 const options=columnPeriods.map(c=>({value:String(c.month),label:c.month?months[c.month-1]:'Annual / All months'}));
 const chosen=selection===''?columnPeriods:columnPeriods.filter(c=>String(c.month)===selection);
 if(!chosen.length)throw Error('Selected attendance month not loaded');
 return {year:grid.context.year,options,columns:chosen.map(({subject,label})=>({subject,label})),months:chosen.map(c=>c.month)};
}
// Validate the exact existing provider calendar for this school/year/class/
// section/term/column list, in the same authenticated portal partition.
async function verifyAttendanceCalendar({T,request,months,storage,convert,digest,allowMissing=false}){
 const scope=T.normalizeContext(request.context),labels=request.columns.map(c=>c.label);
 if(months.length!==labels.length||typeof convert!=='function')throw Error('Attendance date converter unavailable');
 const prefix='smss-iemis-attendance-calendar-v1:';
 const matching=[];
 for(let i=0;i<storage.length;i++){
  const key=storage.key(i);if(!key?.startsWith(prefix))continue;
  let parts;try{parts=JSON.parse(key.slice(prefix.length));}catch{continue;}
  if(parts?.length===5&&parts[0]==='v46'&&JSON.stringify(parts[2])===JSON.stringify(scope)&&parts[3]===request.examTerm&&JSON.stringify(parts[4])===JSON.stringify(labels))matching.push(key);
 }
 if(!matching.length&&allowMissing)return null;
 if(matching.length!==1)throw Error('Attendance Sync Calendar must be uniquely confirmed for selected months');
 const dates=JSON.parse(storage.getItem(matching[0]));
 if(!Array.isArray(dates)||dates.length!==months.length)throw Error('Attendance calendar mismatch');
 const checked=dates.map((list,i)=>{
  if(!Array.isArray(list)||!list.length||new Set(list).size!==list.length)throw Error('Attendance calendar missing or duplicate dates');
  for(const date of list){
   if(typeof date!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(date)||!Number.isFinite(Date.parse(date+'T00:00:00Z'))||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date)throw Error('Invalid attendance calendar date');
   const bs=convert(date);
   if(String(bs?.year)!==request.context.year||months[i]&&Number(bs.month)!==months[i])throw Error('Attendance calendar date is outside selected BS year/month');
  }
  return [...list].sort();
 });
 return digest({year:request.context.year,months,dates:checked});
}
module.exports={attendancePeriods,verifyAttendanceCalendar};
