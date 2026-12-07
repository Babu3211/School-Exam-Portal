import assert from 'node:assert/strict';
import {createMobileConnector,ORIGINS,formKind} from '../mobile-iemis-connector/preview.mjs';
import {menuForClass,CLASSES} from '../mobile-iemis-connector/workspace.mjs';
import {iemisEntrySchema} from '../iemis-entry.js';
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

// All ten classes and the three normal examination terms, plus the separate
// Class 5 final form. These are synthetic fixtures, not live IEMIS evidence.
assert.equal(CLASSES.length,10);
for(const className of CLASSES){
 const primary=Number(className)<=5;
 const expectedKind=primary?'assessment':'marks';
 assert.deepEqual(menuForClass(className).map(x=>x.kind),[expectedKind,'attendance']);
 for(const examTerm of ['first','second','final']){
  const mode=className==='5'&&examTerm==='final'?'class5':'marks';
  const term=mode==='class5'?'Class 5 Final':{first:'First Term',second:'Second Term',final:'Final Term'}[examTerm];
  const ctx={...context,className,term};
  const subject=Number(className)>=9?'Computer Science':'English';
  const schema=iemisEntrySchema(className,examTerm==='final'?'annual':examTerm,subject);
  const cols=schema.map(x=>({subject,label:x.label}));
  const values=primary?['4','16','12']:schema.map(x=>String(x.max));
  native=target(mode,ctx,cols,values.map(()=>''));
  native.cells[0].forEach((cell,i)=>{if(i>=4)cell.max=schema[i-4].max??null;});
  source={context:clone(ctx),columns:cols.map((c,i)=>({...c,index:i+4})),rows:[['1','Synthetic Student','12345','S1',...values]]};
  assert.equal(formKind(native),expectedKind);
  const selection={className,kind:expectedKind};
  const p=await connector.preview({examTerm,selection});
  assert.equal(p.kind,expectedKind);
  assert.equal(p.context.className,className);
  assert.deepEqual(p.rows[0].slice(4),values.map(Number));
  assert.equal(p.canWrite,false);
  await connector.rehearse();
  const readsBefore=readCount;
  await assert.rejects(connector.preview({examTerm,selection:{className,kind:'attendance'}}),/कक्षा वा फाराम/);
  await assert.rejects(connector.preview({examTerm,selection:{className:className==='1'?'2':'1',kind:expectedKind}}),/कक्षा वा फाराम/);
  assert.equal(readCount,readsBefore,'Wrong selection must stop before fetching saved marks');
  if(Number(className)>=9)assert.deepEqual(schema.slice(0,3).map(x=>x.max),[4,36,10]);
 }
 const ctx={...attendanceContext,className};
 native=target('attendance',ctx,attendanceColumns,['']);
 source={context:clone(ctx),columns:attendanceColumns.map((c,i)=>({...c,index:i+4})),rows:[['1','Synthetic Student','12345','S1','18']]};
 const p=await connector.preview({selection:{className,kind:'attendance'}});
 assert.equal(p.kind,'attendance');assert.equal(p.rows[0][4],18);
}
assert.throws(()=>menuForClass('11'),/कक्षा/);
console.log('PASS: all 10 classes, first/second/final terms, separate Class 5 final, 9–10 Computer 4/36/10, attendance and mismatch guards.');

import {createNativeHost,allowedNavigation} from '../mobile-iemis-connector/native-host.mjs';
assert(allowedNavigation('iemis',ORIGINS.iemis+'/'));
assert(allowedNavigation('portal',ORIGINS.portal+'/'));
for(const url of ['http://emis.cehrd.gov.np/','https://emis.cehrd.gov.np.evil.test/','https://emis.cehrd.gov.np@evil.test/','https://user@emis.cehrd.gov.np/','https://emis.cehrd.gov.np:444/','file:///tmp/page','javascript:alert(1)'])assert(!allowedNavigation('iemis',url));
let pages={portal:{url:ORIGINS.portal+'/',generation:1,ready:true},iemis:{url:ORIGINS.iemis+'/',generation:1,ready:true}};
let nativeSession={id:'verified-admin',admin:true,active:true,schoolCode:context.schoolCode},scopeOkay=true,mutation=null,nativeReadCount=0,opened=null;
const transport={
 inspect:async site=>structuredClone(pages[site]),
 open:async(site,url)=>{opened={site,url}},
 assertSession:async()=>structuredClone(nativeSession),
 verifySchool:async()=>scopeOkay,
 readIemisGrid:async()=>{nativeReadCount++;if(mutation)mutation();return {fixture:true,origin:'https://untrusted-page.test'};},
 readPortalSaved:async()=>({fixture:true})
};
const nativeHost=createNativeHost(transport);
const nativeId=(await nativeHost.session()).id;
assert.equal((await nativeHost.readIemis()).origin,ORIGINS.iemis);
assert.equal((await nativeHost.readSaved({mode:'marks'})).origin,ORIGINS.portal);
assert(await nativeHost.verifyScope(context));assert.equal(await nativeHost.verifyScope({...context,schoolCode:'999990002'}),false);
scopeOkay=false;assert.equal(await nativeHost.verifyScope(context),false);scopeOkay=true;
pages.iemis.url='https://example.test/';const reads=nativeReadCount;await assert.rejects(nativeHost.readIemis(),/वेबसाइट/);assert.equal(nativeReadCount,reads);pages.iemis.url=ORIGINS.iemis+'/';
mutation=()=>pages.iemis.generation++;await assert.rejects(nativeHost.readIemis(),/परिवर्तन/);mutation=null;
assert.notEqual((await nativeHost.session()).id,nativeId);
mutation=()=>{nativeSession.id='different';};await assert.rejects(nativeHost.readIemis(),/परिवर्तन/);mutation=null;
nativeSession.admin=false;await assert.rejects(nativeHost.readSaved({}),/Admin/);nativeSession.admin=true;
nativeHost.suspend();await assert.rejects(nativeHost.readIemis(),/रोकिएको/);nativeHost.resume();assert((await nativeHost.session()).active);
await nativeHost.openIemis();assert.deepEqual(opened,{site:'iemis',url:ORIGINS.iemis+'/'});
console.log('PASS: native transport origins, navigation races, verified admin, school, suspend/resume and read-only transport.');
