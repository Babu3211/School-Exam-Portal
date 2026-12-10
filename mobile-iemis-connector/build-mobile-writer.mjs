// Mobile native Fill candidate; never submits the IEMIS form. No browser-global bridge.
// This bundle is for an authorized native host only; not yet wired to a live UI.
import {readFileSync} from 'node:fs';
import {buildReaderSource} from './build-reader.mjs';
import {mobileAssessmentPlan} from './mobile-assessment-plan.mjs';
const load=name=>readFileSync(new URL(name,import.meta.url),'utf8');
export function buildMobileWriterSource(){
 const reader=buildReaderSource();
 const ending=' return data;\n })';
 if(!reader.endsWith(ending))throw Error('Pinned reader boundary changed');
 const parser=reader.slice(0,-ending.length)+' return {data,raw:g,transfer};\n })';
 const helpers=load('./fill-handoff.mjs').replace(/export /g,'');
 const core=load('./native-fill-candidate.js');
 return `(async function(observation,packet,isCurrent){
 'use strict';
 isCurrent=typeof isCurrent==='function'?isCurrent:()=>true;
 ${helpers}
 ${core}
 const mobileAssessmentPlan=${mobileAssessmentPlan.toString()};
 const parse=${parser};
 const h=validateHandoff(packet?.handoff);
 if(!isCurrent()||packet?.confirmed!==true||!packet.source||h.request.mode!=='marks')throw Error('Explicit reviewed Fill required');
 const read=()=>parse(observation);
 const before=read();
 if(before.data.mode!=='marks'||JSON.stringify(fillTarget(before.data).context)!==JSON.stringify(h.request.context)||JSON.stringify(before.data.columns)!==JSON.stringify(h.request.columns))throw Error('IEMIS form scope changed');
 const source=structuredClone(packet.source);
 if(await fillDigest(fillSource(source))!==h.sourceHash||await fillDigest(fillTarget(before.data))!==h.targetHash)throw Error('Reviewed source or target changed');
 const makePlan=(s,g,overwrite)=>mobileAssessmentPlan(before.transfer,s,g,overwrite,{autoConvert:'labeled',allowUnchanged:true});
 const reviewed=makePlan(source,before.raw,h.overwrite);
 if(!reviewed.changes.length||await fillDigest(fillChanges(reviewed))!==h.planHash)throw Error('Reviewed plan changed');
 const fingerprint=g=>JSON.stringify(fillTarget(g));
 const stamp=fingerprint(before.raw);
 const readForm=()=>read().raw;
 const setValue=(el,v)=>{
  // Checkbox activation must produce the site's normal click/input/change
  // sequence, including controlled-framework handlers. Never click Save.
  if(el.type==='checkbox'){
   if(typeof v!=='boolean')throw Error('Native checkbox input type mismatch');
   if(el.checked!==v)el.click();
   return;
  }
  const proto=Object.getPrototypeOf(el),key='value';
  const setter=Object.getOwnPropertyDescriptor(proto,key)?.set;
  if(!setter)throw Error('Native input setter missing');
  setter.call(el,el.type==='checkbox'?v:String(v));
  el.dispatchEvent(new Event('input',{bubbles:true}));
  el.dispatchEvent(new Event('change',{bubbles:true}));
 };
 const result=await applyReviewedNativeMarks({readForm,fingerprint,makePlan,source,reviewed,stamp,overwrite:h.overwrite,setValue,assessmentComponents:before.transfer.componentKey,assessmentSubjectKey:before.transfer.subjectKey,frame:()=>new Promise(r=>requestAnimationFrame(r)),stillCurrent:()=>isCurrent()&&location.origin==='https://emis.cehrd.gov.np'&&window.top===window&&observation.route===location.pathname+location.search+location.hash&&!document.querySelector('input[type=password]')});
 return {...result,filled:true,saved:false};
 })`;
}
