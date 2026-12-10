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
// Native single-activity review uses the exact same saved-only and reviewed-plan gates.
export async function prepareWorkspaceReview({T,grid,selection,session,readSaved,guard=()=>{}}){
 guard();
 const owner=await session();guard();
 if(!same(owner,owner)||owner.id!==selection.sessionId||owner.schoolCode!==selection.schoolCode)throw Error('Admin session changed');
 const target=validateTarget(T,structuredClone(grid));
 if(selection.formFirst!==true&&T.classKey(target.context.className)!==selection.className)throw Error('Class mismatch');
 const scope=requestFor(target,selection.formFirst===true?undefined:selection.term);
 const result=await reviewCapturedMarks({T,grid,owner,session,readSaved,examTerm:scope.examTerm,replaceExisting:selection.overwrite===true,guard});
 guard();
 const packet=grid.loadVerified!==false&&result.changes.length?await prepareMobileFill({T,grid,owner,session,readSaved,review:result,overwrite:selection.overwrite===true,guard}):null;
 guard();
 return {result:{...result,loadVerified:grid.loadVerified!==false},handoff:packet?.handoff??null};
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
 const capture=btn('Read IEMIS Data'),fetch=btn('Read SMSS Data'),test=btn('Test Fill (Snapshot Only)'),clear=btn('Clear Review'),send=btn('Fill IEMIS');
 const cls=create('select'),term=create('select');
 const option=(select,value,label)=>{const o=create('option',label);o.value=value;select.append(o);};
 option(cls,'','Select Class');for(let n=1;n<=10;n++)option(cls,String(n),'Class '+n);
 option(term,'','Select Term');for(const [v,l] of [['first','First Term'],['second','Second Term'],['third','Third Term'],['final','Final Term']])option(term,v,l);
 const fields=create('div');fields.className='mobile-two';
 const field=(label,control)=>{const e=create('label',label);e.className='mobile-field';e.append(control);return e;};
 fields.append(field('Class',cls),field('Term',term));
 const workspace=btn('Open IEMIS Marks Workspace');workspace.hidden=true;
 const actions=create('div');actions.className='mobile-two';actions.append(workspace,capture,fetch,test,send,clear);
 const left=btn('← Left'),right=btn('Right →'),scroll=create('div');scroll.className='mobile-two';scroll.append(left,right);
 left.onclick=()=>output.scrollBy({left:-Math.max(120,output.clientWidth*.65),behavior:'smooth'});
 right.onclick=()=>output.scrollBy({left:Math.max(120,output.clientWidth*.65),behavior:'smooth'});
 send.disabled=true;send.title='Native QA Fill requires a supported app and explicit confirmation; Save is manual.';
 const status=create('p','कक्षा र Term छान्नुहोस्। IEMIS मा सोही कक्षा र Term छानी, विषय छानेपछि Prepare Read र आधिकारिक Load गर्नुहोस्।');status.setAttribute('role','status');
 const output=create('div');output.style.cssText='overflow:auto;max-height:50vh;max-width:100%;min-width:0;touch-action:pan-x pan-y;overscroll-behavior-x:contain;';
 output.className='mobile-results';output.tabIndex=0;output.setAttribute('aria-label','IEMIS and SMSS marks grid');
 section.append(create('h3','IEMIS Marks Workspace'),create('p','Class 1–10 · 2083. Read IEMIS → Read SMSS → Compare → Fill IEMIS. Official Save is manual. Native Fill is still a device-test feature.'),fields,consentLabel,replaceLabel,actions,status,scroll,output);root.append(section);
 let disposed=false,busy=false,generation=0,review=null,captured=null,nativeCapturePending=false,fillEnabled=false,workspaceEnabled=false,formFirst=false;
 const alive=()=>!disposed&&section.isConnected&&authorized()&&user()===ownerUser;
 const controls=()=>{workspace.disabled=busy||!workspaceEnabled||!consent.checked||(!formFirst&&(!cls.value||!term.value));cls.disabled=term.disabled=busy;capture.disabled=busy||!consent.checked||!cls.value||!term.value;fetch.disabled=busy||!captured||!consent.checked;test.disabled=busy||!review;clear.disabled=busy;consent.disabled=busy;replace.disabled=busy;send.disabled=busy||!fillEnabled||!review?.result.changes.length||!consent.checked;left.disabled=right.disabled=!captured;};
 const reset=()=>{generation++;review=null;captured=null;output.replaceChildren();controls();};
 const say=t=>{if(alive())status.textContent=String(t).slice(0,300);};
 const run=fn=>async()=>{if(!alive()||busy)return;busy=true;controls();try{await fn();}catch(e){reset();say(e.message||e);}finally{busy=false;if(alive())controls();}};
 const draw=(result,compared=true)=>{
  const table=create('table');table.style.cssText='width:max-content;min-width:100%;border-collapse:collapse;white-space:nowrap;';
  const head=table.createTHead().insertRow();for(const [i,t] of [...T.identity,...result.columns.map(c=>c.subject+' / '+c.label)].entries()){const th=create('th',t);th.style.cssText='white-space:nowrap;padding:8px;position:sticky;top:0;z-index:2;background:#e5f2ff;border:1px solid #cbd9e8;';if(i===0)th.style.cssText+='left:0;z-index:4;min-width:42px;';if(i===1)th.style.cssText+='left:42px;z-index:3;min-width:105px;max-width:105px;white-space:normal;';head.append(th);}
  const changed=new Set(result.changes.map(c=>c.row+':'+c.column));
  const columnsByIndex=new Map(result.columns.map((c,i)=>[c.index,i]));
  const body=table.createTBody();for(const [ri,row] of result.rows.entries()){
   const tr=body.insertRow();for(const [ci,v] of row.entries()){
    const cell=create('td');cell.style.cssText='padding:6px 8px;white-space:nowrap;border:1px solid #cbd9e8;';if(ci===0)cell.style.cssText+='position:sticky;left:0;z-index:1;background:#fff;min-width:42px;';if(ci===1)cell.style.cssText+='position:sticky;left:42px;z-index:1;background:#fff;min-width:105px;max-width:105px;white-space:normal;overflow-wrap:anywhere;';
    if(ci<4){cell.textContent=String(v??'');}
    else {
     const col=columnsByIndex.get(ci),saved=result.sourceValues[ri]?.[col],original=result.originalRows[ri]?.[ci];
     const proposed=changed.has(ri+':'+ci)||String(v??'')!==String(original??'');
     const value=create('strong',String(v??'—'));cell.append(value);
     if(proposed){cell.style.backgroundColor='#e5f2ff';value.style.color='#174d85';}
     const small=create('small',compared?'SMSS: '+String(saved??'—')+' · IEMIS: '+String(original??'—'):'IEMIS current');
     small.style.cssText='display:block;font-size:11px;color:#536c82;';cell.append(small);
    }
    tr.append(cell);
   }
  }
  const summary=create('p',(compared?result.matchedStudents+' matched • '+result.changes.length+' proposed cells':result.rows.length+' IEMIS students • '+result.columns.length+' columns')+' • Class '+result.context.className+' / '+result.context.term);
  const hint=create('p',compared?'Swipe left/right to see all subjects. Bold = proposed value; SMSS = saved source; IEMIS = current value. Blue cells will change; no automatic Save.':'IEMIS snapshot only. अब Read SMSS Data थिच्नुहोस्। Swipe वा Left/Right बाट सबै विषय हेर्नुहोस्।');
  hint.className='hint';
  output.replaceChildren(summary,hint,table);
  if(result.conversions.length){const audit=create('ul');for(const c of result.conversions)audit.append(create('li',result.rows[c.row][1]+' — '+c.subject+' '+c.component+': '+c.before+'/'+c.from+' → '+c.after+'/'+c.to));output.append(audit);}
 };
 workspace.onclick=run(async()=>{
  reset();if(!workspaceEnabled||!consent.checked)throw Error('Authorized workspace required');
  const owner=await session();if(!same(owner,owner)||!alive())throw Error('Verified Admin required');
  nativeCapturePending=true;
  try{await native.openMarksWorkspace({sessionId:owner.id,schoolCode:owner.schoolCode,year:owner.year,...(formFirst?{formFirst:true}:{className:cls.value,term:term.value}),overwrite:replace.checked});}
  finally{nativeCapturePending=false;}
  reset();say('Native workspace बन्द भयो। SMSS बाट Save गरिएको छैन।');
 });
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
  if(!same(owner,await session()))throw Error('Admin Login वा विद्यालय परिवर्तन भयो।');guard();
  const target=validateTarget(T,structuredClone(grid));
  if(target.context.schoolCode!==owner.schoolCode||target.context.year!==owner.year||T.classKey(target.context.className)!==cls.value)throw Error('छानिएको कक्षा वा विद्यालय IEMIS सँग मिलेन।');
  requestFor(target,term.value);registrationIds(target.rows,'IEMIS');
  captured={grid,owner,replaceExisting,examTerm:term.value};
  draw({context:target.context,columns:target.columns,rows:target.rows,originalRows:target.rows,sourceValues:[],changes:[],conversions:[]},false);
  say('IEMIS Read सफल। अब Read SMSS Data थिच्नुहोस्।');
 });
 fetch.onclick=run(async()=>{
  const previous=captured,version=generation;if(!previous)throw Error('पहिले Read IEMIS Data गर्नुहोस्।');
  const guard=()=>{if(!alive()||version!==generation||captured!==previous||!consent.checked)throw Error('Review परिवर्तन भयो।');};
  const result=await reviewCapturedMarks({T,...previous,session,readSaved,guard});guard();
  review={...previous,result};draw(result);
  say('SMSS Saved Marks Read र तुलना पूरा। सबै विषय जाँचेर Fill IEMIS थिच्नुहोस्। Save भएको छैन।');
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
 consent.onchange=replace.onchange=cls.onchange=term.onchange=()=>{reset();say('कक्षा, Term र अनुमति मिलाई पुनः Read IEMIS Data गर्नुहोस्।');};
 clear.onclick=()=>{reset();consent.checked=false;replace.checked=false;controls();say('स्थानीय Review हटाइयो।');};
 controls();
 if(typeof native.getWorkspaceCapability==='function'&&typeof native.openMarksWorkspace==='function')Promise.resolve().then(()=>native.getWorkspaceCapability()).then(r=>{if(alive()){workspaceEnabled=r?.enabled===true&&r?.qaOnly===true;workspace.hidden=!workspaceEnabled;formFirst=workspaceEnabled&&r.formFirst===true;if(formFirst){fields.hidden=true;capture.hidden=fetch.hidden=test.hidden=send.hidden=clear.hidden=scroll.hidden=true;section.querySelector('p').textContent='Open IEMIS once. Select Class, Term and Subjects on the official page. Load → Read IEMIS → Read SMSS → Fill. Official Save remains manual.';say('IEMIS कै पेजमा कक्षा र Term छान्नुहोस्। अनुमति स्वीकार गरी Workspace खोल्नुहोस्।');}controls();}}).catch(()=>{});
 if(canFill)Promise.resolve().then(()=>native.getFillCapability()).then(r=>{if(alive()){fillEnabled=r?.enabled===true&&r?.qaOnly===true;controls();}}).catch(()=>{});
 return ()=>{disposed=true;reset();d.removeEventListener('visibilitychange',onHide);env.removeEventListener?.('pagehide',reset);section.remove();};
}
