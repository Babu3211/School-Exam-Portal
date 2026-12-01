// Generate an isolated, hosting-only cutover bundle. No deploy or credentials.
// The checked-in policy is intentionally inactive. Only an independently
// reviewed live policy plus actual signed APK bytes can make a release bundle.
import {readFileSync,mkdirSync,writeFileSync,copyFileSync,lstatSync,realpathSync} from 'node:fs';
import {resolve,join,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {validatePolicy} from './update-policy.mjs';
const here=dirname(fileURLToPath(import.meta.url));
export function buildUpdateHosting({policy,apkBytes,output}){
 const verified=validatePolicy(policy);
 if(!verified)throw Error('Verified active production update policy required');
 if(!Buffer.isBuffer(apkBytes)||apkBytes.length<1024||apkBytes.length>100*1024*1024||apkBytes[0]!==0x50||apkBytes[1]!==0x4b||createHash('sha256').update(apkBytes).digest('hex')!==verified.sha256)throw Error('APK bytes must match reviewed SHA256');
 // Require a new output directory. Never overwrite the repository, old hosting,
 // or a previous cutover bundle, even if a caller supplies its path.
 const out=resolve(output);mkdirSync(out,{recursive:false,mode:0o700});
 const publicDir=join(out,'public');mkdirSync(publicDir,{mode:0o700});
 const files=['required-update.html','required-update.mjs','update-policy.mjs'];
 for(const name of files)copyFileSync(join(here,name),join(publicDir,name));
 copyFileSync(join(here,'required-update.html'),join(publicDir,'index.html'));
 copyFileSync(join(here,'cutover-service-worker.js'),join(publicDir,'sw.js'));
 writeFileSync(join(publicDir,'update-policy.json'),JSON.stringify(policy,null,2)+'\n');
 const config={hosting:{site:'exam-portal-smss-95016',public:'public',ignore:['**/.*','**/node_modules/**'],headers:[{source:'**',headers:[{key:'Cache-Control',value:'no-store, no-cache, must-revalidate'},{key:'X-Content-Type-Options',value:'nosniff'}]}],rewrites:[{source:'**',destination:'/required-update.html'}]}};
 // No Firestore, Functions, Storage, indexes or V47 production changes.
 writeFileSync(join(out,'firebase.json'),JSON.stringify(config,null,2)+'\n');
 return {output:out,site:config.hosting.site,versionCode:verified.versionCode,sha256:verified.sha256,deployPerformed:false};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){
 if(process.argv.length!==5)throw Error('Usage: node build-update-hosting.mjs REVIEWED_POLICY.json VERIFIED.apk NEW_OUTPUT_DIRECTORY');
 const [, ,policyPath,apkPath,output]=process.argv;
 console.log(JSON.stringify(buildUpdateHosting({policy:JSON.parse(readFileSync(policyPath,'utf8')),apkBytes:readFileSync(apkPath),output})));
}
