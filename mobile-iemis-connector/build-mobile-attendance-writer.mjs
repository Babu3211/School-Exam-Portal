import {buildReaderSource} from './build-reader.mjs';
import {readFileSync} from 'node:fs';
import {attendancePeriods} from '../desktop-app/attendance-period.cjs';
function exact(s,a,b){if(s.split(a).length!==2)throw Error('Reviewed attendance boundary changed');return s.replace(a,b);}
export function buildMobileAttendanceWriterSource(){
 const original=buildReaderSource();
 const ending=' return data;\n })';
if(!original.endsWith(ending))throw Error('Reader boundary changed');
const parser=original.slice(0,-ending.length)+' return {data,raw:g,transfer};\n })';
const helpers=readFileSync(new URL('./fill-handoff.mjs',import.meta.url),'utf8').replace(/export /g,'');
let core=readFileSync(new URL('./native-fill-candidate.js',import.meta.url),'utf8');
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
 assert(observation?.loadConfirmed===true&&before.data.mode==='attendance'&&before.data.context.year==='2083'&&/^Attendance(?:\\s*\\/|$)/i.test(before.data.context.term),'Verified attendance Load required');
 assert(['first','second','third','final'].includes(h.request.examTerm)&&(!before.data.context.nativeExamTerm||before.data.context.nativeExamTerm===h.request.examTerm),'Attendance term mismatch');
 assert(JSON.stringify(h.request.context)===JSON.stringify(fillTarget(before.data).context)&&JSON.stringify(h.request.columns)===JSON.stringify(before.data.columns),'Attendance scope changed');
 const T=before.transfer,source=structuredClone(packet.source),period=(${attendancePeriods.toString()})(before.data,h.monthSelection);
 const manual=false;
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

 return writer;
}
