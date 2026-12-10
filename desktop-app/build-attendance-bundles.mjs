import {buildReaderSource,buildMarkObserverSource} from '../mobile-iemis-connector/build-reader.mjs';
import {buildMobileWriterSource} from '../mobile-iemis-connector/build-mobile-writer.mjs';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {attendancePeriods} from './attendance-period.cjs';
const dir=new URL('./bundles/',import.meta.url);
mkdirSync(dir,{recursive:true});
const observer=buildMarkObserverSource(undefined,{specialForms:true});
function exact(s,a,b){if(s.split(a).length!==2)throw Error('Reviewed source boundary changed: '+a.slice(0,60));return s.replace(a,b);}
// Keep Marks observation byte-identical. Attendance supports the first body
// heading row when the official table has no thead (as the pinned reader does).
let observed=exact(observer,"const h=t.tHead?.innerText||t.tHead?.textContent||'';","const first=t.tBodies[0]?.rows[0];const h=t.tHead?.innerText||t.tHead?.textContent||(mode==='attendance'&&first&&!first.querySelector('input:not([type=checkbox]):not([type=hidden])')?first.innerText||first.textContent:'')||'';");
observed=exact(observed,"if(!visible(t)||!/Student Name/i.test(h))return false;","if(!visible(t)||!/Student\\s*Name/i.test(h))return false;");
observed=exact(observed,"return mode==='marks'||mode==='attendance'&&/attendance/i.test(h)||mode==='class5'&&/Learning Achievement/i.test(h);","return mode==='marks'||mode==='attendance'&&/attendance|present|हाजिरी|उपस्थित/i.test(h)||mode==='class5'&&/Learning Achievement/i.test(h);");
// The native Load button may also explicitly request the verified Attendance
// form, but the read-only snapshot fallback remains marks-only.
observed=exact(observed,"before.mode!=='marks'||JSON.parse(before.scope).schoolCode!==school","!['marks','attendance'].includes(before.mode)||JSON.parse(before.scope).schoolCode!==school");
// Attendance identity headings must be separated per cell; concatenated
// textContent can merge Student Name and ID into one word in some DOMs.
observed=exact(observed,String.raw`/\bID\b/.test(h)`,String.raw`[...(t.tHead?.querySelectorAll('th,td')||first?.cells||[])].some(c=>/^(?:ID|Regd\.?\s*No\.?|Student ID|IEMIS ID)$/i.test(c.textContent.trim()))`);
// Desktop only: the verified official selection supplies the academic year.
const validYear=String.raw`!/^(?:20|21)\d{2}$/.test(c.year)`;
observed=exact(observed,"c.year!=='2083'",validYear);
writeFileSync(new URL('observer.js',dir),observed+'\n');
const original=exact(buildReaderSource(),"c.year!=='2083'",validYear);
writeFileSync(new URL('reader.js',dir),original+'\n');
let marksWriter=exact(buildMobileWriterSource(),"c.year!=='2083'",validYear);
marksWriter=exact(marksWriter,"q.context.year!=='2083'",String.raw`!/^(?:20|21)\d{2}$/.test(q.context.year)`);
marksWriter=exact(marksWriter,"const h=validateHandoff(packet?.handoff);",`const h=validateHandoff(packet?.handoff);
 if(h.request.context.year!=='2083'&&(packet?.handoff?.sourceKind!=='excel'||!/^[a-f0-9]{64}$/.test(packet.handoff.workbookHash||'')))throw Error('This year requires reviewed Excel source');`);
writeFileSync(new URL('writer.js',dir),marksWriter+'\n');
const ending=' return data;\n })';
if(!original.endsWith(ending))throw Error('Reader boundary changed');
const parser=original.slice(0,-ending.length)+' return {data,raw:g,transfer};\n })';
const helpers=readFileSync(new URL('../mobile-iemis-connector/fill-handoff.mjs',import.meta.url),'utf8').replace(/export /g,'');
let core=readFileSync(new URL('../mobile-iemis-connector/native-fill-candidate.js',import.meta.url),'utf8');
// Use the exact reviewed control-write/rollback core in attendance-only mode.
// A genuine optional row selector may be absent in an attendance grid.
// Never select any unidentified or partially recognized row control.
core=exact(core,"before.mode==='marks'","before.mode==='attendance'");
core=exact(core,"for(const row of new Set(changes.map(c=>c.row))){const i=before.cells[row].selection;assert(i?.isConnected","const hasSelection=before.cells.some(row=>row.selection);if(hasSelection)for(const row of new Set(changes.map(c=>c.row))){const i=before.cells[row].selection;assert(i?.isConnected");
core=exact(core,"typeof c.value==='number'&&Number.isFinite(c.value)&&c.value>=0","typeof c.value==='number'&&Number.isInteger(c.value)&&c.value>=0&&c.value<=366");
const writer=`(async function(observation,packet,isCurrent){
 'use strict';
 ${helpers}
 ${core}
 const parse=${parser};
 const assert=(ok,msg)=>{if(!ok)throw Error(msg);};
 const target=g=>({target:fillTarget(g),nativeExamTerm:g.context.nativeExamTerm??null});
 const read=()=>parse(observation);
 const before=read(),h=packet?.handoff;
 assert(packet?.confirmed===true&&h?.request?.mode==='attendance'&&typeof h.overwrite==='boolean'&&typeof isCurrent==='function'&&isCurrent(),'Explicit attendance review required');
 assert(observation?.loadConfirmed===true&&before.data.mode==='attendance'&&/^(?:20|21)\\d{2}$/.test(before.data.context.year)&&/^Attendance(?:\\s*\\/|$)/i.test(before.data.context.term),'Verified attendance Load required');
 assert(['first','second','third','final'].includes(h.request.examTerm)&&(!before.data.context.nativeExamTerm||before.data.context.nativeExamTerm===h.request.examTerm),'Attendance term mismatch');
 assert(JSON.stringify(h.request.context)===JSON.stringify(fillTarget(before.data).context)&&JSON.stringify(h.request.columns)===JSON.stringify(before.data.columns),'Attendance scope changed');
 const T=before.transfer,source=structuredClone(packet.source),period=(${attendancePeriods.toString()})(before.data,h.monthSelection);
 const manual=h.sourceKind==='excel';
 assert(manual||before.data.context.year==='2083','This year requires reviewed Excel source');
 assert(JSON.stringify(period.months)===JSON.stringify(h.months)&&/^[a-f0-9]{64}$/.test((manual?h.workbookHash:h.calendarHash)||''),'Attendance month/calendar scope changed');
 assert(source.columns.length===period.columns.length&&source.columns.every((c,i)=>c.index===i+4&&T.subjectKey(c.subject)==='attendance')&&before.data.columns.every(c=>T.subjectKey(c.subject)==='attendance'),'Attendance columns only');
 assert(new Set(source.columns.map(c=>T.columnKey(c.subject,c.label))).size===source.columns.length&&source.columns.every(c=>period.columns.some(x=>T.columnKey(x.subject,x.label)===T.columnKey(c.subject,c.label))),'Attendance columns changed');
 const ids=new Set(before.data.rows.map(r=>T.clean(r[2])));
 assert(!ids.has('')&&ids.size===before.data.rows.length,'IEMIS student ID invalid');
 const sourceIds=source.rows.map(r=>T.clean(r[2]));
 assert(sourceIds.length>0&&new Set(sourceIds).size===sourceIds.length&&sourceIds.every(id=>id&&ids.has(id)),'SMSS student ID invalid');
 assert(source.rows.every(row=>row.length===source.columns.length+4&&row.slice(4).every(v=>manual&&v===''||typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=366)),'Complete integer saved attendance required');
 assert(await fillDigest(fillSource(source))===h.sourceHash&&await fillDigest(target(before.data))===h.targetHash,'Attendance reviewed data changed');
 const makePlan=(s,g,overwrite)=>T.makePlan(s,g,overwrite,{autoConvert:false,allowUnchanged:true});
 const reviewed=makePlan(source,before.raw,h.overwrite);
 assert(reviewed.changes.length&&reviewed.changes.every(c=>T.subjectKey(c.subject)==='attendance'&&Number.isInteger(c.value)&&c.value>=0&&c.value<=366)&&await fillDigest(fillChanges(reviewed))===h.planHash,'Attendance plan changed');
 const fingerprint=g=>JSON.stringify(target(g)),stamp=fingerprint(before.raw);
 const setValue=(el,v)=>{const k=el.type==='checkbox'?'checked':'value',setter=Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),k)?.set;if(!setter)throw Error('Native input setter missing');setter.call(el,el.type==='checkbox'?v:String(v));el.dispatchEvent(new Event('input',{bubbles:true}));el.dispatchEvent(new Event('change',{bubbles:true}));};
 const result=await applyReviewedNativeMarks({readForm:()=>read().raw,fingerprint,makePlan,source,reviewed,stamp,overwrite:h.overwrite,setValue,frame:()=>new Promise(r=>requestAnimationFrame(r)),stillCurrent:()=>isCurrent()&&location.origin==='https://emis.cehrd.gov.np'&&window.top===window&&observation.route===location.pathname+location.search+location.hash&&!document.querySelector('input[type=password]')});
 return {...result,filled:true,saved:false};
 })`;
writeFileSync(new URL('attendance-writer.js',dir),writer+'\n');
console.log('Bundled desktop attendance observer and guarded form-only writer; Android bundles unchanged');
