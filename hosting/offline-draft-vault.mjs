// Experimental, not imported by any portal or production build. Only synthetic data is permitted
// until trusted-device authorization, expiry, recovery and the actual module adapters are reviewed.
import {checkedScope,checkedDraft,draftDigest,receiptMatches,canonicalJson} from './offline-replay-contract.mjs';
const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', {fatal: true});
const VAULT_DB = 'smss-v47-offline-draft-vault-experimental-v1', MAX_BYTES = 512 * 1024, MAX_DRAFTS = 100;
const own = (x, key) => Object.hasOwn(x, key);
const random = n => crypto.getRandomValues(new Uint8Array(n));
const hex = data => [...new Uint8Array(data)].map(n => n.toString(16).padStart(2, '0')).join('');
const scopeOf = checkedScope;
async function ownerOf(scope) { return hex(await crypto.subtle.digest('SHA-256', encoder.encode(JSON.stringify(scopeOf(scope))))); }
function passphrase(value) {
  if (typeof value !== 'string' || value.length < 12 || value.length > 1024) throw Error('Use a separate offline-vault passphrase of at least 12 characters');
  return value;
}
async function keyFor(phrase, salt) {
  const material = await crypto.subtle.importKey('raw', encoder.encode(passphrase(phrase)), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey({name:'PBKDF2', hash:'SHA-256', salt, iterations:600000}, material,
    {name:'AES-GCM', length:256}, false, ['encrypt','decrypt']);
}
const aad = (owner, id) => encoder.encode(JSON.stringify(['smss-v47-offline-vault-v1', owner, id]));
function encodeJSON(value) {
  const json = JSON.stringify(value, (_k, v) => {
    if (v === null || ['string','boolean'].includes(typeof v) || (typeof v === 'number' && Number.isFinite(v))) return v;
    if (typeof v === 'object' && (Array.isArray(v) || Object.getPrototypeOf(v) === Object.prototype || Object.getPrototypeOf(v) === null)) return v;
    throw Error('Draft must contain only finite JSON values');
  });
  const bytes = encoder.encode(json);
  if (bytes.byteLength > MAX_BYTES) throw Error('Draft exceeds local size limit');
  return bytes;
}
async function seal(key, owner, id, value) {
  const iv = random(12), ciphertext = await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad(owner,id),tagLength:128}, key, encodeJSON(value));
  return {iv, ciphertext};
}
async function unseal(key, owner, id, row) {
  try {
    return JSON.parse(decoder.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:row.iv,additionalData:aad(owner,id),tagLength:128}, key, row.ciphertext)));
  } catch { throw Error('Draft vault is locked or damaged'); }
}
const req = request => new Promise((resolve,reject) => {request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);});
function dbOpen(name) {
  return new Promise((resolve,reject) => {
    const r = indexedDB.open(name,1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('owners',{keyPath:'owner'});
      r.result.createObjectStore('drafts',{keyPath:['owner','id']});
    };
    let blocked=false;
    r.onsuccess=()=>{if(blocked)r.result.close();else resolve(r.result);};r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error('Draft vault update is blocked by another tab'));};
  });
}
async function transaction(db, name, mode, action) {
  const t = db.transaction(name, mode), done = new Promise((resolve,reject) => {
    t.oncomplete=resolve;t.onabort=()=>reject(t.error || Error('Draft vault transaction aborted'));t.onerror=()=>reject(t.error || Error('Draft vault transaction failed'));
  });
  // Attach failure handler immediately; a request and its transaction can both reject.
  done.catch(()=>{});
  try {const result=await req(action(t.objectStore(name)));await done;return result;}
  catch(error){try{t.abort();}catch{}await done.catch(()=>{});throw error;}
}
const ownerRange = owner => IDBKeyRange.bound([owner,''],[owner,'\uffff']);
function addBounded(db, row) {
  return new Promise((resolve,reject)=>{
    const t=db.transaction('drafts','readwrite',{durability:'strict'}), store=t.objectStore('drafts');
    let full=false;
    t.oncomplete=resolve;
    t.onabort=()=>reject(full?Error('Local pending draft limit reached; preserve existing drafts'):t.error||Error('Draft storage failed'));
    t.onerror=()=>reject(t.error||Error('Draft storage failed'));
    const count=store.count(ownerRange(row.owner));
    count.onsuccess=()=>{
      if(count.result>=MAX_DRAFTS){full=true;t.abort();return;}
      store.add(row);
    };
  });
}
function draftOf(draft, scope) {
  if (!draft || !['marks','attendance','admin-marks','class-attendance','profile-edit'].includes(draft.module) || !own(draft,'basis') || !own(draft,'payload') ||
      draft.basis === null || typeof draft.basis !== 'object' || Array.isArray(draft.basis)) throw Error('Only reviewed academic draft envelopes are supported');
  // Snapshot is immutable, and caller cannot choose the id or owner. Future module-specific
  // validation must require precise roster, settings and record revisions; this does not authorize Save.
  const id = crypto.randomUUID(), copy = JSON.parse(decoder.decode(encodeJSON({basis:draft.basis,payload:draft.payload})));
  const value={schema:1,id,scope,module:draft.module,createdAt:Date.now(),...copy};
  checkedDraft(value);return value;
}
// Atomic settlement never replaces the encrypted draft. No receipt means the operation remains
// pending. An already recorded receipt is immutable and a conflicting outcome is refused.
const bytesEqual=(a,b)=>{
  const x=new Uint8Array(a),y=new Uint8Array(b);return x.length===y.length&&x.every((v,i)=>v===y[i]);
};
function settleRow(db,original,settlement){
  return new Promise((resolve,reject)=>{
    const t=db.transaction('drafts','readwrite',{durability:'strict'}),store=t.objectStore('drafts');
    let result,problem;
    t.oncomplete=()=>resolve(result);
    t.onabort=()=>reject(problem||t.error||Error('Draft settlement failed'));
    t.onerror=()=>reject(t.error||Error('Draft settlement failed'));
    const r=store.get([original.owner,original.id]);
    r.onsuccess=()=>{
      const row=r.result;
      if(!row||!bytesEqual(row.ciphertext,original.ciphertext)||!bytesEqual(row.iv,original.iv)){
        problem=Error('Draft changed before settlement');t.abort();return;
      }
      if(row.settlement){result=row.settlement;return;}
      store.put({...row,settlement});result=settlement;
    };
  });
}
export async function openExperimentalDraftVault({scope,phrase,create=false,dbName=VAULT_DB}={}) {
  if (!globalThis.indexedDB || !globalThis.crypto?.subtle) throw Error('Secure offline storage is unavailable');
  scope=scopeOf(scope);passphrase(phrase);
  const owner=await ownerOf(scope), db=await dbOpen(dbName);
  let key;
  try {
    const existing=await transaction(db,'owners','readonly',s=>s.get(owner));
    if (!existing) {
      if (!create) throw Error('No offline vault exists for this account');
      const salt=random(16);
      key=await keyFor(phrase,salt);
      const proof=await seal(key,owner,'proof',{schema:1,owner});
      await transaction(db,'owners','readwrite',s=>s.add({owner,salt,...proof}));
    } else {
      key=await keyFor(phrase,existing.salt);
      const proof=await unseal(key,owner,'proof',existing);
      if (proof.schema!==1 || proof.owner!==owner) throw Error('Draft vault owner mismatch');
    }
  } catch(error){db.close();throw error;}
  finally{phrase='';}
  let locked=false;
  function requireKey(){if(locked||!key)throw Error('Draft vault is locked');return key;}
  db.onversionchange=()=>{locked=true;key=null;db.close();};
  async function decodeRow(row,activeKey){
    const value=await unseal(activeKey,owner,row.id,row);
    checkedDraft(value);
    if(value.id!==row.id||value.scope.schoolId!==scope.schoolId||value.scope.uid!==scope.uid)throw Error('Draft vault owner mismatch');
    let settlement=null;
    if(row.settlement){
      settlement=await unseal(activeKey,owner,row.id+':settlement',row.settlement);
      const digest=await draftDigest(value);
      if(settlement.kind==='receipt'){
        if(!receiptMatches(settlement.receipt,value,digest))throw Error('Invalid stored sync receipt');
      }else if(settlement.kind!=='review'||settlement.id!==value.id||settlement.digest!==digest||
        !['conflict','expired','denied','invalid'].includes(settlement.reason))throw Error('Invalid stored review state');
    }
    return {draft:value,settlement};
  }
  async function entries(){
    const activeKey=requireKey();
    const rows=await transaction(db,'drafts','readonly',s=>s.getAll(ownerRange(owner),MAX_DRAFTS+1));
    if(rows.length>MAX_DRAFTS)throw Error('Unexpected vault size');
    const all=[];for(const row of rows)all.push(await decodeRow(row,activeKey));
    if(activeKey!==requireKey())throw Error('Draft vault is locked');
    return all.sort((a,b)=>a.draft.createdAt-b.draft.createdAt||a.draft.id.localeCompare(b.draft.id));
  }
  async function record(id,valueFor){
    const activeKey=requireKey();
    const row=await transaction(db,'drafts','readonly',s=>s.get([owner,id]));
    if(!row)throw Error('Unknown local draft');
    const {draft,settlement}=await decodeRow(row,activeKey);
    const digest=await draftDigest(draft),value=valueFor(draft,digest);
    if(settlement){
      if(canonicalJson(settlement)!==canonicalJson(value))throw Error('Draft has a different settlement; retain for review');
      return settlement;
    }
    const sealed=await seal(activeKey,owner,id+':settlement',value);
    if(activeKey!==requireKey())throw Error('Draft vault is locked');
    const stored=await settleRow(db,row,sealed),verified=await unseal(activeKey,owner,id+':settlement',stored);
    if(canonicalJson(verified)!==canonicalJson(value))throw Error('Draft has a different settlement; retain for review');
    return verified;
  }
  return Object.freeze({
    async add(draft) {
      const checked=draftOf(draft,scope), activeKey=requireKey();
      const sealed=await seal(activeKey,owner,checked.id,checked);
      if (activeKey!==requireKey())throw Error('Draft vault is locked');
      // add, never put: no overwriting another operation, and no success until IDB commits.
      await addBounded(db,{owner,id:checked.id,...sealed});
      return checked.id;
    },
    async list(){return (await entries()).map(x=>x.draft);},
    listSyncEntries:entries,
    async confirm(receipt){
      if(!receipt||typeof receipt.id!=='string')throw Error('Missing verified server receipt');
      return record(receipt.id,(draft,digest)=>{
        if(!receiptMatches(receipt,draft,digest))throw Error('Invalid server receipt');
        return {kind:'receipt',receipt};
      });
    },
    async flagForReview(id,reason){
      if(!['conflict','expired','denied','invalid'].includes(reason))throw Error('Invalid review state');
      return record(id,(_draft,digest)=>({kind:'review',id,digest,reason}));
    },
    lock(){locked=true;key=null;db.close();}
    // No delete, server calls, or auto-clear. Preserve every draft and settlement.
  });
}
