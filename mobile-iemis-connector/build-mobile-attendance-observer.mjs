// Mobile attendance read-only observer. Marks writer and legacy reader remain unchanged.
import {buildMarkObserverSource} from './build-reader.mjs';
function exact(s,a,b){if(s.split(a).length!==2)throw Error('Reviewed mobile observer boundary changed: '+a.slice(0,60));return s.replace(a,b);}
export function buildMobileAttendanceObserverSource(){
 let s=buildMarkObserverSource(undefined,{specialForms:true});
 // Match official attendance headings even without thead. Keep the year and
 // school guards unchanged and do not authorize the Class 5 writer.
 s=exact(s,"const h=t.tHead?.innerText||t.tHead?.textContent||'';","const first=t.tBodies[0]?.rows[0];const h=t.tHead?.innerText||t.tHead?.textContent||(mode==='attendance'&&first&&!first.querySelector('input:not([type=checkbox]):not([type=hidden])')?first.innerText||first.textContent:'')||'';");
 s=exact(s,"if(!visible(t)||!/Student Name/i.test(h))return false;","if(!visible(t)||!/Student\\s*Name/i.test(h))return false;");
 s=exact(s,"return mode==='marks'||mode==='attendance'&&/attendance/i.test(h)||mode==='class5'&&/Learning Achievement/i.test(h);","return mode==='marks'||mode==='attendance'&&/attendance|present|हाजिरी|उपस्थित/i.test(h)||mode==='class5'&&/Learning Achievement/i.test(h);");
 s=exact(s,"before.mode!=='marks'||JSON.parse(before.scope).schoolCode!==school","!['marks','attendance'].includes(before.mode)||JSON.parse(before.scope).schoolCode!==school");
 s=exact(s,String.raw`/\bID\b/.test(h)`,String.raw`[...(t.tHead?.querySelectorAll('th,td')||first?.cells||[])].some(c=>/^(?:ID|Regd\.?\s*No\.?|Student ID|IEMIS ID)$/i.test(c.textContent.trim()))`);
 // Explicitly restrict special context to attendance, not Class 5.
 s=exact(s,"if(!allowSpecial)throw Error('Marks observation only');","if(!allowSpecial||mode!=='attendance')throw Error('Marks or Attendance observation only');");
 return s;
}
