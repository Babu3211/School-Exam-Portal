// Exact derived bridge, synthetic Chrome APIs, no browser network or real records.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import vm from 'node:vm';
const dir=process.argv[2],preview='https://smss-exam-portal-v47--v47-test-mkxgy83q.web.app',iemis='https://emis.cehrd.gov.np',old='https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app',production='https://smss-exam-portal-v47.web.app';
const read=name=>readFileSync(join(dir,name),'utf8');
const manifest=JSON.parse(read('manifest.json'));
assert.deepEqual(manifest.host_permissions,[preview+'/*',iemis+'/*']);
assert.deepEqual(manifest.content_scripts.flatMap(s=>s.matches),[iemis+'/*',preview+'/*']);
assert.deepEqual(manifest.permissions.sort(),['scripting','storage']);
assert.equal(manifest.version,'1.7.0');
const content=read('content.js'),bridge=read('bridge.js'),relay=read('portal-relay.js');
assert.match(content,/value="v47">V47 Preview/);
assert.match(content,/id="apply" class="red" type="button" disabled hidden/);
assert.match(content,/\$\('apply'\)\.onclick = safe\(\(\) => \{throw Error/);
for(const s of [content,bridge,relay]){assert.ok(!s.includes(old));assert.ok(!s.includes(production));}
let listener,tabs=[{id:2,url:preview+'/'}],reads=0,opened=0,storage={},providerMode='valid';
const request={mode:'marks',examTerm:'first',context:{schoolCode:'999999999',year:'2083',className:'6',term:'First Term',section:'All'},columns:[{subject:'Nepali',label:'Participation(4)'}]};
const provider=async r=>{reads++;assert.equal(r.context.schoolCode,request.context.schoolCode);assert.equal(r.context.year,'2083');assert.equal(r.columns[0].label,'Participation(4)');assert.equal(Object.hasOwn(r,'credentials'),false);return {format:'SMSS-IEMIS-DIRECT-1',mode:r.mode,examTerm:r.examTerm,savedOnly:providerMode==='valid',grid:{context:r.context,columns:r.columns,rows:[['1','Synthetic','001','001','0']]}}};
const sandbox={URL,Date,setTimeout,clearTimeout,crypto:globalThis.crypto,location:{origin:preview},window:{__SMSS_IEMIS_READ_SAVED_V1__:provider},chrome:{
 runtime:{onMessage:{addListener:f=>listener=f},getManifest:()=>manifest},
 storage:{session:{get:async()=>storage,set:async v=>{storage=v}}},
 tabs:{query:async({url})=>{assert.equal(url,preview+'/*');return tabs},create:async()=>{opened++;return {id:3}},onRemoved:{addListener:()=>{}},update:async()=>{}},
 scripting:{executeScript:async({target,world,func,args})=>{assert.equal(target.tabId,2);assert.equal(world,'MAIN');assert.equal(args[0],preview);return [{result:await func(...args)}]}}
}};
vm.runInNewContext(bridge,sandbox,{filename:'V47-preview-bridge.js'});
const send=(message,url=iemis+'/result-processing/result-entry')=>new Promise(resolve=>{assert.equal(listener(message,{tab:{id:1},frameId:0,url},resolve),true);});
const direct={type:'smss-direct',version:'v47',request:{...request,credentials:'must not be forwarded'}};
const good=await send(direct);assert.equal(good.ok,true);assert.equal(good.data.savedOnly,true);assert.equal(reads,1);
for(const [msg,url] of [[{...direct,version:'v46'},iemis+'/'],[direct,old+'/'],[direct,production+'/'],[direct,'https://unrelated.invalid/'],[{...direct,request:{...request,context:{...request.context,schoolCode:'invalid'}}},iemis+'/']]){
 assert.equal((await send(msg,url)).ok,false);assert.equal(reads,1);
}
tabs=[{id:2,url:preview+'/'},{id:4,url:preview+'/'}];assert.equal((await send(direct)).ok,false);assert.equal(reads,1);
tabs=[{id:2,url:preview+'/'}];providerMode='invalid';assert.equal((await send(direct)).ok,false);assert.equal(reads,2);
sandbox.window={};assert.equal((await send(direct)).ok,false);assert.equal(reads,2);
sandbox.window={__SMSS_IEMIS_READ_SAVED_V1__:provider};sandbox.location.origin=production;assert.equal((await send(direct)).ok,false);assert.equal(reads,2);
assert.equal(opened,0);assert.deepEqual(storage,{});
console.log('PASS exact V47 preview connector scope, direct provider, version, wrong-origin, multi-tab, invalid response, missing provider, no real network and disabled Fill');


 // Use actual V47 report/transfer code and the exact archived extension planner.
 // The browser transport remains simulated, and all student data is synthetic.
 const {prepareConfiguredMarksReview}=await import('../configured-marks-review.mjs');
 const {savedReportDirectIemisGrid}=await import('../iemis-transfer-workbook.mjs');
 const transferContext=vm.createContext({});
 vm.runInContext(read('transfer.js'),transferContext,{filename:'exact-V1.7.0-transfer.js'});
 const T=transferContext.SmssIemisTransfer;
 sandbox.location.origin=preview;
 for(const [classNo,term,formTerm] of [['1','1st','First Term'],['5','final','Class 5 Final'],['6','1st','First Term'],['9','2nd','Second Term']]){
  const primary=Number(classNo)<=5,computer=classNo==='9',name=computer?'OPT.II COMPUTER SCIENCE (3031)':'Nepali';
  const students=[{id:'s1',schoolId:request.context.schoolCode,class:classNo,active:true,nameEnglish:'Synthetic Student',studentIemisId:'000123',symbolNo:'001',...(computer?{optionalSubject2:name}:{})}];
  const subjects=[{id:'sub1',schoolId:request.context.schoolCode,class:classNo,active:true,name}];
  const components=primary?[{key:'count',name:'No. of Learning Achievement',fullMarks:5},{key:'got',name:'Obtained Learning Achievement',fullMarks:20}]:[{key:'p',name:'Participation',fullMarks:4},{key:'pr',name:'Practical/Project',fullMarks:36},{key:'t',name:computer?'Second Term Examination':'First Term Examination',fullMarks:10}];
  const scores=primary?{count:5,got:0}:{p:0,pr:18,t:10};
  const bySubject=new Map([['sub1',{components,entries:[{studentId:'s1',isAbsent:false,values:scores,totalObtained:Object.values(scores).reduce((a,b)=>a+b,0)}]}]]);
  const grid=prepareConfiguredMarksReview({schoolId:request.context.schoolCode,classNo,term,students,subjects,bySubject}).iemisTransferGridFor();
  const original=JSON.stringify(grid);
  const columns=grid.columns.map(c=>({...c,label:computer?c.label.replace('Participation(4)','Participation(3)').replace('Practical/Project(36)','Practical/Project(41)').replace('Second Term Examination(10)','Second Term Examination(6)'):c.label}));
  const req={mode:classNo==='5'?'class5':'marks',examTerm:term==='final'?'final':term==='2nd'?'second':'first',context:{...grid.context,term:formTerm},columns};
  sandbox.window={__SMSS_IEMIS_READ_SAVED_V1__:async r=>savedReportDirectIemisGrid(r,grid)};
  const resp=await send({type:'smss-direct',version:'v47',request:req});
  assert.equal(resp.ok,true,resp.error);
  assert.equal(resp.data.savedOnly,true);
  const source=JSON.parse(JSON.stringify(resp.data.grid));
  const target={mode:req.mode,context:req.context,columns,rows:source.rows.map(row=>row.map((v,i)=>i<4?v:'')),cells:source.rows.map(row=>row.map((_,i)=>({value:i>=4&&T.componentKey(columns[i-4].label)==='absent'?false:'',readonly:i>=4&&T.componentKey(columns[i-4].label)==='full',max:i>=4?T.maximum(columns[i-4].label):null,step:'any',min:0})))};
  const plan=T.makePlan(source,target,false,{autoConvert:true});
  assert.equal(plan.students,1);
  assert.ok(plan.changes.some(c=>c.value===0));
  if(computer){
   const practical=plan.changes.find(c=>c.kind==='practical');
   assert.equal(practical.value,20.5);
   assert.equal(plan.changes.find(c=>c.kind==='term').value,6);
   assert.ok(plan.conversions.length>=2);
   assert.throws(()=>T.makePlan(source,target,false),/पूर्णाङ्क मिलेन/);
  }
  for(const wrong of [{...req,context:{...req.context,schoolCode:'999999998'}},{...req,context:{...req.context,year:'2082'}},{...req,context:{...req.context,section:'B'}}]){
   assert.equal((await send({type:'smss-direct',version:'v47',request:wrong})).ok,false);
  }
  assert.equal(JSON.stringify(grid),original,'Source marks and settings must not change');
  console.log('PASS derived V1.7.0 connector + actual V47 saved-report protocol + exact extension planner: class '+classNo+' '+term);
 }
 console.log('PASS all four real-code protocol roundtrips; synthetic records only, native Fill disabled');


 // Exercise actual V47 attendance reader through the derived bridge and exact
 // V1.7.0 planner. Calendar and consent are required; no database write API exists.
 const {attendanceModule}=await import('../iemis-direct-attendance.mjs');
 const sid=request.context.schoolCode,uid='synthetic-admin',classNo='9';
 const auth={currentUser:{uid}},actor={uid,schoolId:sid,role:'school_admin',active:true};
 const days=['2026-09-01','2026-09-02','2026-09-03'];
 const students=['s1','s2'].map((id,i)=>({id,schoolId:sid,class:classNo,active:true,nameEnglish:'Synthetic '+id,studentIemisId:'00010'+(i+1),symbolNo:'00'+(i+1),section:'A'}));
 const batch=(date,statuses)=>({id:date,schoolId:sid,className:classNo,date,academicYear:'2083',attendanceType:'daily',subject:null,students:statuses.map((status,i)=>({studentId:students[i].id,status})),totalStudents:2,presentCount:statuses.filter(x=>x==='present').length,absentCount:statuses.filter(x=>x==='absent').length,leaveCount:statuses.filter(x=>x==='leave').length});
 const records=[batch(days[0],['present','absent']),batch(days[1],['leave','absent']),...students.map((s,i)=>({id:days[2]+'_'+s.id,schoolId:sid,class:classNo,date:days[2],studentId:s.id,present:i===0}))];
 const school={id:sid,active:true};
 const docs=(value,path)=>({id:value.id,ref:{path},exists:()=>true,data:()=>value});
 let calendarPanel,approved=true,role='school_admin',readCount=0;
 const api={doc:(_, ...p)=>p.join('/'),collection:(_, ...p)=>p.join('/'),query:(path,...filters)=>({path,filters}),where:(k,op,v)=>[k,v],limit:n=>n,getDocFromServer:async path=>{assert.equal(path,'schools/'+sid);return docs(school,path)},getDocsFromServer:async({path,filters})=>{
   assert.ok(path.startsWith('schools/'+sid+'/'));readCount++;
   const data=path.endsWith('/students')?students:records;
   return {docs:data.filter(d=>filters.filter(Array.isArray).every(([k,v])=>d[k]===v)).map(d=>docs(d,path+'/'+d.id))};
 }};
 const workspace={auth,actor,db:{},api,schoolId:sid,sessionSeq:1,authSdk:{}},calendar=new Map();
 // Use the actual portal transfer library for the reader, not extension aliases.
 const reader=attendanceModule({version:'v47',T:globalThis.SmssIemisTransfer,getWorkspace:()=>workspace,verifySchoolSession:async()=>({schoolId:sid,uid,role}),enforceSchoolIdle:async()=>true,storage:{getItem:k=>calendar.get(k),setItem:(k,v)=>calendar.set(k,v)},showCalendar:p=>calendarPanel=p,authorizeTransfer:async()=>approved});
 const req={mode:'attendance',examTerm:'second',context:{schoolCode:sid,year:'2083',className:'Class 9',term:'Attendance / Term',section:'All'},columns:[{subject:'Attendance',label:'Present Days(20)'}]};
 sandbox.window={__SMSS_IEMIS_READ_SAVED_V1__:reader};
 const fetchAttendance=()=>send({type:'smss-direct',version:'v47',request:req});
 const before=JSON.stringify(records);
 assert.match((await fetchAttendance()).error,/Attendance Sync Calendar/);
 assert.equal(readCount,0);
 await calendarPanel.onSave([days]);
 approved=false;assert.match((await fetchAttendance()).error,/cancelled/);assert.equal(readCount,0);approved=true;
 const response=await fetchAttendance();assert.equal(response.ok,true,response.error);
 const data=JSON.parse(JSON.stringify(response.data.grid));
 assert.deepEqual(data.rows.map(row=>row[4]),[2,0]);
 const target={mode:'attendance',context:req.context,columns:req.columns,rows:data.rows.map(row=>row.map((v,i)=>i<4?v:'')),cells:data.rows.map(row=>row.map((_,i)=>({value:'',readonly:false,max:i===4?20:null,step:'1',min:0})))};
 const plan=T.makePlan(data,target,false,{autoConvert:true});
 assert.equal(plan.students,2);assert.deepEqual(Array.from(plan.changes,c=>c.value),[2,0]);
 const missing=records.pop();assert.match((await fetchAttendance()).error,/हाजिरी अपूर्ण/);records.push(missing);
 role='viewer';assert.match((await fetchAttendance()).error,/access changed/);role='school_admin';
 assert.equal(JSON.stringify(records),before);
 console.log('PASS exact V47 attendance provider and V1.7.0 planner: confirmed calendar, consent, present/absent/leave, zero, missing data and Viewer denial; no writes');
