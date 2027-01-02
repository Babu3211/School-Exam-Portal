// Experimental, not imported by any portal or production build. Only synthetic data is permitted
// until trusted-device authorization, expiry, recovery and the actual module adapters are reviewed.
const encoder = new TextEncoder(), decoder = new TextDecoder('utf-8', {fatal: true});
const VAULT_DB = 'smss-v47-offline-draft-vault-experimental-v1', MAX_BYTES = 512 * 1024, MAX_DRAFTS = 100;
const own = (x, key) => Object.hasOwn(x, key);
const random = n => crypto.getRandomValues(new Uint8Array(n));
const hex = data => [...new Uint8Array(data)].map(n => n.toString(16).padStart(2, '0')).join('');
function scopeOf(scope) {
  const {schoolId, uid} = scope || {};
  if (typeof schoolId !== 'string' || !/^[0-9]{5,20}$/.test(schoolId) ||
      typeof uid !== 'string' || !uid || uid.length > 128 || /[\u0000-\u001f]/.test(uid)) throw Error('Invalid draft owner');
  return {schoolId, uid};
}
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
  if (!draft || !['marks','attendance'].includes(draft.module) || !own(draft,'basis') || !own(draft,'payload') ||
      draft.basis === null || typeof draft.basis !== 'object' || Array.isArray(draft.basis)) throw Error('Only reviewed academic draft envelopes are supported');
  // Snapshot is immutable, and caller cannot choose the id or owner. Future module-specific
  // validation must require precise roster, settings and record revisions; this does not authorize Save.
  const id = crypto.randomUUID(), copy = JSON.parse(decoder.decode(encodeJSON({basis:draft.basis,payload:draft.payload})));
  return {schema:1,id,scope,module:draft.module,createdAt:Date.now(),...copy};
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
  return Object.freeze({
    async add(draft) {
      const checked=draftOf(draft,scope), activeKey=requireKey();
      const sealed=await seal(activeKey,owner,checked.id,checked);
      if (activeKey!==requireKey())throw Error('Draft vault is locked');
      // add, never put: no overwriting another operation, and no success until IDB commits.
      await addBounded(db,{owner,id:checked.id,...sealed});
      return checked.id;
    },
    async list() {
      const activeKey=requireKey();
      const rows=await transaction(db,'drafts','readonly',s=>s.getAll(ownerRange(owner),MAX_DRAFTS+1));
      if(rows.length>MAX_DRAFTS)throw Error('Unexpected vault size');
      const drafts=[];
      for (const row of rows) {
        const value=await unseal(activeKey,owner,row.id,row);
        if (value.schema!==1||value.id!==row.id||value.scope?.schoolId!==scope.schoolId||value.scope?.uid!==scope.uid)throw Error('Draft vault owner mismatch');
        drafts.push(value);
      }
      if (activeKey!==requireKey())throw Error('Draft vault is locked');
      return drafts.sort((a,b)=>a.createdAt-b.createdAt||a.id.localeCompare(b.id));
    },
    lock(){locked=true;key=null;db.close();}
    // No delete, replay, or server upload in this experimental vault.
  });
}
