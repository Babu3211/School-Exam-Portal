// Experimental foreground/reconnect coordinator. Not mounted by any production page.
import {checkedScope} from './offline-replay-contract.mjs';
const REVIEW_CODES = new Map([['aborted','conflict'],['failed-precondition','expired'],['permission-denied','denied'],['invalid-argument','invalid']]);
const error=(code,message)=>Object.assign(Error(message),{code});
export function createOfflineAttendanceTransport({fetchImpl=globalThis.fetch,origin=globalThis.location?.origin,allowTeacherMarks=false,allowAdminMarks=false,allowClassAttendance=false,allowProfileEdits=false,device=null}={}){
  const url=new URL(origin);
  if(url.origin!==origin||!(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw Error('Secure own-hosting origin required');
  async function send(endpoint,body,token){
    if(typeof token!=='string'||!token||token.length>512)throw error('unauthenticated','Login required');
    let r;try{r=await fetchImpl(new URL('/__smss/'+endpoint,origin),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',body:JSON.stringify(body)});}catch{throw error('unavailable','Network unavailable');}
    let response;try{response=await r.json();}catch{throw error('unavailable','Server response unavailable');}
    if(!r.ok)throw error(typeof response?.error?.code==='string'?response.error.code:'unavailable','Offline replay not confirmed');
    return response;
  }
  if(allowProfileEdits&&typeof device?.profileProof!=='function')throw Error('Verified private-device client required');
  const profileSend=async(operation,body,token)=>send('offline:'+operation,{body,proof:await device.profileProof(operation,body)},token);
  return Object.freeze({basis:(body,token)=>send('offline:attendanceBasis',body,token),
    ...(allowTeacherMarks||allowAdminMarks?{marksCatalog:(body,token)=>send('offline:marksCatalog',body,token)}:{}),
    ...(allowTeacherMarks?{teacherMarksBasis:(body,token)=>send('offline:teacherMarksBasis',body,token)}:{}),
    ...(allowAdminMarks?{adminMarksBasis:(body,token)=>send('offline:adminMarksBasis',body,token)}:{}),
    ...(allowClassAttendance?{classAttendanceBasis:(body,token)=>send('offline:classAttendanceBasis',body,token)}:{}),
    ...(allowProfileEdits?{profileBasis:(body,token)=>profileSend('profileBasis',body,token)}:{}),
    replay:(draft,token)=>draft.module==='attendance'?send('offline:attendanceReplay',draft,token)
      :allowTeacherMarks&&draft.module==='marks'?send('offline:teacherMarksReplay',draft,token)
      :allowAdminMarks&&draft.module==='admin-marks'?send('offline:adminMarksReplay',draft,token)
      :allowClassAttendance&&draft.module==='class-attendance'?send('offline:classAttendanceReplay',draft,token)
      :allowProfileEdits&&draft.module==='profile-edit'?profileSend('profileReplay',draft,token)
      :Promise.reject(error('not-found','Replay adapter unavailable'))});
}
export function createExperimentalAttendanceSync({vault,scope,getSession,transport,locks=globalThis.navigator?.locks,events=globalThis,doc=globalThis.document,
  online=()=>globalThis.navigator?.onLine!==false,onStatus=()=>{},retryMs=2000,maxRetries=5,allowTeacherMarks=false,allowAdminMarks=false,allowClassAttendance=false,allowProfileEdits=false}={}){
  scope=checkedScope(scope);
  if(!vault?.listSyncEntries||!vault?.confirm||!vault?.flagForReview||typeof getSession!=='function'||!transport?.replay||!Number.isFinite(retryMs)||retryMs<50||!Number.isSafeInteger(maxRetries)||maxRetries<0||maxRetries>10)throw Error('Explicit offline sync dependencies required');
  let started=false,stopped=false,running=null,timer=null,retries=0;
  const lockName='smss-v47-experimental-sync:'+scope.schoolId+':'+scope.uid;
  const active=()=>!stopped&&online()&&doc?.visibilityState!=='hidden';
  const report=(state,counts={})=>{const value={state,synced:0,review:0,pending:0,...counts};try{onStatus(value);}catch{}return value;};
  const session=async()=>{
    const s=await getSession();
    return s?.uid===scope.uid&&s.schoolId===scope.schoolId&&typeof s.token==='string'&&s.token?s:null;
  };
  async function work(){
    if(!active())return report('paused');
    if(!locks?.request)return report('lock-unavailable'); // fail closed rather than compete across tabs
    return locks.request(lockName,{mode:'exclusive',ifAvailable:true},async lock=>{
      if(!lock)return report('retry');
      if(!active())return report('paused');
      const entries=await vault.listSyncEntries(),pending=entries.filter(e=>!e.settlement);
      const counts={synced:0,review:0,pending:pending.length};
      for(const {draft} of pending){
        if(draft.module!=='attendance'&&!(allowTeacherMarks&&draft.module==='marks')&&!(allowAdminMarks&&draft.module==='admin-marks')&&!(allowClassAttendance&&draft.module==='class-attendance')&&!(allowProfileEdits&&draft.module==='profile-edit'))continue; // only explicitly supported academic adapters
        if(!active())return report('paused',counts);
        const current=await session();if(!current)return report('login-required',counts);
        report('syncing',counts);
        let receipt;
        try{receipt=await transport.replay(draft,current.token);}
        catch(e){
          if(!active())return report('paused',counts);
          if(!(await session()))return report('login-required',counts);
          const reason=REVIEW_CODES.get(e?.code);
          if(reason){
            await vault.flagForReview(draft.id,reason);counts.review++;counts.pending--;
            if(reason==='denied')return report('review',counts);
            continue;
          }
          if(e?.code==='unauthenticated')return report('login-required',counts);
          if(e?.code==='not-found')return report('adapter-unavailable',counts);
          return report('retry',counts); // network/server/rate limit, retain original ID and payload
        }
        // If logout/page shutdown happens during delivery, a still-pending draft is safe: the
        // server receipt will be returned on the next authorized retry, even after a lost response.
        if(!active()||!(await session()))return report('paused',counts);
        try{await vault.confirm(receipt);}catch{return report('local-confirmation-required',counts);}
        counts.synced++;counts.pending--;
      }
      return report(counts.review?'review':counts.pending?'adapter-unavailable':counts.synced?'synced':'idle',counts);
    });
  }
  function sync(){
    if(stopped)return Promise.resolve(report('paused'));
    if(!running)running=Promise.resolve().then(work).catch(()=>report('local-storage-error')).finally(()=>{running=null;});
    return running;
  }
  function clear(){if(timer!==null){clearTimeout(timer);timer=null;}}
  function kick(reset=false){
    if(!started||stopped)return;
    if(reset){clear();retries=0;}
    void sync().then(result=>{
      if(result.state==='retry'&&started&&!stopped&&active()&&timer===null&&retries<maxRetries){
        timer=setTimeout(()=>{timer=null;kick();},Math.min(60000,retryMs*2**retries++));
      }else if(result.state!=='retry'){clear();retries=0;}
    });
  }
  const wake=()=>kick(true),visible=()=>{if(doc?.visibilityState!=='hidden')wake();};
  return Object.freeze({
    sync,
    start(){
      if(started||stopped)return;
      started=true;
      events?.addEventListener?.('online',wake);
      events?.addEventListener?.('pageshow',wake);
      events?.addEventListener?.('focus',wake);
      doc?.addEventListener?.('visibilitychange',visible);
      wake();
    },
    stop(){
      stopped=true;started=false;clear();
      events?.removeEventListener?.('online',wake);events?.removeEventListener?.('pageshow',wake);
      events?.removeEventListener?.('focus',wake);doc?.removeEventListener?.('visibilitychange',visible);
    }
  });
}
