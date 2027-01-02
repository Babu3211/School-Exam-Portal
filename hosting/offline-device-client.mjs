// Experimental browser-only local enrollment + encrypted, signed directory snapshot.
// Never imported by normal V47. No stored login password/token; no general offline login.
import {checkedScope,canonicalJson} from './offline-replay-contract.mjs';
import {DEVICE_REQUEST,CLOCK_SKEW_MS,MAX_SNAPSHOT_BYTES,asHex,fromHex,publicKeyOK,checkedSelection,checkedGrant,textBytes,same} from './offline-device-contract.mjs';
import {PROFILE_PROOF,profileRequestScope} from './offline-profile-edit-contract.mjs';
import {REPORT_REQUEST,checkedReportSelection,checkedReportSnapshot,checkedReportData,MAX_REPORT_BYTES} from './offline-report-contract.mjs';
import {CARD_REQUEST,checkedCardSelection,checkedCardSnapshot} from './offline-id-card-contract.mjs';
import {FINANCE_REQUEST,checkedFinanceSelection,checkedFinanceSnapshot,checkedFinanceInput} from './offline-finance-contract.mjs';
import {marksSelection,checkedMarksCatalog,checkedMarksPacket} from './offline-marks-contract.mjs';
const DB='smss-v47-offline-device-experimental-v1',STORE='device',encoder=new TextEncoder(),decoder=new TextDecoder('utf-8',{fatal:true});
const problem=(code,message)=>Object.assign(Error(message),{code});
const requireOnline=()=>problem('failed-precondition','Connect and verify this device online');
const localDenied=()=>problem('permission-denied','Offline device locked, expired, or not verified');
const own=(a,b)=>a?.schoolId===b.schoolId&&a.uid===b.uid;
const random=n=>crypto.getRandomValues(new Uint8Array(n));
const digest=async x=>asHex(await crypto.subtle.digest('SHA-256',encoder.encode(canonicalJson(x))));
const request=r=>new Promise((resolve,reject)=>{r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);});
function openDb(name){return new Promise((resolve,reject)=>{
 const r=indexedDB.open(name,1);let blocked=false;
 r.onupgradeneeded=()=>r.result.createObjectStore(STORE,{keyPath:'owner'});
 r.onsuccess=()=>{if(blocked)r.result.close();else resolve(r.result);};
 r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error('Device storage busy'));};
});}
async function read(db,owner){
 const t=db.transaction(STORE,'readonly'),r=t.objectStore(STORE).get(owner);
 return request(r);
}
// All changes conditional on the same persisted record. A concurrent refresh,
// revoke, suspension or another tab may not silently replace a newer grant.
function mutate(db,owner,fn){
 return new Promise((resolve,reject)=>{
  const t=db.transaction(STORE,'readwrite',{durability:'strict'}),s=t.objectStore(STORE),r=s.get(owner);
  let result,error;
  t.oncomplete=()=>resolve(result);t.onabort=()=>reject(error||t.error||Error('Device storage failed'));t.onerror=()=>reject(t.error||Error('Device storage failed'));
  r.onsuccess=()=>{
   try{const next=fn(r.result);if(!next||next.owner!==owner)throw Error('Invalid device update');result=next;s.put(next);}
   catch(e){error=e;t.abort();}
  };
 });
}
const aad=(owner,deviceId,purpose)=>encoder.encode(canonicalJson(['smss-offline-device-v1',owner,deviceId,purpose]));
async function keyFor(phrase,salt){
 if(typeof phrase!=='string'||phrase.length<12||phrase.length>1024)throw Error('Separate offline passphrase (12+ characters) required');
 const material=await crypto.subtle.importKey('raw',encoder.encode(phrase),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
async function seal(key,row,purpose,value){
 const bytes=textBytes(value);if(bytes.byteLength>MAX_SNAPSHOT_BYTES+1024)throw Error('Offline device snapshot too large');
 const iv=random(12),ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(row.owner,row.deviceId,purpose),tagLength:128},key,bytes);
 return {iv,ciphertext};
}
async function unseal(key,row,purpose,value){
 try{return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:value.iv,additionalData:aad(row.owner,row.deviceId,purpose),tagLength:128},key,value.ciphertext)));}
 catch{throw localDenied();}
}
const ecPublic=point=>crypto.subtle.importKey('raw',fromHex(point,65),{name:'ECDSA',namedCurve:'P-256'},false,['verify']);
async function signatureVerified(publicKey,value,signature){
 try{return await crypto.subtle.verify({name:'ECDSA',hash:'SHA-256'},await ecPublic(publicKey),fromHex(signature,64),textBytes(value));}catch{return false;}
}
async function verifiedGrant(grant,scope,row,serverPublicKey){
 let body;try{body=checkedGrant(grant);}catch{throw localDenied();}
 if(!own(body.scope,scope)||body.deviceId!==row.deviceId||body.publicKey!==row.publicKey||!await signatureVerified(serverPublicKey,body,grant.signature))throw localDenied();
 return body;
}
export function createOfflineDeviceTransport({origin=globalThis.location?.origin,fetchImpl=globalThis.fetch}={}){
 const url=new URL(origin);
 if(url.origin!==origin||!(url.protocol==='https:'||url.protocol==='http:'&&['localhost','127.0.0.1','[::1]'].includes(url.hostname)))throw Error('Secure own-hosting origin required');
 async function send(name,body,token){
  if(typeof token!=='string'||!token||token.length>512)throw problem('unauthenticated','Login required');
  let response;try{response=await fetchImpl(new URL('/__smss/'+name,origin),{method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer '+token},credentials:'omit',cache:'no-store',redirect:'error',body:JSON.stringify(body)});}catch{throw problem('unavailable','Network unavailable');}
  let json;try{json=await response.json();}catch{throw problem('unavailable','Device response unavailable');}
  if(!response.ok)throw problem(typeof json?.error?.code==='string'?json.error.code:'unavailable','Device verification not confirmed');
  return json;
 }
 return Object.freeze({grant:(b,t)=>send('offline:deviceGrant',b,t),revoke:(b,t)=>send('offline:deviceRevoke',b,t),report:(b,t)=>send('offline:reportSnapshot',b,t),cards:(b,t)=>send('offline:cardSnapshot',b,t),finance:(b,t)=>send('offline:financeSnapshot',b,t)});
}
export async function openExperimentalOfflineDevice({scope,phrase,serverPublicKey,create=false,explicitConsent=false,online=()=>navigator.onLine!==false,now=Date.now,dbName=DB}={}){
 scope=checkedScope(scope);
 if(!globalThis.indexedDB||!globalThis.crypto?.subtle||!publicKeyOK(serverPublicKey))throw Error('Pinned server verification key and secure browser storage required');
 const owner=await digest(scope),db=await openDb(dbName);
 let key,locked=false;
 try{
  let row=await read(db,owner);
  if(!row||row.revokedLocally===true&&create){
   const previous=row;
   if(!create||explicitConsent!==true||!online())throw requireOnline();
   const pair=await crypto.subtle.generateKey({name:'ECDSA',namedCurve:'P-256'},false,['sign','verify']),salt=random(16);
   key=await keyFor(phrase,salt);
   row={owner,deviceId:crypto.randomUUID(),publicKey:asHex(await crypto.subtle.exportKey('raw',pair.publicKey)),privateKey:pair.privateKey,salt,revision:(previous?.revision??0)+1,blocked:true,serverSerial:0,maxObserved:now(),lastProofAt:0,grant:null};
   row.proof=await seal(key,row,'proof',{owner,deviceId:row.deviceId,serverPublicKey});
   await mutate(db,owner,current=>{if(previous?(!current||current.revision!==previous.revision||current.revokedLocally!==true):!!current)throw Error('Another tab prepared this device; reopen');return row;});
  }else{
   if(row.revokedLocally===true)throw localDenied();
   key=await keyFor(phrase,row.salt);
   const proof=await unseal(key,row,'proof',row.proof);
   if(!same(proof,{owner,deviceId:row.deviceId,serverPublicKey}))throw localDenied();
  }
  // Non-extractable browser key proof, not claimed to be hardware attestation.
  const challenge={owner,challenge:crypto.randomUUID()},proof=asHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},row.privateKey,textBytes(challenge)));
  if(row.privateKey.extractable!==false||!await signatureVerified(row.publicKey,challenge,proof))throw localDenied();
 }catch(e){db.close();throw e;}finally{phrase='';}
 const requireKey=()=>{if(locked||!key)throw localDenied();return key;};
 db.onversionchange=()=>{locked=true;key=null;db.close();};
 async function session(getSession){
  if(!online())throw requireOnline();
  const s=await getSession?.();
  if(!own(s,scope)||typeof s.token!=='string'||!s.token)throw problem('unauthenticated','Verify the same online account');
  return s;
 }
 async function suspend(){
  requireKey();
  await mutate(db,owner,row=>{if(!row)throw localDenied();return {...row,blocked:true,revision:row.revision+1};});
 }
 async function blockIfCurrent(row){
  await mutate(db,owner,current=>{
   if(!current||current.revision!==row.revision)throw localDenied();
   return {...current,blocked:true,revision:current.revision+1};
  }).catch(()=>{});
 }
 async function directory(){
  const k=requireKey(),row=await read(db,owner);
  if(!row||row.blocked||!row.grant)throw localDenied();
  const localTime=now();
  if(!Number.isSafeInteger(localTime)||localTime<row.maxObserved||!Number.isSafeInteger(row.clockBase)||!Number.isSafeInteger(row.serverBase)){await blockIfCurrent(row);throw localDenied();}
  const grant=await unseal(k,row,'grant',row.grant),body=await verifiedGrant(grant,scope,row,serverPublicKey);
  const serverEstimate=Math.max(localTime,row.serverBase+localTime-row.clockBase);
  if(body.serial!==row.serverSerial||body.issuedAt!==row.serverBase||serverEstimate>=body.expiresAt){await blockIfCurrent(row);throw localDenied();}
  if(k!==requireKey())throw localDenied();
  // Revalidate after async crypto and update a persistent clock high water.
  await mutate(db,owner,current=>{
   if(!current||current.revision!==row.revision||current.blocked||current.serverSerial!==body.serial||now()<current.maxObserved||Math.max(now(),current.serverBase+now()-current.clockBase)>=body.expiresAt)throw localDenied();
   return {...current,maxObserved:now()};
  });
  requireKey();return {scope:body.scope,role:body.role,selection:body.selection,issuedAt:body.issuedAt,expiresAt:body.expiresAt,students:body.students,staff:body.staff,readOnly:true};
 }
 async function profileProof(operation,body){
  const requested=profileRequestScope(operation,body);
  if(!own(requested.scope,scope))throw localDenied();
  const k=requireKey(),view=await directory(),row=await read(db,owner),sel=requested.selection;
  if(view.role!=='school_admin'||!row||row.blocked||!row.grant||
    (sel.kind==='student'?(!view.students.some(r=>r.id===sel.id&&r.classId===sel.classId)):(!view.selection.includeStaff||!view.staff.some(r=>r.id===sel.id))))throw localDenied();
  // Verify the precise persisted grant used for signing, not only an earlier snapshot.
  const grant=await verifiedGrant(await unseal(k,row,'grant',row.grant),scope,row,serverPublicKey);
  if(grant.role!=='school_admin'||grant.serial!==row.serverSerial||!same(grant.selection,view.selection)||
    (sel.kind==='student'?!grant.students.some(r=>r.id===sel.id&&r.classId===sel.classId):!grant.staff.some(r=>r.id===sel.id)))throw localDenied();
  const issuedAt=now();
  if(issuedAt<row.maxObserved||Math.max(issuedAt,row.serverBase+issuedAt-row.clockBase)>=grant.expiresAt)throw localDenied();
  const proof={schema:PROFILE_PROOF,operation,scope,deviceId:row.deviceId,publicKey:row.publicKey,serial:grant.serial,issuedAt,nonce:crypto.randomUUID(),digest:await digest(body)};
  const signature=asHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},row.privateKey,textBytes(proof)));
  const final=await read(db,owner);
  if(k!==requireKey()||!final||final.blocked||final.revision!==row.revision||final.serverSerial!==grant.serial||now()<final.maxObserved||Math.max(now(),final.serverBase+now()-final.clockBase)>=grant.expiresAt)throw localDenied();
  return {...proof,signature};
 }
 async function verifyReport(snapshot,row,grant){
  let report;try{report=checkedReportSnapshot(snapshot);}catch{throw localDenied();}
  if(!own(report.scope,scope)||report.deviceId!==row.deviceId||report.publicKey!==row.publicKey||report.serial!==grant.serial||report.selection.classId!==grant.selection.classId||report.issuedAt<grant.issuedAt||report.expiresAt!==grant.expiresAt||!await signatureVerified(serverPublicKey,report,snapshot.signature))throw localDenied();
  const t=now();
  if(t<row.maxObserved||Math.max(t,row.serverBase+t-row.clockBase)>=report.expiresAt||report.issuedAt>t+CLOCK_SKEW_MS)throw localDenied();
  return {...report,signature:snapshot.signature};
 }
 async function reportPayload(report,grant){
  if(typeof DecompressionStream!=='function')throw Error('This browser cannot safely open offline reports');
  const bytes=Uint8Array.from(atob(report.data),c=>c.charCodeAt(0));
  const reader=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip')).getReader();
  let size=0;const chunks=[];
  try{while(true){const r=await reader.read();if(r.done)break;size+=r.value.length;if(size>MAX_REPORT_BYTES){await reader.cancel();throw localDenied();}chunks.push(r.value);}}
  finally{reader.releaseLock();}
  const plain=new Uint8Array(size);let pos=0;for(const chunk of chunks){plain.set(chunk,pos);pos+=chunk.length;}
  let data;try{data=checkedReportData(JSON.parse(decoder.decode(plain)));}catch{throw localDenied();}
  // An independently verified class directory must contain exactly these IDs.
  if(!same(data.sheets.map(s=>s.id).sort(),grant.students.map(s=>s.id).sort()))throw localDenied();
  return data;
 }
 async function reportState(allowTeacher=false){
  const k=requireKey(),view=await directory(),row=await read(db,owner);
  if((view.role!=='school_admin'&&!(allowTeacher&&view.role==='teacher'))||!row||row.blocked||!row.grant)throw localDenied();
  const grant=await verifiedGrant(await unseal(k,row,'grant',row.grant),scope,row,serverPublicKey);
  if(grant.role!==view.role||grant.serial!==row.serverSerial||!same(grant.selection,view.selection))throw localDenied();
  return {k,row,grant};
 }
 async function downloadReport({selection,getSession,transport,confirmed=false}={}){
  if(confirmed!==true||typeof transport?.report!=='function')throw Error('Explicit offline report preparation required');
  selection=checkedReportSelection(selection);
  const s=await session(getSession),{k,row,grant}=await reportState();
  if(grant.selection.classId!==selection.classId)throw localDenied();
  const body={schema:REPORT_REQUEST,scope,deviceId:row.deviceId,publicKey:row.publicKey,serial:grant.serial,selection,issuedAt:now(),nonce:crypto.randomUUID()};
  const proof=asHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},row.privateKey,textBytes(body)));
  let snapshot;
  try{snapshot=await transport.report({...body,proof},s.token);}catch(e){if(['permission-denied','unauthenticated'].includes(e?.code))await suspend();throw e;}
  const check=await session(getSession);if(check.token!==s.token)throw localDenied();
  const report=await verifyReport(snapshot,row,grant);
  if(!same(report.selection,selection))throw localDenied();
  await reportPayload(report,grant); // ensure bounded and readable before replacing anything
  const sealed=await seal(k,row,'report',snapshot);
  if(k!==requireKey())throw localDenied();
  await mutate(db,owner,current=>{
   if(!current||current.blocked||current.revision!==row.revision||current.serverSerial!==grant.serial||now()<current.maxObserved||Math.max(now(),current.serverBase+now()-current.clockBase)>=report.expiresAt)throw localDenied();
   return {...current,report:sealed,reportSerial:grant.serial,maxObserved:now(),revision:current.revision+1};
  });
  return {selection,issuedAt:report.issuedAt,expiresAt:report.expiresAt};
 }
 async function cachedReport(selection){
  selection=checkedReportSelection(selection);
  const {k,row,grant}=await reportState();
  if(!row.report||row.reportSerial!==grant.serial)throw localDenied();
  const report=await verifyReport(await unseal(k,row,'report',row.report),row,grant);
  if(!same(report.selection,selection))throw localDenied();
  const data=await reportPayload(report,grant);
  await mutate(db,owner,current=>{
   if(k!==requireKey()||!current||current.blocked||current.revision!==row.revision||current.serverSerial!==grant.serial||now()<current.maxObserved||Math.max(now(),current.serverBase+now()-current.clockBase)>=report.expiresAt)throw localDenied();
   return {...current,maxObserved:now()};
  });
  return {scope,selection,issuedAt:report.issuedAt,expiresAt:report.expiresAt,snapshotId:report.signature,data};
 }
 async function verifyCards(snapshot,row,grant){
  let packet;try{packet=checkedCardSnapshot(snapshot);}catch{throw localDenied();}
  const teacher=packet.selection.kind==='teacher';
  if(!own(packet.scope,scope)||packet.deviceId!==row.deviceId||packet.publicKey!==row.publicKey||packet.serial!==grant.serial||(teacher?!grant.selection.includeStaff:packet.selection.classId!==grant.selection.classId)||packet.issuedAt<grant.issuedAt||packet.expiresAt!==grant.expiresAt||!await signatureVerified(serverPublicKey,packet,snapshot.signature))throw localDenied();
  if(!same([...packet.data.rosterIds].sort(),(teacher?grant.staff:grant.students).map(r=>r.id).sort()))throw problem('failed-precondition','Roster changed; refresh online');
  const t=now();if(t<row.maxObserved||Math.max(t,row.serverBase+t-row.clockBase)>=packet.expiresAt||packet.issuedAt>t+CLOCK_SKEW_MS)throw localDenied();
  return {...packet,signature:snapshot.signature};
 }
 async function downloadCards({selection,getSession,transport,confirmed=false}={}){
  if(confirmed!==true||typeof transport?.cards!=='function')throw Error('Explicit private-device ID preparation required');
  selection=checkedCardSelection(selection);
  const s=await session(getSession),{k,row,grant}=await reportState();
  if(selection.kind==='teacher'?!grant.selection.includeStaff:grant.selection.classId!==selection.classId)throw localDenied();
  const body={schema:CARD_REQUEST,scope,deviceId:row.deviceId,publicKey:row.publicKey,serial:grant.serial,selection,issuedAt:now(),nonce:crypto.randomUUID()};
  const proof=asHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},row.privateKey,textBytes(body)));
  let snapshot;
  try{snapshot=await transport.cards({...body,proof},s.token);}catch(e){if(['permission-denied','unauthenticated'].includes(e?.code))await suspend();throw e;}
  const check=await session(getSession);if(check.token!==s.token)throw localDenied();
  const packet=await verifyCards(snapshot,row,grant);
  if(!same(packet.selection,selection))throw localDenied();
  const slot=selection.kind==='admit'?'admit':'cards';
  const sealed=await seal(k,row,slot,snapshot);
  if(k!==requireKey())throw localDenied();
  await mutate(db,owner,current=>{
   if(!current||current.blocked||current.revision!==row.revision||current.serverSerial!==grant.serial||now()<current.maxObserved||Math.max(now(),current.serverBase+now()-current.clockBase)>=packet.expiresAt)throw localDenied();
   return {...current,[slot]:sealed,[slot+'Serial']:grant.serial,maxObserved:now(),revision:current.revision+1};
  });
  return {selection,issuedAt:packet.issuedAt,expiresAt:packet.expiresAt};
 }
 async function cachedCards(selection){
  selection=checkedCardSelection(selection);
  const {k,row,grant}=await reportState();
  const slot=selection.kind==='admit'?'admit':'cards';
  if(!row[slot]||row[slot+'Serial']!==grant.serial)throw localDenied();
  const packet=await verifyCards(await unseal(k,row,slot,row[slot]),row,grant);
  if(!same(packet.selection,selection))throw localDenied();
  await mutate(db,owner,current=>{
   if(k!==requireKey()||!current||current.blocked||current.revision!==row.revision||current.serverSerial!==grant.serial||now()<current.maxObserved||Math.max(now(),current.serverBase+now()-current.clockBase)>=packet.expiresAt)throw localDenied();
   return {...current,maxObserved:now(),revision:current.revision+1};
  });
  return {scope,selection,issuedAt:packet.issuedAt,expiresAt:packet.expiresAt,snapshotId:packet.signature,data:packet.data};
 }
 // Finance snapshots and drafts have independent slots. They never enter the
 // academic write queue or invoke a payment, voucher allocation or ledger write.
 const financeSlot=selection=>selection.kind==='salary'?'salary':'accounting';
 const stillCurrent=(current,row,grant,k)=>k===requireKey()&&current&&!current.blocked&&current.revision===row.revision&&current.serverSerial===grant.serial&&now()>=current.maxObserved&&Math.max(now(),current.serverBase+now()-current.clockBase)<grant.expiresAt;
 async function verifiedFinance(snapshot,row,grant){
  let p;try{p=checkedFinanceSnapshot(snapshot);}catch{throw localDenied();}
  if(!own(p.scope,scope)||p.deviceId!==row.deviceId||p.publicKey!==row.publicKey||p.serial!==grant.serial||p.issuedAt<grant.issuedAt||p.expiresAt!==grant.expiresAt||!await signatureVerified(serverPublicKey,p,snapshot.signature)||!stillCurrent(row,row,grant,requireKey())||p.issuedAt>now()+CLOCK_SKEW_MS)throw localDenied();
  return p;
 }
 async function downloadFinance({selection,getSession,transport,confirmed=false}={}){
  if(confirmed!==true||typeof transport?.finance!=='function')throw Error('Explicit private finance preparation required');
  selection=checkedFinanceSelection(selection);
  const sessionBefore=await session(getSession),{k,row,grant}=await reportState(),slot=financeSlot(selection);
  const body={schema:FINANCE_REQUEST,scope,deviceId:row.deviceId,publicKey:row.publicKey,serial:grant.serial,selection,issuedAt:now(),nonce:crypto.randomUUID()};
  const proof=asHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},row.privateKey,textBytes(body)));
  let snapshot;try{snapshot=await transport.finance({...body,proof},sessionBefore.token);}catch(e){if(['permission-denied','unauthenticated'].includes(e?.code))await suspend();throw e;}
  if((await session(getSession)).token!==sessionBefore.token)throw localDenied();
  const p=await verifiedFinance(snapshot,row,grant);
  if(!same(p.selection,selection))throw localDenied();
  const sealed=await seal(k,row,slot,snapshot);
  await mutate(db,owner,current=>{
   if(!stillCurrent(current,row,grant,k))throw localDenied();
   return {...current,[slot]:sealed,[slot+'Serial']:grant.serial,revision:current.revision+1,maxObserved:now()};
  });
  return {selection,issuedAt:p.issuedAt,expiresAt:p.expiresAt};
 }
 async function financeContext(selection){
  selection=checkedFinanceSelection(selection);
  const {k,row,grant}=await reportState(),slot=financeSlot(selection);
  if(!row[slot]||row[slot+'Serial']!==grant.serial)throw localDenied();
  const packet=await unseal(k,row,slot,row[slot]),p=await verifiedFinance(packet,row,grant);
  if(!same(p.selection,selection))throw localDenied();
  return {k,row,grant,slot,p,packet};
 }
 async function cachedFinance(selection){
  const {k,row,grant,p,packet}=await financeContext(selection);
  await mutate(db,owner,current=>{
   if(!stillCurrent(current,row,grant,k))throw localDenied();return {...current,maxObserved:now()};
  });
  return {scope,selection:p.selection,issuedAt:p.issuedAt,expiresAt:p.expiresAt,snapshotId:packet.signature,data:p.data};
 }
 async function saveFinanceDraft({selection,input,confirmed=false,replace=false}={}){
  if(confirmed!==true)throw Error('Explicit local draft confirmation required');
  const {k,row,grant,slot,p}=await financeContext(selection),draftSlot=slot+'Draft';
  input=checkedFinanceInput(input,p.selection,p.data);
  if(row[draftSlot]&&replace!==true)throw Error('Existing finance draft; confirm replacement explicitly');
  const draft={id:crypto.randomUUID(),selection:p.selection,input,basisHash:await digest(p.data),createdAt:now()};
  const sealed=await seal(k,row,draftSlot,draft);
  await mutate(db,owner,current=>{
   if(!stillCurrent(current,row,grant,k))throw localDenied();
   return {...current,[draftSlot]:sealed,revision:current.revision+1,maxObserved:now()};
  });
  return {id:draft.id,localOnly:true,postingAuthorized:false};
 }
 async function readFinanceDraft(selection){
  const {k,row,grant,slot,p}=await financeContext(selection),draftSlot=slot+'Draft';
  if(!row[draftSlot])return null;
  const d=await unseal(k,row,draftSlot,row[draftSlot]);
  if(!same(d.selection,selection))throw Error('A draft for a different fiscal year/month exists; reopen that selection');
  const status=d.basisHash===await digest(p.data)?'current':'conflict';
  await mutate(db,owner,current=>{if(!stillCurrent(current,row,grant,k))throw localDenied();return {...current,maxObserved:now()};});
  return {...d,status,localOnly:true,postingAuthorized:false};
 }
 // A reconnect rechecks actual saved data using an authenticated, signed
 // server snapshot. A changed book/month is retained for review, not overwritten.
 async function reviewFinanceDraft({selection,getSession,transport,confirmed=false}={}){
  if(confirmed!==true)throw Error('Explicit reconnect review required');
  await downloadFinance({selection,getSession,transport,confirmed:true});
  const draft=await readFinanceDraft(selection);
  return draft?{...draft,status:draft.status==='current'?'ready-for-online-review':'conflict',postingAuthorized:false,paymentAuthorized:false}:null;
 }
 async function discardFinanceDraft({selection,confirmed=false}={}){
  if(confirmed!==true)throw Error('Explicit discard confirmation required');
  const {k,row,grant,slot}=await financeContext(selection),draftSlot=slot+'Draft';
  if(!row[draftSlot])return false;
  const draft=await unseal(k,row,draftSlot,row[draftSlot]);
  if(!same(draft.selection,selection))throw Error('Open the exact saved draft selection first');
  await mutate(db,owner,current=>{if(!stillCurrent(current,row,grant,k))throw localDenied();return {...current,[draftSlot]:null,revision:current.revision+1,maxObserved:now()};});
  return true;
 }
 // Attendance basis is obtained through the authenticated same-origin server, then
 // protected by the device's encrypted grant. The replay server verifies its HMAC.
 function checkAttendanceBasis(basis,grant,selection){
  if(!basis||basis.schema!=='smss-v47-offline-class-attendance-basis-v1'||!own(basis.scope,scope)||
     !same(basis.selection,selection)||selection.classId!==grant.selection.classId||
     !/^\d{4}-\d{2}-\d{2}$/.test(selection.date)||basis.evidence?.role!==grant.role||
     !Array.isArray(basis.evidence?.studentIds)||!same([...basis.evidence.studentIds].sort(),grant.students.map(s=>s.id).sort())||
     !Array.isArray(basis.evidence.previous)||!same(basis.evidence.previous.map(x=>x.studentId),basis.evidence.studentIds)||
     basis.evidence.previous.some(x=>x.present!==null&&typeof x.present!=='boolean')||
     !Number.isSafeInteger(basis.issuedAt)||!Number.isSafeInteger(basis.expiresAt)||basis.issuedAt>now()+CLOCK_SKEW_MS||
     basis.expiresAt<=now()||basis.expiresAt<=basis.issuedAt||!(/^[a-f0-9]{64}$/.test(basis.signature)))throw localDenied();
  return basis;
 }
 async function prepareClassAttendance({selection,getSession,transport,confirmed=false}={}){
  if(confirmed!==true||typeof transport?.classAttendanceBasis!=='function')throw Error('Explicit attendance preparation required');
  const before=await session(getSession),{k,row,grant}=await reportState(true);
  const basis=checkAttendanceBasis(await transport.classAttendanceBasis({scope,selection},before.token),grant,selection);
  if((await session(getSession)).token!==before.token)throw localDenied();
  const sealed=await seal(k,row,'classAttendanceBasis',basis);
  await mutate(db,owner,current=>{
   if(!stillCurrent(current,row,grant,k))throw localDenied();
   return {...current,classAttendanceBasis:sealed,classAttendanceSerial:grant.serial,revision:current.revision+1,maxObserved:now()};
  });
  return basis;
 }
 async function cachedClassAttendance(){
  const {k,row,grant}=await reportState(true);
  if(!row.classAttendanceBasis||row.classAttendanceSerial!==grant.serial)return null;
  const basis=await unseal(k,row,'classAttendanceBasis',row.classAttendanceBasis);
  checkAttendanceBasis(basis,grant,basis.selection);
  await mutate(db,owner,current=>{if(!stillCurrent(current,row,grant,k))throw localDenied();return {...current,maxObserved:now()};});
  return basis;
 }
 async function marksCatalog({getSession,transport}={}){
  if(typeof transport?.marksCatalog!=='function')throw Error('Online marks catalogue required');
  const before=await session(getSession),{k,row,grant}=await reportState(true);
  const subjects=checkedMarksCatalog(await transport.marksCatalog({scope,classId:grant.selection.classId},before.token),grant);
  if((await session(getSession)).token!==before.token)throw localDenied();
  await mutate(db,owner,current=>{if(!stillCurrent(current,row,grant,k))throw localDenied();return {...current,maxObserved:now()};});
  return subjects;
 }
 async function prepareMarks({selection,getSession,transport,confirmed=false}={}){
  if(confirmed!==true||typeof transport?.marksCatalog!=='function')throw Error('Explicit marks download required');
  const before=await session(getSession),{k,row,grant}=await reportState(true),sel=marksSelection(selection,grant.selection.classId);
  const subjects=checkedMarksCatalog(await transport.marksCatalog({scope,classId:sel.classId},before.token),grant),subject=subjects.find(s=>s.id===sel.subjectId);
  const admin=grant.role==='school_admin',request=admin?transport.adminMarksBasis:transport.teacherMarksBasis;
  if(!subject||typeof request!=='function')throw localDenied();
  const basis=await request({scope,selection:sel},before.token),packet={basis,module:admin?'admin-marks':'marks',subjectName:subject.name};
  checkedMarksPacket(packet,grant,{now:now(),skew:CLOCK_SKEW_MS});
  if((await session(getSession)).token!==before.token)throw localDenied();
  const sealed=await seal(k,row,'marksBasis',packet);
  await mutate(db,owner,current=>{if(!stillCurrent(current,row,grant,k))throw localDenied();return {...current,marksBasis:sealed,marksSerial:grant.serial,revision:current.revision+1,maxObserved:now()};});
  return packet;
 }
 async function cachedMarks(){
  const {k,row,grant}=await reportState(true);
  if(!row.marksBasis||row.marksSerial!==grant.serial)return null;
  const packet=await unseal(k,row,'marksBasis',row.marksBasis);
  checkedMarksPacket(packet,grant,{now:now(),skew:CLOCK_SKEW_MS});
  await mutate(db,owner,current=>{if(!stillCurrent(current,row,grant,k))throw localDenied();return {...current,maxObserved:now()};});
  return packet;
 }
 async function refresh({selection,getSession,transport,enroll=false,confirmEnrollment=false}={}){
  selection=checkedSelection(selection);const k=requireKey();
  if(enroll&&confirmEnrollment!==true)throw Error('Explicit private-device enrollment required');
  if(!transport?.grant)throw Error('Device transport required');
  let s;try{s=await session(getSession);}catch(e){if(e.code==='unauthenticated')await suspend();throw e;}
  const row=await read(db,owner);if(!row||row.revoking||row.revokedLocally)throw localDenied();
  const issuedAt=Math.max(now(),row.lastProofAt+1);
  if(issuedAt-now()>CLOCK_SKEW_MS)throw requireOnline();
  // Persist unique increasing proof time before issuing; no password or token persisted.
  const pending=await mutate(db,owner,current=>{
   if(!current||current.revoking||current.revokedLocally||current.revision!==row.revision||current.lastProofAt!==row.lastProofAt)throw Error('Device changed in another tab');
   return {...current,lastProofAt:issuedAt,revision:current.revision+1};
  });
  const body={schema:DEVICE_REQUEST,action:enroll?'enroll':'renew',scope,deviceId:pending.deviceId,publicKey:pending.publicKey,selection,issuedAt,nonce:crypto.randomUUID()};
  const proof=asHex(await crypto.subtle.sign({name:'ECDSA',hash:'SHA-256'},pending.privateKey,textBytes(body)));
  let grant;
  try{grant=await transport.grant({...body,proof},s.token);}
  catch(e){if(['permission-denied','unauthenticated','failed-precondition'].includes(e?.code))await suspend();throw e;}
  try{
   const check=await session(getSession);if(check.token!==s.token)throw localDenied();
   const verified=await verifiedGrant(grant,scope,pending,serverPublicKey),localTime=now();
   if(!same(verified.selection,selection)||verified.serial<=pending.serverSerial||Math.abs(verified.issuedAt-localTime)>CLOCK_SKEW_MS||verified.expiresAt<=localTime)throw localDenied();
   const sealed=await seal(k,pending,'grant',grant);if(k!==requireKey())throw localDenied();
   await mutate(db,owner,current=>{
    if(!current||current.revision!==pending.revision||current.lastProofAt!==issuedAt)throw Error('Device changed while verifying');
    return {...current,grant:sealed,classAttendanceBasis:null,classAttendanceSerial:null,marksBasis:null,marksSerial:null,cards:null,cardsSerial:null,admit:null,admitSerial:null,salary:null,salarySerial:null,accounting:null,accountingSerial:null,blocked:false,revision:current.revision+1,serverSerial:verified.serial,maxObserved:localTime,clockBase:localTime,serverBase:verified.issuedAt};
   });
   return directory();
  }catch(e){await suspend().catch(()=>{});throw e;}
 }
 async function revoke({getSession,transport,confirmed=false}={}){
  if(confirmed!==true||!transport?.revoke)throw Error('Explicit device revocation required');
  // Lock this local copy before attempting server revocation; if offline it
  // stays suspended and can later be revoked online. Never remove drafts.
  requireKey();
  const pending=await mutate(db,owner,row=>{if(!row)throw localDenied();return {...row,blocked:true,revoking:true,revision:row.revision+1};});
  const s=await session(getSession),result=await transport.revoke({scope,confirmed:true},s.token);
  if(result?.revoked!==true)throw Error('Device revocation unconfirmed');
  await mutate(db,owner,row=>{if(!row||row.deviceId!==pending.deviceId||!row.revoking||!row.blocked)throw localDenied();return {...row,revoking:false,revokedLocally:true,grant:null,classAttendanceBasis:null,classAttendanceSerial:null,marksBasis:null,marksSerial:null,report:null,reportSerial:null,cards:null,cardsSerial:null,admit:null,admitSerial:null,salary:null,salarySerial:null,accounting:null,accountingSerial:null,salaryDraft:null,accountingDraft:null,revision:row.revision+1};});
  locked=true;key=null;db.close();
  return {revoked:true};
 }
 return Object.freeze({directory,prepareClassAttendance,cachedClassAttendance,marksCatalog,prepareMarks,cachedMarks,profileProof,downloadReport,cachedReport,downloadCards,cachedCards,downloadFinance,cachedFinance,saveFinanceDraft,readFinanceDraft,reviewFinanceDraft,discardFinanceDraft,refresh,suspend,revoke,lock(){locked=true;key=null;db.close();}});
}
