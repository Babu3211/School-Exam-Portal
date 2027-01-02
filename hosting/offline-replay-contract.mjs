// Shared, data-only contract for the experimental V47 offline replay. No network or storage side effects.
export const REPLAY_SCHEMA = 'smss-v47-offline-receipt-v1';
const UID = /^[A-Za-z0-9_-]{1,128}$/, SCHOOL = /^[0-9]{5,20}$/, UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const MAX_BYTES = 512 * 1024, encoder = new TextEncoder();
const plain = x => !!x && typeof x === 'object' && !Array.isArray(x) && [Object.prototype,null].includes(Object.getPrototypeOf(x));
const fields = (x,keys) => plain(x) && Object.keys(x).sort().join(',') === [...keys].sort().join(',');
export function checkedScope(x) {
  if (!fields(x,['schoolId','uid']) || !SCHOOL.test(x.schoolId) || typeof x.schoolId!=='string' || typeof x.uid!=='string' || !UID.test(x.uid)) throw Error('Invalid draft owner');
  return {schoolId:x.schoolId,uid:x.uid};
}
export function canonicalJson(value, depth=0) {
  if (depth>32) throw Error('Draft nesting exceeds limit');
  if (value===null || typeof value==='boolean' || typeof value==='string' || (typeof value==='number' && Number.isFinite(value))) return JSON.stringify(value);
  if (Array.isArray(value)) return '['+value.map(v=>canonicalJson(v,depth+1)).join(',')+']';
  if (!plain(value)) throw Error('Draft must contain finite plain JSON');
  return '{'+Object.keys(value).sort().map(k=>JSON.stringify(k)+':'+canonicalJson(value[k],depth+1)).join(',')+'}';
}
export function checkedDraft(draft) {
  if (!fields(draft,['schema','id','scope','module','createdAt','basis','payload']) || draft.schema!==1 || typeof draft.id!=='string' || !UUID.test(draft.id) ||
      !['marks','attendance','admin-marks','class-attendance','profile-edit'].includes(draft.module) || !Number.isSafeInteger(draft.createdAt) || draft.createdAt<0 || !plain(draft.basis) || !plain(draft.payload)) throw Error('Invalid academic draft envelope');
  checkedScope(draft.scope);
  const json=canonicalJson(draft);
  if(encoder.encode(json).byteLength>MAX_BYTES)throw Error('Draft exceeds replay size limit');
  return json;
}
export async function draftDigest(draft) {
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256',encoder.encode(checkedDraft(draft))))].map(b=>b.toString(16).padStart(2,'0')).join('');
}
export function receiptMatches(receipt,draft,digest) {
  return fields(receipt,['schema','id','scope','module','digest','committedAt','result']) &&
    receipt.schema===REPLAY_SCHEMA && receipt.id===draft.id && receipt.module===draft.module && /^[a-f0-9]{64}$/.test(digest) && receipt.digest===digest &&
    fields(receipt.scope,['schoolId','uid']) && receipt.scope.schoolId===draft.scope.schoolId && receipt.scope.uid===draft.scope.uid &&
    Number.isSafeInteger(receipt.committedAt) && receipt.committedAt>=0 && plain(receipt.result);
}
