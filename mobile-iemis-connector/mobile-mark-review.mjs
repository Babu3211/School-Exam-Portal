import {readFileSync} from 'node:fs';
import {mobileAssessmentPlan} from './mobile-assessment-plan.mjs';
// Class/subject-aware native read with bounded, privacy-safe diagnostics.
// Read-only comparison is allowed when a valid source cannot produce a safe Fill plan.
export function mobileReviewError(error){
 const m=String(error?.message||error||'');
 if(/Incomplete saved marks|सुरक्षित परीक्षा|no saved marks/i.test(m))return 'M01';
 if(/catalog|विषय.*भेटिएन|Selected subject is not loaded|scope mismatch/i.test(m))return 'M02';
 if(/Admin|Login|session changed|School\/Academic Year/i.test(m))return 'M03';
 if(/विद्यार्थी|student|registration|symbol|roster|identity/i.test(m))return 'M04';
 if(/learning achievement|पूर्णाङ्क|full marks|saved score|assessment संरचना|गणना गरिएको/i.test(m))return 'M05';
 if(/Replace Existing Values|पहिल्यै अंक/i.test(m))return 'M06';
 if(/permission.denied|permission|insufficient permissions/i.test(m))return 'M07';
 if(/page limit|network|unavailable|fetch|module|import/i.test(m))return 'M08';
 if(/form|scope|context|Term|वर्ष|कक्षा|heading|component/i.test(m))return 'M09';
 return 'M10';
}
export async function readMobileMarkReview({T,grid,selection,session,readSaved,guard=()=>{},prepareWorkspaceReview,validateTarget,requestFor,registrationIds,sourceGrid,reuseReviewRead=false}){
 const baseT=T;T={...baseT,makePlan:(source,target,overwrite,options)=>mobileAssessmentPlan(baseT,source,target,overwrite,options)};
 const check=async()=>{guard();const s=await session();guard();if(!s||s.id!==selection.sessionId||s.schoolCode!==selection.schoolCode||s.year!=='2083'||s.admin!==true||s.active!==true)throw Error('Admin session changed');return s;};
 try{
  const owner=await check(),target=validateTarget(T,structuredClone(grid));
  if(target.mode!=='marks'||target.context.schoolCode!==owner.schoolCode||target.context.year!==owner.year||selection.formFirst!==true&&T.classKey(target.context.className)!==selection.className)throw Error('Form scope changed');
  const request=requestFor(target,selection.formFirst===true?undefined:selection.term),ids=registrationIds(target.rows,'IEMIS');
  let saved=null,sourcePending=false,cachedReply=null;
  const read=async r=>{sourcePending=true;if(JSON.stringify(r)!==JSON.stringify(request))throw Error('Source scope changed');const reply=reuseReviewRead&&cachedReply?structuredClone(cachedReply):await readSaved(r);await check();const g=sourceGrid(reply,request,ids);
   const names=new Map(target.rows.map(row=>[T.clean(row[2]),T.key(row[1])]));
   if(g.rows.some(row=>names.get(T.clean(row[2]))!==T.key(row[1])))throw Error('Student identity mismatch');
   const targetKeys=new Set(target.columns.map(c=>T.columnKey(c.subject,c.label)));
   if(new Set(g.columns.map(c=>T.columnKey(c.subject,c.label))).size!==g.columns.length||g.columns.some(c=>!targetKeys.has(T.columnKey(c.subject,c.label))))throw Error('Source scope mismatch');
   if(saved&&JSON.stringify(saved)!==JSON.stringify(g))throw Error('Saved marks changed');
   saved=g;cachedReply=structuredClone(reply);sourcePending=false;return reply;
  };
  try{const packet=await prepareWorkspaceReview({T,grid,selection,session,readSaved:read,guard});await check();return packet;}
  catch(e){
   await check();
   // Never use a snapshot if a later provider/session/identity check failed.
   const code=mobileReviewError(e);
   if(sourcePending||!saved||!['M05','M06','M09','M10'].includes(code))return {readError:code};
   const byId=new Map(saved.rows.map(r=>[T.clean(r[2]),r])),byColumn=new Map(saved.columns.map(c=>[T.columnKey(c.subject,c.label),c.index]));
   const sourceValues=target.rows.map(row=>target.columns.map(c=>{const r=byId.get(T.clean(row[2])),i=byColumn.get(T.columnKey(c.subject,c.label));return r&&i!==undefined?r[i]??null:null;}));
   return {result:{mode:'marks',context:target.context,columns:target.columns,rows:target.rows,originalRows:target.rows,sourceValues,changes:[],conversions:[],matchedStudents:saved.rows.length,loadVerified:grid.loadVerified===true,canWrite:false},handoff:null,reviewError:code};
  }
 }catch(e){return {readError:mobileReviewError(e)};}
}
// Package the exact reviewed pure functions, not browser UI or remote modules.
export function buildMobileMarkReviewSource(){
 const read=p=>readFileSync(new URL(p,import.meta.url),'utf8');
 const before=(s,marker)=>{const i=s.indexOf(marker);if(i<0)throw Error('Pinned review boundary changed');return s.slice(0,i);};
 const clean=s=>s.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'');
 const validate=clean(before(read('../iemis-inline-importer.js'),'// The context and both header rows'));
 const preview=clean(before(read('./preview.mjs'),'/**\n * Trusted native host'));
 const hash=clean(read('./fill-handoff.mjs'));
 const fill=clean(read('./mobile-fill-handoff.mjs'));
 const capture=clean(before(read('./capture-review.mjs'),'export function mountNativeCaptureReview'));
 return `(async function(options){
  const mobileReviewError=${mobileReviewError.toString()};
  const mobileAssessmentPlan=${mobileAssessmentPlan.toString()};
  if(typeof globalThis.__SMSS_IEMIS_READ_SAVED_V1__!=='function'||typeof globalThis.__SMSS_IEMIS_MOBILE_SESSION_V1__!=='function'||!globalThis.SmssIemisTransfer)return {readError:'M82'};
  const structuredClone=typeof globalThis.structuredClone==='function'?v=>globalThis.structuredClone(v):v=>JSON.parse(JSON.stringify(v));
  try{
   const validateTarget=(()=>{${validate};return validateTarget;})();
   const {registrationIds,requestFor,sourceGrid}=(()=>{${preview};return {registrationIds,requestFor,sourceGrid};})();
   const {fillDigest,fillSource,fillTarget,fillChanges,validateHandoff}=(()=>{${hash};return {fillDigest,fillSource,fillTarget,fillChanges,validateHandoff};})();
   const prepareMobileFill=(()=>{${fill};return prepareMobileFill;})();
   const prepareWorkspaceReview=(()=>{${capture};return prepareWorkspaceReview;})();
   const result=await (${readMobileMarkReview.toString()})({...options,T:globalThis.SmssIemisTransfer,prepareWorkspaceReview,validateTarget,requestFor,registrationIds,sourceGrid,reuseReviewRead:true});
   if(result.readError==='M08')result.readError='M86';return result;
  }catch(e){return {readError:mobileReviewError(e)};}
 })`;
}
