// Offline release compatibility check. Run on the OLD installed release APK
// and the actual NEW signed release APK, never on a debug/preview build.
// No signing keys or credentials are read, and no APK is installed or uploaded.
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
export function parseIdentity(badging,signature){
 const packageLine=badging.split('\n').find(l=>l.startsWith('package: '))||'';
 const id=packageLine.match(/\bname='([^']+)'/)?.[1];
 const version=packageLine.match(/\bversionCode='(\d+)'/)?.[1];
 const signers=[...signature.matchAll(/^Signer #\d+ certificate SHA-256 digest: ([0-9a-f:]+)\s*$/gmi)].map(m=>m[1].replace(/:/g,'').toLowerCase()).sort();
 if(!id||!version||!signers.length||signers.some(s=>!/^([0-9a-f]{64})$/.test(s)))throw Error('Cannot establish APK identity and signing certificate');
 return {id,version:BigInt(version),signers};
}
export function verifyUpgrade(oldApk,newApk){
 const expected='com.smss.examportal';
 if(oldApk.id!==expected||newApk.id!==expected)throw Error('Original SMSS application ID required');
 if(newApk.version<=oldApk.version)throw Error('New versionCode must be greater than installed APK');
 if(JSON.stringify(oldApk.signers)!==JSON.stringify(newApk.signers))throw Error('Signing certificate mismatch; do not distribute as update');
 return true;
}
function inspect(file){
 const run=(cmd,args)=>execFileSync(cmd,args,{encoding:'utf8',maxBuffer:1024*1024});
 return parseIdentity(run('aapt',['dump','badging',file]),run('apksigner',['verify','--print-certs',file]));
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [oldFile,newFile]=process.argv.slice(2);
 if(!oldFile||!newFile)throw Error('Usage: node verify-apk-upgrade.mjs OLD.apk NEW.apk');
 verifyUpgrade(inspect(oldFile),inspect(newFile));
 console.log('PASS: existing SMSS package, increased versionCode and identical signing certificates. Device upgrade testing still required.');
}
