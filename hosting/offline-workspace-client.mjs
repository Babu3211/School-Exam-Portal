// Opt-in invented-data UI. No account creation, alternate login or generic writes.
import {openExperimentalOfflineDevice,createOfflineDeviceTransport} from './offline-device-client.mjs';
import {openExperimentalDraftVault} from './offline-draft-vault.mjs';
import {createExperimentalAttendanceSync,createOfflineAttendanceTransport} from './offline-attendance-sync.mjs';
import {checkedScope} from './offline-replay-contract.mjs';
const HINT='smss-v47-offline-pilot-owner-v1';
const own=(a,b)=>a?.uid===b?.uid&&a?.schoolId===b?.schoolId;
const online=()=>navigator.onLine!==false;
const classes=['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))];
const dateToday=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Kathmandu',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
async function originalSession(){
 if(!online())return null;
 const original=await import(new URL('../school-firebase-client.mjs',import.meta.url).href);
 const {auth,authSdk,db,api}=await original.connectSchoolFirebase();
 if(!await original.enforceSchoolIdle(auth,authSdk)||!auth.currentUser)return null;
 const user=auth.currentUser,schoolId=sessionStorage.getItem('smss-v47-dashboard-school')||original.trustedSchoolHint();
 if(!schoolId)return null;
 const read=async path=>{const snap=await api.getDocFromServer(api.doc(db,path));return snap.exists()?snap.data():null;};
 if(!/^\d{5,20}$/.test(schoolId))return null;
 const [school,member]=await Promise.all([read('schools/'+schoolId),read('schools/'+schoolId+'/members/'+user.uid)]);
 if(school?.id!==schoolId||school.active!==true||member?.schoolId!==schoolId||member.uid!==user.uid||member.active!==true||!['school_admin','teacher'].includes(member.role))return null;
 const token=await user.getIdToken();
 if(auth.currentUser?.uid!==user.uid)return null;
 return {schoolId,uid:user.uid,token};
}
export function mountOfflineWorkspace({getSession=originalSession,serverPublicKey=document.querySelector('meta[name="smss-offline-key"]')?.content}={}){
 const el=id=>document.getElementById(id),msg=text=>el('message').textContent=text;
 const buttonIds=['unlock','renew','lock','prepare','save','sync'];
 let scope=null,device=null,vault=null,sync=null,view=null,basis=null,busy=false,generation=0;
 let draftRender=0;
 let hint=null;
 try{hint=checkedScope(JSON.parse(localStorage.getItem(HINT)));}catch{}
 const dt=createOfflineDeviceTransport(),transport=createOfflineAttendanceTransport({allowClassAttendance:true});
 for(const c of classes){const option=document.createElement('option');option.value=c;option.textContent=c;el('classId').append(option);}
 el('date').value=dateToday();
 const connection=()=>{el('network').textContent=online()?'Online':'Offline — local drafts only';};
 const enabled=()=>{for(const id of buttonIds)el(id).disabled=busy;el('renew').disabled||=!online();el('prepare').disabled||=!online()||!view;el('sync').disabled||=!online();el('save').disabled||=!basis;};
 function clearAttendance(){basis=null;el('attendance').hidden=true;el('roster').replaceChildren();el('review').checked=false;}
 function locked(message='Workspace locked. Unlock with your separate passphrase.'){
  generation++;draftRender++;sync?.stop();device?.lock();vault?.lock();scope=device=vault=sync=view=null;
  clearAttendance();el('drafts').replaceChildren();el('workspaceControls').hidden=el('draftSection').hidden=true;
  el('phrase').value='';el('access').hidden=false;el('consentBox').hidden=!!hint;el('consent').checked=false;
  el('phrase').hidden=false;el('phrase').previousElementSibling.hidden=false;el('unlock').hidden=false;
  el('accessTitle').textContent=hint?'Unlock private workspace':'Set up a private device online';
  el('unlock').textContent=hint?'Unlock':'Enroll and prepare class';msg(message);enabled();
 }
 const run=fn=>async()=>{if(busy)return;busy=true;enabled();const g=generation;
  try{await fn(g);}catch(e){if(g===generation)msg(e?.code==='permission-denied'?'Permission or device expired. Connect and verify again.':e?.code==='unauthenticated'?'Return to the main portal and sign in to the same school account.':'Unable to complete this operation. Existing saved drafts are retained.');}
  finally{busy=false;enabled();}
 };
 const check=g=>{if(g!==generation)throw Error('Workspace locked');};
 const sameSession=async()=>{try{const s=await getSession();return own(s,scope)?s:null;}catch{return null;}};
 async function drafts(){
  const g=generation,render=++draftRender,v=vault;if(!v)return;
  const entries=await v.listSyncEntries();if(g!==generation||render!==draftRender||v!==vault)return;
  const list=document.createElement('ul');
  for(const {draft,settlement} of entries.filter(x=>x.draft.module==='class-attendance')){
   const li=document.createElement('li'),sel=draft.payload.selection;
   li.textContent=sel.date+' · Class '+sel.classId+' · '+(settlement?.kind==='receipt'?'Synced (server confirmed)':settlement?.kind==='review'?'Review required: '+settlement.reason:'Pending sync');list.append(li);
  }
  if(!list.childElementCount)list.textContent='No class attendance drafts.';
  el('drafts').replaceChildren(list);
 }
 function displayBasis(b){
  clearAttendance();
  if(!b||!view)return;
  basis=b;el('date').value=b.selection.date;el('attendanceTitle').textContent='Class '+b.selection.classId+' attendance · '+b.selection.date;
  const previous=new Map(b.evidence.previous.map(r=>[r.studentId,r.present]));
  for(const student of view.students){
   const row=document.createElement('div');row.className='row';
   const label=document.createElement('label');label.htmlFor='student-'+student.id;label.textContent=(student.rollNo?student.rollNo+' · ':'')+student.name+(previous.get(student.id)===null?'':' (Previous: '+(previous.get(student.id)?'Present':'Absent')+')');
   const select=document.createElement('select');select.id=label.htmlFor;select.dataset.student=student.id;
   for(const [value,name] of [['','Select'],['present','Present'],['absent','Absent']]){const o=document.createElement('option');o.value=value;o.textContent=name;select.append(o);}
   row.append(label,select);el('roster').append(row);
  }
  el('attendance').hidden=false;enabled();
 }
 async function showDirectory(g){
  view=null;clearAttendance();
  try{const directory=await device.directory();check(g);view=directory;el('classId').value=view.selection.classId;el('directoryStatus').textContent=view.students.length+' students · Class '+view.selection.classId+' · Private access expires '+new Date(view.expiresAt).toLocaleString();
    try{const b=await device.cachedClassAttendance();check(g);displayBasis(b);}catch{check(g);}
  }catch{check(g);el('directoryStatus').textContent='No currently valid class snapshot. Renew online to continue.';}
 }
 async function open(g){
  const phrase=el('phrase').value;el('phrase').value='';
  if(phrase.length<12){msg('Enter a separate passphrase of at least 12 characters.');return;}
  const enrollment=!hint;
  if(enrollment&&(!online()||!el('consent').checked)){msg('Connect online and confirm private-device consent first.');return;}
  const s=online()?await getSession().catch(()=>null):null;check(g);
  if(enrollment&&!s){msg('Sign in to the main portal first, then open this workspace.');return;}
  if(hint&&s&&!own(s,hint)){msg('This workspace belongs to a different account. Return to the original school account.');return;}
  const owner=hint||checkedScope({schoolId:s.schoolId,uid:s.uid});
  let d=null,v=null;
  try{
   d=await openExperimentalOfflineDevice({scope:owner,phrase,serverPublicKey,create:enrollment,explicitConsent:enrollment});check(g);
   v=await openExperimentalDraftVault({scope:owner,phrase,create:enrollment});check(g);
   if(enrollment){
    await d.refresh({selection:{classId:el('classId').value,includeStaff:false},getSession,transport:dt,enroll:true,confirmEnrollment:true});check(g);
    localStorage.setItem(HINT,JSON.stringify(owner));hint=owner;
   }
   scope=owner;device=d;vault=v;d=v=null;
   el('access').hidden=el('draftSection').hidden=false;el('workspaceControls').hidden=false;
   el('consentBox').hidden=true;el('phrase').hidden=true;el('phrase').previousElementSibling.hidden=true;el('unlock').hidden=true;
   el('accessTitle').textContent='Class selection';
   await showDirectory(g);await drafts();check(g);
   // A valid device directory is required before the foreground coordinator is started.
   startSync();
   msg(view?'Private workspace unlocked.':'Connect to renew your private access.');
  }finally{d?.lock();v?.lock();}
 }
 function startSync(){
  sync?.stop();sync=null;if(!view||!vault)return;
  const g=generation;
  sync=createExperimentalAttendanceSync({scope,vault,transport,allowClassAttendance:true,getSession:async()=>{
   if(g!==generation)return null;
   try{await device.directory();}catch{return null;}return sameSession();
  },onStatus:result=>{
   if(g!==generation)return;
   if(result.state==='synced')msg('Saved on server — receipt confirmed.');
   if(result.state==='review')msg('A draft needs review. No conflicting data was overwritten.');
   if(result.state==='login-required')msg('Pending drafts retained. Sign in to the same account and renew access.');
   if(['synced','review','idle','local-confirmation-required'].includes(result.state))void drafts().catch(()=>{});
  }});sync.start();
 }
 el('unlock').onclick=run(open);
 el('renew').onclick=run(async g=>{
  await device.refresh({selection:{classId:el('classId').value,includeStaff:false},getSession:sameSession,transport:dt});check(g);
  await showDirectory(g);check(g);startSync();msg('Class directory refreshed. Download attendance for the selected date.');
 });
 el('prepare').onclick=run(async g=>{
  if(!view)throw Error('Verify class first');
  const selection={classId:view.selection.classId,date:el('date').value};
  if(!selection.date){msg('Choose the attendance date.');return;}
  const b=await device.prepareClassAttendance({selection,getSession:sameSession,transport,confirmed:true});check(g);displayBasis(b);msg('Attendance downloaded. You may now complete it offline.');
 });
 el('save').onclick=run(async g=>{
  const current=await device.cachedClassAttendance();check(g);
  if(!basis||current?.signature!==basis.signature){msg('Download attendance again.');return;}
  const selection=basis.selection;
  const picks=[...el('roster').querySelectorAll('select')];
  if(!el('review').checked||picks.some(p=>!p.value)||picks.length!==basis.evidence.studentIds.length){msg('Select every student and confirm your review.');return;}
  if(!navigator.locks?.request){msg('Secure browser locking is unavailable.');return;}
  await navigator.locks.request('smss-v47-offline-attendance-draft:'+scope.schoolId+':'+scope.uid,async()=>{
  check(g);const existing=await vault.listSyncEntries();check(g);
  if(existing.some(x=>x.draft.module==='class-attendance'&&x.draft.payload.selection.classId===selection.classId&&x.draft.payload.selection.date===selection.date&&x.settlement?.kind!=='receipt')){msg('A pending or review draft already exists for this class and date. Do not overwrite it.');return;}
  await vault.add({module:'class-attendance',basis,payload:{selection,entries:picks.map(p=>({studentId:p.dataset.student,class:selection.classId,date:selection.date,present:p.value==='present'})),confirmed:true}});check(g);
  clearAttendance();await drafts();check(g);msg('Saved encrypted on this device. Pending server confirmation.');if(online())void sync?.sync();
  });
 });
 el('sync').onclick=run(async()=>{if(!sync){msg('Renew private access online first.');return;}await sync.sync();await drafts();});
 function lockWorkspace(message){locked(message);el('phrase').hidden=false;el('phrase').previousElementSibling.hidden=false;el('unlock').hidden=false;}
 el('lock').onclick=()=>lockWorkspace();
 window.addEventListener('pagehide',()=>lockWorkspace());
 window.addEventListener('online',()=>{connection();enabled();});
 window.addEventListener('offline',()=>{connection();enabled();});
 setInterval(()=>{if(view&&Date.now()>=view.expiresAt)lockWorkspace('Private access expired. Unlock and renew online.');},1000);
 connection();locked(hint?'Unlock your private workspace.':'Sign in to the main portal and enroll while connected.');
 return {lock:lockWorkspace};
}
if(document.getElementById('workspace')&&!globalThis.__SMSS_OFFLINE_FIXTURE__)mountOfflineWorkspace();
