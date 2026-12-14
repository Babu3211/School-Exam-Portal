import assert from 'node:assert/strict';
import {mkdtempSync,readFileSync,readdirSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {createHash} from 'node:crypto';
import {buildUpdateHosting} from './build-update-hosting.mjs';
const root=mkdtempSync(join(tmpdir(),'smss-cutover-test-'));
const apk=Buffer.alloc(2048);apk.write('PK');
const policy={schema:1,active:true,productionVerified:true,deviceUpgradeVerified:true,portal:'https://smss-exam-portal-v47.web.app/',versionCode:470002,apk:'https://github.com/Babu3211/School-Exam-Portal/releases/download/v47-android-470002/SMSS-Exam-Portal-V47.apk',sha256:createHash('sha256').update(apk).digest('hex')};
try{
 const out=join(root,'bundle');
 assert.throws(()=>buildUpdateHosting({policy:{...policy,active:false},apkBytes:apk,output:out}));
 assert.throws(()=>buildUpdateHosting({policy,apkBytes:Buffer.alloc(2048),output:out}));
 assert.equal(readdirSync(root).length,0);
 const result=buildUpdateHosting({policy,apkBytes:apk,output:out});
 assert.equal(result.deployPerformed,false);
 const conf=JSON.parse(readFileSync(join(out,'firebase.json'),'utf8'));
 assert.deepEqual(Object.keys(conf),['hosting']);assert.equal(conf.hosting.site,'exam-portal-smss-95016');
 assert.deepEqual(readdirSync(join(out,'public')).sort(),['index.html','required-update.html','required-update.mjs','sw.js','update-policy.json','update-policy.mjs']);
 assert.equal(conf.hosting.rewrites[0].destination,'/required-update.html');
 assert.throws(()=>buildUpdateHosting({policy,apkBytes:apk,output:out}));
 console.log('PASS isolated hosting-only cutover bundle; inactive policy and checksum mismatch refused; no deploy');
}finally{rmSync(root,{recursive:true,force:true})}
