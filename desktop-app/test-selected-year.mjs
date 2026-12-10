import assert from 'node:assert/strict';
import '../iemis-importer/transfer.js';
import {createV46DirectReader} from '../iemis-direct-saved-marks.js';
import {attendanceModule} from '../iemis-direct-attendance.js';
import {prepareSelectedMarks,reviewSelectedForm} from './selected-review.mjs';
import {requestFor,sourceGrid,registrationIds} from '../mobile-iemis-connector/preview.mjs';
import {fillDigest,fillSource,fillTarget,fillChanges} from '../mobile-iemis-connector/fill-handoff.mjs';
import {createPortalSession} from '../mobile-iemis-connector/portal-session.mjs';
const T=globalThis.SmssIemisTransfer,schoolCode='999990001',year='2082',currentYear='2084';
const owner={id:'session',admin:true,active:true,schoolCode,year:currentYear,selectedYear:true};
const roster=[['1','Fictional One','00123','OLD-SYMBOL']];
const context={schoolCode,year,className:'3',term:'First Term',section:'All'};
const columns=['IsAbsent','No. Of Learning Achievement','Full Marks','Obtained Learning Achievement'].map(label=>({subject:'Nepali',label}));
const request={mode:'marks',examTerm:'first',context,columns,desktopRoster:roster};
const user={uid:'fictional-admin'},auth={currentUser:user},role={active:true},db={};
const primary=obtained=>[{name:'No. Of Learning Achievement',fullMarks:5,obtained:5},{name:'Full Marks',fullMarks:20,obtained:null},{name:'Obtained Learning Achievement',fullMarks:20,obtained}];
const data={
 classes:[{id:'catalog-current',className:'4',subject:'English'}],
 students:[{id:'student-1',class:'4',active:true,studentIemisId:'00123',studentNameEnglish:'Fictional One',symbolNo:'NEW-SYMBOL'}],
 exams:[{id:'old-exam',academicYear:year,className:'3',term:'first'},{id:'new-exam',academicYear:currentYear,className:'3',term:'first'}],
 marks:[{id:'old-mark',examId:'old-exam',studentId:'student-1',subject:'Nepali',className:'3',academicYear:year,isAbsent:false,scores:primary(13)},{id:'new-mark',examId:'new-exam',studentId:'student-1',subject:'Nepali',className:'3',academicYear:currentYear,isAbsent:false,scores:primary(19)}],
 attendance:[{id:'old-day',attendanceType:'daily',academicYear:year,className:'3',date:'2025-05-10',students:[{studentId:'student-1',status:'present'}],totalStudents:1,presentCount:1,absentCount:0,leaveCount:0},{id:'new-day',attendanceType:'daily',academicYear:currentYear,className:'3',date:'2027-05-10',students:[{studentId:'student-1',status:'absent'}],totalStudents:1,presentCount:0,absentCount:1,leaveCount:0}]
};
const school={iemisCode:schoolCode,academicYear:currentYear};
const queries=[];
const api={collection:(_db,name)=>name,query:(name,...ops)=>({name,ops}),where:(k,_op,v)=>({k,v}),limit:n=>({limit:n}),orderBy:()=>({order:true}),startAfter:()=>({after:true}),doc:(_db,...path)=>path.join('/'),getDocFromServer:async()=>({exists:()=>true,data:()=>school}),getDocsFromServer:async({name,ops})=>{queries.push({name,ops});const limit=ops.find(o=>o.limit)?.limit||1000;const result=data[name].filter(r=>ops.filter(o=>o.k).every(o=>r[o.k]===o.v)).slice(0,limit);return {docs:result.map(r=>({id:r.id,ref:{path:name+'/'+r.id},data:()=>r}))}}};
const workspace={auth,role,db,api,isAdmin:()=>true};
const options={getWorkspace:()=>workspace,T,examTermKey:e=>e.term,subjectLabel:s=>s,optionalSlot:()=>null,studentOptional:()=>null};
const selected=createV46DirectReader({...options,selectedYear:true});
const old=await selected(request);assert.equal(old.grid.context.year,year);assert.equal(old.grid.rows[0][2],'00123');assert.equal(old.grid.rows[0][3],'OLD-SYMBOL');assert.equal(old.grid.rows[0][7],13);assert.ok(queries.some(q=>q.name==='marks'&&q.ops.some(o=>o.k==='examId'&&o.v==='old-exam')));
await assert.rejects(()=>selected({...request,desktopRoster:[['1','Wrong Name','00123','OLD-SYMBOL']]}),/Historical student identity/);
await assert.rejects(()=>selected({...request,context:{...context,year:'2081'}}),/सुरक्षित परीक्षा/);
await assert.rejects(()=>createV46DirectReader(options)(request),/शैक्षिक वर्ष/);
const values=['1','Fictional One','00123','OLD-SYMBOL',false,'5','20',''];
const grid={mode:'marks',context,columns,rows:[values],cells:[values.map((v,i)=>({value:v,readonly:i<4||i===6,disabled:false,unavailable:false,max:i===7?20:null}))],loadVerified:true};
const result=await prepareSelectedMarks({T,grid,owner,session:async()=>owner,readSaved:r=>selected({...r,desktopRoster:roster}),overwrite:false,requestFor,sourceGrid,registrationIds,reviewSelectedForm,fillDigest,fillTarget,fillSource,fillChanges});
assert.equal(result.handoff.request.context.year,year);assert.equal(result.result.rows[0][7],13);assert.equal(result.handoff.sourceKind,'saved');
const attendanceContext={...context,term:'Attendance / Baisakh'};
const attendanceColumns=[{subject:'Attendance',label:'Attendance'}];
const key='smss-iemis-attendance-calendar-v1:'+JSON.stringify(['v46',user.uid,T.normalizeContext(attendanceContext),'first',['Attendance']]);
let saved=JSON.stringify([['2025-05-10']]),panel;
const storage={getItem:k=>k===key?saved:null,setItem:(k,v)=>{assert.equal(k,key);saved=v}};
const attendance=attendanceModule({version:'v46',selectedYear:true,getWorkspace:()=>workspace,T,storage,convertToBs:d=>({year:d.startsWith('2025')?2082:2084,month:1}),showCalendar:x=>{panel=x;}});
const ar={mode:'attendance',context:attendanceContext,examTerm:'first',columns:attendanceColumns,desktopMonths:[1],desktopRoster:roster};
const att=await attendance(ar);assert.equal(att.grid.context.year,year);assert.equal(att.grid.rows[0][4],1);assert.ok(queries.some(q=>q.name==='attendance'&&q.ops.some(o=>o.k==='academicYear'&&o.v===year)));
await assert.rejects(()=>attendance({...ar,editCalendar:true}),/Attendance Sync Calendar/);
assert.deepEqual(panel.initial,[['2025-05-10']]);
await assert.rejects(()=>panel.onSave([['2027-05-10']]),/outside selected BS year/);assert.equal(saved,JSON.stringify([['2025-05-10']]));
await panel.onSave([['2025-05-10']]);
const sessionOptions={origin:'https://exam-portal-smss-95016.web.app',authorized:()=>true,user:()=>user,readSchool:async()=>school,nonce:()=>owner.id};
assert.equal((await createPortalSession({...sessionOptions,selectedYear:true}).session()).year,currentYear);
await assert.rejects(()=>createPortalSession(sessionOptions).session(),/शैक्षिक वर्ष/);
console.log('PASS selected-year historical Marks and Attendance saved records, current class promotion, registration/name/symbol matching, exact query year/exam, wrong year rejection, confirmed dates and unchanged legacy session policy; fictional only');
