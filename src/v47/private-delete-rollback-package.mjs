// Encrypted, exact-change rollback package. Local maintenance tooling only.
// No public artifacts, logs, credentials, upload or automatic restoration.
import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';
import {open,readFile,lstat} from 'node:fs/promises';
const magic=Buffer.from('SMSS-V47-DELETE-BACKUP-1\n');
const limit=12*1024*1024;
const plain=v=>v!==null&&typeof v==='object'&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null);
const timestamp=v=>v&&typeof v==='object'&&typeof v.toMillis==='function'&&Number.isSafeInteger(v.seconds)&&Number.isInteger(v.nanoseconds)&&v.nanoseconds>=0&&v.nanoseconds<1000000000;
function encode(v,depth=0){
 if(depth>40)throw Error('Unsupported rollback record depth');
 const recur=x=>encode(x,depth+1);
 if(v===null||typeof v==='string'||typeof v==='boolean'||typeof v==='number'&&Number.isFinite(v))return ['value',v];
 if(timestamp(v))return ['timestamp',v.seconds,v.nanoseconds];
 if(v instanceof Date&&Number.isFinite(v.getTime()))return ['date',v.getTime()];
 if(Array.isArray(v)&&Object.keys(v).length===v.length)return ['array',v.map(recur)];
 if(plain(v))return ['map',Object.keys(v).sort().map(k=>[k,recur(v[k])])];
 throw Error('Unsupported Firestore rollback value');
}
function decode(v,makeTimestamp,depth=0){
 if(depth>40||!Array.isArray(v))throw Error('Invalid rollback record');
 const recur=x=>decode(x,makeTimestamp,depth+1);
 const [type,x,y]=v;
 if(type==='value'&&v.length===2&&(x===null||typeof x==='string'||typeof x==='boolean'||typeof x==='number'&&Number.isFinite(x)))return x;
 if(type==='timestamp'&&v.length===3&&Number.isSafeInteger(x)&&Number.isInteger(y)&&y>=0&&y<1000000000&&typeof makeTimestamp==='function')return makeTimestamp(x,y);
 if(type==='date'&&v.length===2&&Number.isFinite(x))return new Date(x);
 if(type==='array'&&v.length===2&&Array.isArray(x))return x.map(recur);
 if(type==='map'&&v.length===2&&Array.isArray(x)&&x.every(e=>Array.isArray(e)&&e.length===2&&typeof e[0]==='string')&&new Set(x.map(e=>e[0])).size===x.length)return Object.fromEntries(x.map(([k,a])=>[k,recur(a)]));
 throw Error('Unsupported rollback record encoding');
}
function keyCheck(key){if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Private 32-byte rollback key required')}
export async function writePrivateDeleteBackup({file,key,packageData,makeTimestamp}){
 keyCheck(key);
 const payload=Buffer.from(JSON.stringify(encode(packageData)),'utf8');
 if(payload.length>limit)throw Error('Rollback package exceeds local bound');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(magic);
 const encrypted=Buffer.concat([cipher.update(payload),cipher.final()]);
 const bytes=Buffer.concat([magic,iv,cipher.getAuthTag(),encrypted]);
 // Exclusive create: never overwrite a prior rollback file, never use
 // a public workflow artifact or a plaintext intermediate.
 const fd=await open(file,'wx',0o600);
 try{await fd.writeFile(bytes);await fd.sync()}finally{await fd.close()}
 const roundtrip=await readPrivateDeleteBackup({file,key,makeTimestamp});
 if(JSON.stringify(encode(roundtrip))!==JSON.stringify(encode(packageData)))throw Error('Rollback backup readback mismatch');
 return {verified:true,encrypted:true};
}
export async function readPrivateDeleteBackup({file,key,makeTimestamp}){
 keyCheck(key);
 const meta=await lstat(file);
 if(!meta.isFile()||meta.isSymbolicLink()||(meta.mode&0o077)!==0||meta.size>limit+128)throw Error('Private rollback file required');
 const bytes=await readFile(file);
 if(bytes.length<=magic.length+28||!bytes.subarray(0,magic.length).equals(magic))throw Error('Invalid rollback package');
 const n=magic.length,decipher=createDecipheriv('aes-256-gcm',key,bytes.subarray(n,n+12));
 decipher.setAAD(magic);decipher.setAuthTag(bytes.subarray(n+12,n+28));
 const payload=Buffer.concat([decipher.update(bytes.subarray(n+28)),decipher.final()]);
 return decode(JSON.parse(payload.toString('utf8')),makeTimestamp);
}
