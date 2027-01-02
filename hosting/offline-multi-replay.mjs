// Isolated multi-document academic replay helper. Never registered in production.
// Sequential original V47 service transactions see the staged records; an outer
// storage transaction commits all approved documents and receipt together.
// No generic public write facility, unrestricted read or permission override.
import {createHash,createHmac,timingSafeEqual} from 'node:crypto';
import {createBackend} from './backend.mjs';
import * as api from './firestore.mjs';
import {decode,fail} from './values.mjs';
import {canonicalJson,checkedScope,checkedDraft,REPLAY_SCHEMA} from './offline-replay-contract.mjs';
import {privateReceipt} from './offline-academic-replay.mjs';
export const plain=x=>!!x&&typeof x==='object'&&!Array.isArray(x);
export const fields=(x,ks)=>plain(x)&&Object.keys(x).sort().join(',')===[...ks].sort().join(',');
export const same=(a,b)=>canonicalJson(a)===canonicalJson(b);
export const invalid=()=>fail('invalid-argument','Invalid offline academic request');
export const stale=()=>fail('aborted','Offline academic review is stale; reload and review');
export const denied=()=>fail('permission-denied','Active authorized school session required');
const TTL=86400000;
const hash=x=>createHash('sha256').update(x).digest('hex');
export function scopeOf(s){try{return checkedScope(s);}catch{throw invalid();}}
export function draftOf(d,module){try{const digest=hash(checkedDraft(d));if(d.module!==module)throw invalid();return digest;}catch{throw invalid();}}
export function replaySigner({storage,rules,signingKey,allowSchool,now=Date.now,ticketTtlMs=TTL}={},schema){
 if(!storage?.transaction||typeof rules!=='string'||!(signingKey instanceof Uint8Array)||signingKey.byteLength<32||typeof allowSchool!=='function'||!Number.isSafeInteger(ticketTtlMs)||ticketTtlMs<1000||ticketTtlMs>TTL)throw Error('Explicit isolated multi-replay configuration required');
 const secret=Buffer.from(signingKey),sign=b=>createHmac('sha256',secret).update(canonicalJson(b)).digest('hex');
 return {storage,rules,now,
  owner(user,scope){if(user?.auth?.uid!==scope.uid||user.unrestricted===true||allowSchool(scope.schoolId)!==true)throw denied();},
  issue(scope,selection,evidence){const issuedAt=now(),body={schema,scope,selection,evidence,issuedAt,expiresAt:issuedAt+ticketTtlMs};return {...body,signature:sign(body)};},
  verify(basis,scope,selection){
   if(!fields(basis,['schema','scope','selection','evidence','issuedAt','expiresAt','signature'])||basis.schema!==schema||!same(basis.scope,scope)||!same(basis.selection,selection)||!plain(basis.evidence)||!Number.isSafeInteger(basis.issuedAt)||!Number.isSafeInteger(basis.expiresAt)||basis.issuedAt>now()||basis.expiresAt<=basis.issuedAt||basis.expiresAt-basis.issuedAt>TTL||typeof basis.signature!=='string'||!/^[a-f0-9]{64}$/.test(basis.signature))throw invalid();
   const {signature,...body}=basis;if(!timingSafeEqual(Buffer.from(signature,'hex'),Buffer.from(sign(body),'hex')))throw denied();return body;
  },
  fresh(basis,evidence){if(now()>=basis.expiresAt)throw fail('failed-precondition','Offline review expired; retain draft');if(!same(basis.evidence,evidence))throw stale();}
 };
}
// Only named, distinct, non-delete targets, one stage per target. Existing
// service transactions/Rules execute before any storage write. All queries
// are explicitly limited to the selected school/class and predeclared collection.
export function multiStage({rules,tx,now,user,targets=[],queryScope=null}){
 const allowed=new Set(targets),staged=new Map(),versions=new Map();
 const proxy={
  async read(paths){const found=new Map(await tx.read(paths));for(const p of paths)if(staged.has(p))found.set(p,{path:p,data:staged.get(p),version:'staged'});return found;},
  async list(c,q){if(!queryScope||c!==queryScope.collection||staged.size&&[...staged.keys()].some(p=>p.startsWith(c+'/')))throw invalid();return tx.list(c,q);},
  async write(after){for(const [p,d] of after)if(!allowed.has(p)||staged.has(p)||d===null)throw invalid();for(const [p,d] of after)staged.set(p,d);}
 };
 const backend=createBackend({rules,storage:{transaction:(_readOnly,work)=>work(proxy)},now});
 const note=rows=>{for(const r of rows){if(staged.has(r.path))continue;if(typeof r.version!=='string'||!/^[0-9]+$/.test(r.version))throw stale();if(versions.has(r.path)&&versions.get(r.path)!==r.version)throw stale();versions.set(r.path,r.version);}};
 const db=new api.Firestore(async(op,b)=>{
  if(op==='get'){const r=await backend.get(user,b.paths);note(r);return r;}
  if(op==='query'){
   const q=b.query;
   if(!queryScope||q.collection!==queryScope.collection||q.filters?.length!==1||q.filters[0].field?.join('.')!=='class'||q.filters[0].op!=='=='||decode(q.filters[0].value)!==queryScope.classId||q.limit!==101)throw invalid();
   const r=await backend.query(user,q);note(r.docs);return r;
  }
  if(op==='commit'){
   if(!Array.isArray(b.writes)||b.writes.some(w=>w.op!=='verify'&&(!['set','update'].includes(w.op)||!allowed.has(w.path)||staged.has(w.path))))throw invalid();
   return backend.commit(user,b.writes);
  }
  throw invalid();
 });
 const read=async p=>{const r=await api.getDoc(api.doc(db,p));return r.exists()?r.data():null;};
 return {db,read,staged,versions:()=>Object.fromEntries([...versions].sort(([a],[b])=>a<b?-1:a>b?1:0))};
}
export async function activeActor(stage,scope,roles){
 const base='schools/'+scope.schoolId,[school,member]=await Promise.all([stage.read(base),stage.read(base+'/members/'+scope.uid)]);
 if(school?.id!==scope.schoolId||school.active!==true||member?.schoolId!==scope.schoolId||member.uid!==scope.uid||member.active!==true||!roles.includes(member.role))throw denied();
 return {school,actor:Object.freeze({...scope,role:member.role,active:true})};
}
export async function priorReceipt(tx,draft,digest){
 const path=privateReceipt(draft.scope,draft.id),old=(await tx.read([path])).get(path)?.data;
 if(!old)return null;
 if(old.schema!==REPLAY_SCHEMA||old.id!==draft.id||old.module!==draft.module||!same(old.scope,draft.scope)||old.digest!==digest)throw stale();
 return old;
}
export async function commitReceipt(tx,stage,draft,digest,now,result){
 const receipt={schema:REPLAY_SCHEMA,id:draft.id,scope:draft.scope,module:draft.module,digest,committedAt:now(),result};
 await tx.write(new Map([...stage.staged,[privateReceipt(draft.scope,draft.id),receipt]]));return receipt;
}
export function originalError(e){if(e?.name==='FirebaseError')throw e;throw stale();}
