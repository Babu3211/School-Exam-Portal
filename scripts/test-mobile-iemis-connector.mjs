import assert from 'node:assert/strict';
import {createMobileConnector,ORIGINS} from '../mobile-iemis-connector/preview.mjs';
const clone=structuredClone;
const context={schoolCode:'999990001',year:'2083',className:'6',term:'First Term',section:'All'};
const columns=[{subject:'English',label:'Participation(20)'}];
function target(mode='marks',ctx=context,cols=columns,marks=['']){
 const rows=[['1','Synthetic Student','12345','S1',...marks]];
 const cells=rows.map(r=>r.map((value,i)=>({value,readonly:i<4||cols[i-4]?.label==='Full Marks',disabled:false,unavailable:false,max:i===4&&mode==='marks'?20:null})));
 return {mode,context:clone(ctx),columns:clone(cols),rows,cells};
}
let native=target();
let source={context:clone(context),columns:[{subject:'English',label:'Participation(10)',index:4}],rows:[['1','Synthetic Student','12345','S1','4']]};
let session={id:'admin-test',admin:true,active:true,schoolCode:context.schoolCode},targetOrigin=ORIGINS.iemis,sourceOrigin=ORIGINS.portal,scope=true,savedOnly=true,readCount=0,requested;
const host={
 session:async()=>clone(session),
 verifyScope:async()=>scope,
 readIemis:async()=>({origin:targetOrigin,grid:clone(native)}),
 readSaved:async request=>{readCount++;requested=clone(request);return {origin:sourceOrigin,data:{format:'SMSS-IEMIS-DIRECT-1',savedOnly,mode:request.mode,examTerm:request.examTerm,grid:clone(source)}}}
};
const connector=createMobileConnector(host);
const before=clone(native);
let p=await connector.preview({examTerm:'first'});
assert.equal(p.readOnly,true);assert.equal(p.canWrite,false);assert.equal(p.matchedStudents,1);
assert.equal(p.rows[0][4],8);assert.equal(p.conversions.length,1);assert.deepEqual(native,before);
assert.equal(requested.context.schoolCode,context.schoolCode);
assert.equal((await connector.rehearse()).rehearsal,true);assert.deepEqual(native,before);
await assert.rejects(connector.rehearse(),/Preview/);
await connector.preview();source.rows[0][4]='5';await assert.rejects(connector.rehearse(),/फेरियो/);source.rows[0][4]='4';
await connector.preview();native.rows[0][4]='9';native.cells[0][4].value='9';
await assert.rejects(connector.rehearse(),/पहिल्यै|फेरियो/);
await assert.rejects(connector.preview(),/पहिल्यै/);
assert.equal((await connector.preview({replaceExisting:true})).rows[0][4],8);
native=clone(before);
for(const [change,restore,pattern] of [
 [()=>{source.rows[0][2]='';},()=>{source.rows[0][2]='12345';},/नम्बर/],
 [()=>{source.rows[0][2]='999';},()=>{source.rows[0][2]='12345';},/नम्बर/],
 [()=>{source.rows.push(clone(source.rows[0]));},()=>{source.rows.pop();},/दोहोरिएको/],
 [()=>{source.rows[0][1]='Wrong Name';},()=>{source.rows[0][1]='Synthetic Student';},/नाम/],
 [()=>{source.context.schoolCode='999990002';},()=>{source.context.schoolCode=context.schoolCode;},/प्रमाणित/],
 [()=>{native.context.schoolCode='999990002';},()=>{native.context.schoolCode=context.schoolCode;},/विद्यालय/],
 [()=>{targetOrigin='https://example.test';},()=>{targetOrigin=ORIGINS.iemis;},/origin/],
 [()=>{sourceOrigin='https://example.test';},()=>{sourceOrigin=ORIGINS.portal;},/origin/],
 [()=>{scope=false;},()=>{scope=true;},/प्रमाणित/],
 [()=>{savedOnly=false;},()=>{savedOnly=true;},/Saved/],
 [()=>{session.admin=false;},()=>{session.admin=true;},/Admin/]
]){
 change();try{await assert.rejects(connector.preview(),pattern);}finally{restore();}
 await assert.rejects(connector.rehearse(),/Preview/);
}
await assert.rejects(connector.preview({examTerm:'second'}),/Term/);
await connector.preview();session.id='new-session';await assert.rejects(connector.rehearse(),/फेरियो/);session.id='admin-test';
const attendanceContext={...context,term:'Attendance / Asar',nativeExamTerm:'second'};
const attendanceColumns=[{subject:'Attendance',label:'Asar Attendance (30)'}];
native=target('attendance',attendanceContext,attendanceColumns,['']);
source={context:clone(attendanceContext),columns:attendanceColumns.map((c,i)=>({...c,index:i+4})),rows:[['1','Synthetic Student','12345','S1','0']]};
p=await connector.preview();assert.equal(p.examTerm,'second');assert.equal(p.rows[0][4],0);
source.rows[0][4]='31';await assert.rejects(connector.preview(),/पूर्णाङ्क|सीमा/);
const class5Context={...context,className:'5',term:'Class 5 Final'};
const primaryColumns=['No. Of Learning Achievement','Full Marks','Obtained Learning Achievement'].map(label=>({subject:'English',label}));
native=target('class5',class5Context,primaryColumns,['','','']);
source={context:clone(class5Context),columns:primaryColumns.map((c,i)=>({...c,index:i+4})),rows:[['1','Synthetic Student','12345','S1','4','16','12']]};
p=await connector.preview();assert.equal(p.examTerm,'final');assert.deepEqual(p.rows[0].slice(4),[4,16,12]);assert.equal(p.canWrite,false);
source.rows[0][6]='17';await assert.rejects(connector.preview(),/प्राप्ताङ्क/);
connector.clear();assert(readCount>10);
console.log('PASS: extension-free mobile preview, IEMIS ID, school/term/admin/origin checks, marks scaling, attendance zero, Class 5, stale data, read-only rehearsal.');
