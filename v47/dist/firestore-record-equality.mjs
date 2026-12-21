// Exact read-only Firestore record comparison. Do not loosen the separate
// JSON-only mark/settings validation. Firestore Timestamp is not a plain map.
const plain=v=>v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const timestamp=v=>v!==null&&typeof v==='object'&&typeof v.toMillis==='function'&&Number.isSafeInteger(v.seconds)&&Number.isInteger(v.nanoseconds)&&v.nanoseconds>=0&&v.nanoseconds<1000000000;
export function sameFirestoreRecord(a,b){
 if(timestamp(a)||timestamp(b))return timestamp(a)&&timestamp(b)&&a.seconds===b.seconds&&a.nanoseconds===b.nanoseconds;
 if(a instanceof Date||b instanceof Date)return a instanceof Date&&b instanceof Date&&Number.isFinite(a.getTime())&&a.getTime()===b.getTime();
 if(a===null||b===null)return a===b;
 if(typeof a!==typeof b)return false;
 if(typeof a==='number')return Number.isFinite(a)&&Number.isFinite(b)&&a===b;
 if(typeof a==='boolean'||typeof a==='string')return a===b;
 if(typeof a!=='object')return false;
 if(Array.isArray(a)||Array.isArray(b))return Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&Array.from({length:a.length},(_,i)=>i).every(i=>Object.hasOwn(a,i)&&Object.hasOwn(b,i)&&sameFirestoreRecord(a[i],b[i]));
 if(!plain(a)||!plain(b))return false;
 const keys=Object.keys(a);
 return keys.length===Object.keys(b).length&&keys.every(k=>Object.hasOwn(b,k)&&sameFirestoreRecord(a[k],b[k]));
}
