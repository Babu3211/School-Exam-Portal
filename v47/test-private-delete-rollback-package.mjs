import assert from 'node:assert/strict';
import {mkdtemp,rm,readFile,writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {randomBytes} from 'node:crypto';
import {writePrivateDeleteBackup,readPrivateDeleteBackup} from '../src/v47/private-delete-rollback-package.mjs';
const dir=await mkdtemp(join(tmpdir(),'v47-rollback-')),file=join(dir,'private.enc'),key=randomBytes(32);
class Stamp{constructor(seconds,nanoseconds){this.seconds=seconds;this.nanoseconds=nanoseconds}toMillis(){return this.seconds*1000+this.nanoseconds/1e6}}
const args={file,key,makeTimestamp:(s,n)=>new Stamp(s,n)};
try{
 const packageData={schoolId:'44331122',changes:[{before:{name:'Synthetic Ram',date:new Date(123),stamp:new Stamp(123,456),entries:[null,true,20]},after:null}]};
 assert.deepEqual(await writePrivateDeleteBackup({...args,packageData}),{verified:true,encrypted:true});
 assert.deepEqual(await readPrivateDeleteBackup(args),packageData);
 assert.equal((await readFile(file)).includes(Buffer.from('Synthetic Ram')),false);
 await assert.rejects(writePrivateDeleteBackup({...args,packageData}),/EEXIST/);
 await assert.rejects(readPrivateDeleteBackup({...args,key:randomBytes(32)}));
 const bytes=await readFile(file);bytes[bytes.length-1]^=1;await writeFile(file,bytes);
 await assert.rejects(readPrivateDeleteBackup(args));
 await assert.rejects(writePrivateDeleteBackup({...args,file:join(dir,'unsupported.enc'),packageData:{bad:Infinity}}),/Unsupported/);
 console.log('PASS encrypted rollback package: private exclusive file, timestamp precision, wrong key and tamper denied');
}finally{await rm(dir,{recursive:true,force:true})}
