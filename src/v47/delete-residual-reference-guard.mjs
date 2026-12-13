// Defense-in-depth: refuse a cascade candidate if a known stable ID
// survives in an inventoried record. This is not inventory completeness,
// a write freeze, a name-based search, or production authorization.
const valid=v=>typeof v==='string'&&/^[A-Za-z0-9_-]{1,128}$/.test(v);
const plain=v=>v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
export function assertNoResidualDeleteReference({schoolId,targetId,records,mutations}){
 if(!valid(targetId)||!Array.isArray(records)||!Array.isArray(mutations))throw Error('Invalid deletion reference audit');
 const prefix='schools/'+schoolId+'/';
 const known=new Map(records.map(r=>[r.path,r]));
 const changes=new Map();
 for(const m of mutations){
  if(!known.has(m.path)||changes.has(m.path)||!['delete','replace'].includes(m.operation)||m.operation==='replace'&&m.data?.schoolId!==schoolId)throw Error('Invalid deletion reference audit mutation');
  changes.set(m.path,m);
 }
 // Stable identifiers in exact scalar fields, map keys, or slash/colon
 // composite identifiers. No substring matching of similar identifiers.
 const matches=s=>typeof s==='string'&&(s===targetId||s.split(/[/:]/).includes(targetId));
 let nodes=0;
 function inspect(value,depth=0){
  if(++nodes>2000000||depth>40)throw Error('Deletion reference audit exceeds safe bound');
  if(typeof value==='string')return matches(value);
  if(value===null||typeof value!=='object')return false;
  if(Array.isArray(value))return value.some(v=>inspect(v,depth+1));
  if(plain(value))return Object.entries(value).some(([key,v])=>matches(key)||inspect(v,depth+1));
  // Recognize Firestore DocumentReference, timestamp and binary/geo scalar.
  if(typeof value.path==='string')return matches(value.path.startsWith(prefix)?value.path.slice(prefix.length):value.path);
  if(value instanceof Date||typeof value.toMillis==='function'||value instanceof Uint8Array||typeof value.latitude==='number'&&typeof value.longitude==='number')return false;
  throw Error('Unrecognized deletion reference value');
 }
 for(const r of records){
  if(!r.path.startsWith(prefix)||r.data?.schoolId!==schoolId)throw Error('Foreign deletion inventory');
  const change=changes.get(r.path);
  if(change?.operation==='delete')continue;
  if(matches(r.path.slice(prefix.length))||inspect(change?.operation==='replace'?change.data:r.data))throw Error('Unresolved stable ID reference; no deletion batch generated');
 }
}
