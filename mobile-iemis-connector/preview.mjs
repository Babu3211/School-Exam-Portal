// Mobile IEMIS Connector: shared, read-only preview engine for native hosts.
// No network, credential collection, persistence, or native form writes here.
import '../iemis-importer/transfer.js';
import {validateTarget} from '../iemis-inline-importer.js';
const T=globalThis.SmssIemisTransfer;
export const ORIGINS=Object.freeze({portal:'https://exam-portal-smss-95016--iemis-direct-v46-kxkg2wbo.web.app',iemis:'https://emis.cehrd.gov.np'});
const fail=message=>{throw Error(message);};
const terms=new Set(['first','second','third','final']);
const allowedClasses=new Set(['1','2','3','4','5','6','7','8','9','10']);
const equal=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const normalized=c=>T.normalizeContext(c);
const primitive=v=>v===null||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v)||typeof v==='string'&&v.length<=500;
export function registrationIds(rows,label){
 const ids=new Set();
 for(const row of rows){
  const id=T.clean(row[2]);
  if(!id||ids.has(id))fail(label+' मा IEMIS विद्यार्थी नम्बर खाली वा दोहोरिएको छ।');
  ids.add(id);
 }
 return ids;
}
export function formKind(grid){
 const klass=T.classKey(grid.context.className);
 if(!allowedClasses.has(klass))fail('कक्षा १–१० मात्र।');
 if(grid.mode==='attendance')return 'attendance';
 if(grid.mode==='class5'&&klass!=='5')fail('विशेष फाराम कक्षा ५ का लागि मात्र हो।');
 if(grid.mode!=='marks'&&grid.mode!=='class5')fail('असमर्थित IEMIS फाराम।');
 return Number(klass)<=5?'assessment':'marks';
}
export function requestFor(grid,selectedTerm,selection){
 const c=grid.context,mode=grid.mode,kind=formKind(grid);
 if(selection&&(String(selection.className)!==T.classKey(c.className)||selection.kind!==kind))fail('छानिएको कक्षा वा फाराम खुलेको IEMIS सँग मिलेन।');
 const components=new Set(grid.columns.map(col=>T.componentKey(col.label)));
 if(kind==='assessment'&&[...components].some(k=>!['absent','count','full','obtained'].includes(k)))fail('कक्षा १–५ को मूल्याङ्कन component मिलेन।');
 if(kind==='marks'&&[...components].some(k=>!['absent','participation','practical','term','theory'].includes(k)))fail('कक्षा ६–१० को अङ्क component मिलेन।');
 const examTerm=mode==='class5'?'final':mode==='attendance'?(c.nativeExamTerm||selectedTerm):T.termKey(c.term);
 if(!terms.has(examTerm)||mode==='class5'&&T.classKey(c.className)!=='5'||selectedTerm&&selectedTerm!==examTerm)fail('IEMIS Term र कक्षा मिलेन।');
 return {mode,examTerm,context:Object.fromEntries(['schoolCode','year','className','term','section'].map(k=>[k,c[k]])),columns:grid.columns.map(({subject,label})=>({subject,label}))};
}
export function sourceGrid(reply,request,targetIds){
 const g=reply?.grid;
 if(reply?.format!=='SMSS-IEMIS-DIRECT-1'||reply.savedOnly!==true||reply.mode!==request.mode||reply.examTerm!==request.examTerm||!g?.context||!equal(normalized(g.context),normalized(request.context))||!Array.isArray(g.columns)||!g.columns.length||g.columns.length>150||!Array.isArray(g.rows)||!g.rows.length||g.rows.length>5000)fail('प्रमाणित Saved SMSS डेटा आवश्यक छ।');
 if(g.columns.some((c,i)=>!c||c.index!==i+4||typeof c.subject!=='string'||!c.subject.trim()||typeof c.label!=='string'||!c.label.trim()||c.subject.length>200||c.label.length>200)||g.rows.some(r=>!Array.isArray(r)||r.length!==g.columns.length+4||!r.every(primitive)||!T.clean(r[1])))fail('SMSS डेटा संरचना मिलेन।');
 const ids=registrationIds(g.rows,'SMSS');
 if([...ids].some(id=>!targetIds.has(id)))fail('SMSS विद्यार्थी नम्बर खुलेको IEMIS फाराममा भेटिएन।');
 return structuredClone(g);
}
/**
 * Trusted native host must implement these read-only operations. Each response
 * must be tied to the actual top-level origin; do not trust page-supplied origin
 * or expose a native bridge to arbitrary pages. Session identifies the active
 * verified SMSS Admin login AND the selected IEMIS school/session.
 */
export function createMobileConnector(host){
 for(const name of ['session','verifyScope','readIemis','readSaved'])if(typeof host?.[name]!=='function')fail('Mobile host missing '+name);
 let reviewed=null,busy=false,generation=0;
 const clear=()=>{generation++;reviewed=null;};
 async function collect({examTerm,replaceExisting=false,selection=null}={},version){
  const session=await host.session();
  if(!session?.id||session.admin!==true||session.active!==true||!session.schoolCode)fail('सक्रिय Admin Login आवश्यक छ।');
  const guard=async()=>{
   const now=await host.session();
   if(version!==generation||!now||now.id!==session.id||now.schoolCode!==session.schoolCode||now.admin!==true||now.active!==true)fail('Login वा विद्यालय परिवर्तन भयो।');
  };
  const native=await host.readIemis();
  await guard();
  if(native?.origin!==ORIGINS.iemis)fail('आधिकारिक IEMIS origin मिलेन।');
  const target=validateTarget(T,structuredClone(native.grid));
  if(target.context.schoolCode!==session.schoolCode)fail('विद्यालयको IEMIS नम्बर मिलेन।');
  const targetIds=registrationIds(target.rows,'IEMIS');
  const request=requestFor(target,examTerm,selection);
  if(await host.verifyScope(request.context)!==true)fail('विद्यालय र वर्ष प्रमाणित भएन।');
  await guard();
  const response=await host.readSaved(request);
  await guard();
  if(response?.origin!==ORIGINS.portal)fail('SMSS Preview origin मिलेन।');
  const source=sourceGrid(response.data,request,targetIds);
  const plan=T.makePlan(source,target,replaceExisting===true,{autoConvert:'labeled',allowUnchanged:true});
  await guard();
  return {sessionId:session.id,schoolCode:session.schoolCode,request,target,source,plan,selection:selection?{className:String(selection.className),kind:selection.kind}:null,replaceExisting:replaceExisting===true};
 }
 function result(d){
  const rows=d.target.rows.map(row=>[...row]);
  for(const c of d.plan.changes){
   rows[c.row][c.column]=c.value;
   if(c.kind==='count'){
    const full=d.target.columns.find(x=>T.subjectKey(x.subject)===T.subjectKey(c.subject)&&T.componentKey(x.label)==='full');
    if(full&&!d.target.cells[c.row][full.index].unavailable)rows[c.row][full.index]=c.value*4;
   }
  }
  return structuredClone({mode:d.request.mode,kind:formKind(d.target),context:d.request.context,examTerm:d.request.examTerm,matchedStudents:d.plan.students,targetStudents:d.target.rows.length,unmatchedTargetStudents:d.target.rows.length-d.plan.students,changes:d.plan.changes,conversions:d.plan.conversions,columns:d.target.columns,rows,readOnly:true,canWrite:false});
 }
 async function exclusive(fn){if(busy)fail('एउटा परीक्षण चलिरहेको छ।');busy=true;try{return await fn();}finally{busy=false;}}
 return Object.freeze({
  clear,
  preview:options=>exclusive(async()=>{clear();const version=generation;try{reviewed=await collect(options,version);return result(reviewed);}catch(e){clear();throw e;}}),
  rehearse:()=>exclusive(async()=>{
   if(!reviewed)fail('पहिले Preview गर्नुहोस्।');
   const previous=reviewed,version=generation;
   reviewed=null;
   try{
    const fresh=await collect({examTerm:previous.request.examTerm,replaceExisting:previous.replaceExisting,selection:previous.selection},version);
    if(!equal(previous,fresh))fail('SMSS वा IEMIS डेटा फेरियो। पुनः Preview गर्नुहोस्।');
    return {...result(fresh),rehearsal:true};
   }finally{clear();}
  })
 });
}
