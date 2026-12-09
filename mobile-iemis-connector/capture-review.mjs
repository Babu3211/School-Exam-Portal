// Explicit native snapshot review. A returned grid is not an active IEMIS
// session. No cross-origin web access, remote write, persistence, or Save.
import {validateTarget} from '../iemis-inline-importer.js';
import {prepareMobileFill} from './mobile-fill-handoff.mjs';
import {registrationIds,requestFor,sourceGrid} from './preview.mjs';
import {PREVIEW_ORIGIN,mobileCapability} from './portal-entry.mjs?v=1';
const same=(a,b)=>a?.id&&a.id===b?.id&&a.schoolCode===b.schoolCode&&a.year===b.year&&a.admin===true&&b.admin===true&&a.active===true&&b.active===true&&a.year==='2083';
export async function reviewCapturedForm({T,grid,session,owner,readSaved,examTerm,replaceExisting=false,guard=()=>{}}){
 guard();
 if(!same(owner,await session()))throw Error('Admin Login वा विद्यालय परिवर्तन भयो।');
 guard();
 if(!['marks','attendance','class5'].includes(grid?.mode)||new TextEncoder().encode(JSON.stringify(grid)).length>240000)throw Error('Supported form snapshot required');
 const target=validateTarget(T,structuredClone(grid));
 if(target.context.schoolCode!==owner.schoolCode||target.context.year!==owner.year)throw Error('विद्यालय वा वर्ष मिलेन।');
 const ids=registrationIds(target.rows,'IEMIS');
 const request=requestFor(target,examTerm);
 const reply=await readSaved(request);
 guard();
 if(!same(owner,await session()))throw Error('Admin Login वा विद्यालय परिवर्तन भयो।');
 guard();
 const source=sourceGrid(reply,request,ids);
 const plan=T.makePlan(source,target,replaceExisting===true,{autoConvert:'labeled',allowUnchanged:true});
 const rows=target.rows.map(r=>[...r]);
 for(const change of plan.changes){
  rows[change.row][change.column]=change.value;
  if(change.kind==='count'){
   const full=target.columns.find(c=>T.subjectKey(c.subject)===T.subjectKey(change.subject)&&T.componentKey(c.label)==='full');
   if(full&&!target.cells[change.row][full.index].unavailable)rows[change.row][full.index]=change.value*4;
  }
 }
 const byId=new Map(source.rows.map(row=>[T.clean(row[2]),row]));
 const columnKey=c=>T.subjectKey(c.subject)+'|'+T.componentKey(c.label);
 const byColumn=new Map(source.columns.map(c=>[columnKey(c),c.index]));
 const sourceValues=target.rows.map(row=>target.columns.map(c=>{
  const saved=byId.get(T.clean(row[2])),index=byColumn.get(columnKey(c));
  return saved&&index!==undefined?saved[index]??null:null;
 }));
 return {mode:target.mode,examTerm:request.examTerm,context:target.context,columns:target.columns,rows,originalRows:target.rows,sourceValues,changes:plan.changes,conversions:plan.conversions,matchedStudents:plan.students,snapshotOnly:true,canWrite:false};
}
// Keep the live pilot marks-only until special-form Load controls have
// been verified on an authorized device. The shared review is testable now.
export async function reviewCapturedMarks(options){
 if(options.grid?.mode!=='marks')throw Error('Marks form snapshot required');
 return reviewCapturedForm(options);
}
export function mountNativeCaptureReview(root,{T,authorized,user,session,readSaved,env=root?.ownerDocument?.defaultView}){
 const native=env?.Capacitor?.Plugins?.SmssIemisBrowser;
 if(!root||!authorized()||env?.location?.origin!==PREVIEW_ORIGIN||mobileCapability(env).kind!=='native-browser'||typeof native?.capture!=='function')return ()=>{};
 const canFill=typeof native.fillReviewedMarks==='function'&&native.getFillCapability&&typeof native.getFillCapability==='function';
 const d=root.ownerDocument,ownerUser=user(),create=(tag,text='')=>{const e=d.createElement(tag);e.textContent=text;return e;};
 const section=create('section');section.className='panel';section.style.cssText='max-width:100%;min-width:0;overflow-wrap:anywhere;';
 section.setAttribute('aria-label','Native Marks Review Pilot');
 const consent=create('input');consent.type='checkbox';
 const consentLabel=create('label',' I am authorized to review and, on a supported test app, fill this school’s IEMIS marks.');consentLabel.prepend(consent);
 const replace=create('input');replace.type='checkbox';const replaceLabel=create('label',' Allow replacing existing marks in the reviewed Fill');replaceLabel.prepend(replace);
 const btn=t=>{const b=create('button',t);b.type='button';b.className='btn';b.style.minHeight='44px';return b;};
 const capture=btn('Read IEMIS Marks & Fetch SMSS'),test=btn('Test Fill (Snapshot Only)'),clear=btn('Clear Review'),send=btn('Fill IEMIS');
 send.disabled=true;send.title='Native QA Fill requires a supported app and explicit confirmation; Save is manual.';
 const status=create('p','Login manually in IEMIS, open Marks, Prepare Read, press the official Load and review.');status.setAttribute('role','status');
 const output=create('div');output.style.cssText='overflow:auto;max-height:50vh;max-width:100%;min-width:0;touch-action:pan-x pan-y;overscroll-behavior-x:contain;';
 section.append(create('h3','Native Marks Review — Pilot'),create('p','Class 1–10 Marks review. Native QA app may offer Send after review; official Login and fresh Load required. Attendance and separate Class 5 Final native Fill remain disabled. Save is manual.'),consentLabel,replaceLabel,capture,test,clear,send,status,output);root.append(section);
 let disposed=false,busy=false,generation=0,review=null,nativeCapturePending=false,fillEnabled=false;
 const alive=()=>!disposed&&section.isConnected&&authorized()&&user()===ownerUser;
 const controls=()=>{capture.disabled=busy||!consent.checked;test.disabled=busy||!review;clear.disabled=busy;consent.disabled=busy;replace.disabled=busy;send.disabled=busy||!fillEnabled||!review?.result.changes.length||!consent.checked;};
 const reset=()=>{generation++;review=null;output.replaceChildren();controls();};
 const say=t=>{if(alive())status.textContent=String(t).slice(0,300);};
 const run=fn=>async()=>{if(!alive()||busy)return;busy=true;controls();try{await fn();}catch(e){reset();say(e.message||e);}finally{busy=false;if(alive())controls();}};
 const draw=result=>{
  const table=create('table');table.style.cssText='width:max-content;min-width:100%;border-collapse:collapse;white-space:nowrap;';
  const head=table.createTHead().insertRow();for(const t of [...T.identity,...result.columns.map(c=>c.subject+' / '+c.label)]){const th=create('th',t);th.style.cssText='white-space:nowrap;padding:8px;';head.append(th);}
  const changed=new Set(result.changes.map(c=>c.row+':'+c.column));
  const columnsByIndex=new Map(result.columns.map((c,i)=>[c.index,i]));
  const body=table.createTBody();for(const [ri,row] of result.rows.entries()){
   const tr=body.insertRow();for(const [ci,v] of row.entries()){
    const cell=create('td');cell.style.cssText='padding:6px 8px;white-space:nowrap;';
    if(ci<4){cell.textContent=String(v??'');}
    else {
     const col=columnsByIndex.get(ci),saved=result.sourceValues[ri]?.[col],original=result.originalRows[ri]?.[ci];
     const proposed=changed.has(ri+':'+ci)||String(v??'')!==String(original??'');
     const value=create('strong',String(v??'—'));cell.append(value);
     if(proposed){cell.style.backgroundColor='#e5f2ff';value.style.color='#174d85';}
     const small=create('small','SMSS: '+String(saved??'—')+' · IEMIS: '+String(original??'—'));
     small.style.cssText='display:block;font-size:11px;color:#536c82;';cell.append(small);
    }
    tr.append(cell);
   }
  }
  const summary=create('p',result.matchedStudents+' matched • '+result.changes.length+' proposed cells • '+result.context.className+' / '+result.context.term);
  const hint=create('p','Swipe left/right to see all subjects. Bold = proposed value; SMSS = saved source; IEMIS = current value. Blue cells will change; no automatic Save.');
  hint.className='hint';
  output.replaceChildren(summary,hint,table);
  if(result.conversions.length){const audit=create('ul');for(const c of result.conversions)audit.append(create('li',result.rows[c.row][1]+' — '+c.subject+' '+c.component+': '+c.before+'/'+c.from+' → '+c.after+'/'+c.to));output.append(audit);}
 };
 capture.onclick=run(async()=>{
  reset();if(!consent.checked)throw Error('Authorized review confirmation required');
  const version=generation,guard=()=>{if(!alive()||version!==generation)throw Error('Login वा Review परिवर्तन भयो।');};
  const owner=await session();guard();
  if(!same(owner,owner)||!/^\d{5,20}$/.test(owner.schoolCode))throw Error('Verified Admin required');
  // The expected native activity can hide the portal. Once its result
  // returns, backgrounding must invalidate all subsequent async work.
  let reply;nativeCapturePending=true;
  try{reply=await native.capture({schoolCode:owner.schoolCode,year:owner.year});}
  finally{nativeCapturePending=false;}
  guard();
  if(reply?.snapshotOnly!==true)throw Error('Native snapshot required');
  const grid=structuredClone(reply.grid),replaceExisting=replace.checked;
  const result=await reviewCapturedMarks({T,grid,session,owner,readSaved,replaceExisting,guard});guard();
  review={grid,owner,replaceExisting,result};draw(result);
  say('IEMIS Form Read र Saved SMSS Marks Fetch पूरा। सबै विषय Review गरी Fill IEMIS थिच्नुहोस्। Save भएको छैन।');
 });
 test.onclick=run(async()=>{
  const previous=review,version=generation;if(!previous)throw Error('पहिले Preview गर्नुहोस्।');
  const guard=()=>{if(!alive()||version!==generation||review!==previous)throw Error('Review परिवर्तन भयो।');};
  const result=await reviewCapturedMarks({T,...previous,session,readSaved,guard});guard();
  if(JSON.stringify(result)!==JSON.stringify(previous.result))throw Error('SMSS अङ्क फेरियो। पुनः Capture गर्नुहोस्।');
  draw(result);say('Snapshot-only Test Fill सफल। ताजा IEMIS form वा Save प्रमाणित भएको छैन।');
 });
 send.onclick=run(async()=>{
  const previous=review,version=generation;if(!fillEnabled||!previous||!consent.checked)throw Error('Reviewed authorized native Fill required');
  const guard=()=>{if(!alive()||version!==generation||review!==previous||!consent.checked)throw Error('Review परिवर्तन भयो।');};
  const packet=await prepareMobileFill({T,grid:previous.grid,owner:previous.owner,session,readSaved,review:previous.result,overwrite:previous.replaceExisting,guard});guard();
  let result;nativeCapturePending=true;
  try{result=await native.fillReviewedMarks({handoff:packet.handoff,sessionId:previous.owner.id});}finally{nativeCapturePending=false;}
  guard();reset();if(result?.filled!==true||result.saved!==false)throw Error('Fill not verified; reload IEMIS before trying again');
  say('Native Fill reported complete. Save SMSS बाट गरिएको छैन; आधिकारिक IEMIS फाराममा समीक्षा गर्नुहोस्।');
 });
 const onHide=()=>{if(d.hidden&&!nativeCapturePending){reset();say('Preview हटाइयो। पुनः Capture गर्नुहोस्।');}};
 d.addEventListener('visibilitychange',onHide);env.addEventListener?.('pagehide',reset);
 consent.onchange=replace.onchange=()=>{reset();say('पुनः Capture गर्नुहोस्।');};
 clear.onclick=()=>{reset();consent.checked=false;replace.checked=false;controls();say('स्थानीय Review हटाइयो।');};
 controls();
 if(canFill)Promise.resolve().then(()=>native.getFillCapability()).then(r=>{if(alive()){fillEnabled=r?.enabled===true&&r?.qaOnly===true;controls();}}).catch(()=>{});
 return ()=>{disposed=true;reset();d.removeEventListener('visibilitychange',onHide);env.removeEventListener?.('pagehide',reset);section.remove();};
}
