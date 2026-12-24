// Owner-run (Cloud Shell): open or close Online Result publishing for school 300160003.
//   node v47/diagnostics/cloud-shell-v47-online-result-switch.mjs on            preview only
//   node v47/diagnostics/cloud-shell-v47-online-result-switch.mjs on --apply    open
//   node v47/diagnostics/cloud-shell-v47-online-result-switch.mjs off --apply   close
// Writes only schools/300160003.onlineResultPublishingEnabled, and only if the school
// document has not changed since it was read. Opening publishes nothing by itself.
// Closing stops new publishing; already published results stay visible until withdrawn.
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const project='smss-exam-portal-v47',sid='300160003',field='onlineResultPublishingEnabled';
const path='projects/'+project+'/databases/(default)/documents/schools/'+sid;
export const RULE_BLOB='de15aa03f04de1d5e6375f38a0d8a8b449eba92d';
const blob=s=>{const b=Buffer.from(s,'utf8');return createHash('sha1').update('blob '+b.length+'\0').update(b).digest('hex')};
export function readSwitch(doc){
 if(doc?.name!==path||!Number.isFinite(Date.parse(doc.updateTime)))throw Error('Invalid school document');
 const f=doc.fields??{};
 if(f.id?.stringValue!==sid||f.active?.booleanValue!==true)throw Error('Active exact school required');
 if(Object.hasOwn(f,field)&&typeof f[field].booleanValue!=='boolean')throw Error('Invalid existing '+field);
 return {enabled:f[field]?.booleanValue===true,updateTime:doc.updateTime};
}
export async function switchOnlineResult({call,enable,apply=false}){
 if(typeof enable!=='boolean')throw Error('on or off required');
 const release=await call('rules','projects/'+project+'/releases/cloud.firestore');
 const files=(await call('rules',release.rulesetName)).source?.files;
 if(files?.length!==1||blob(files[0].content)!==RULE_BLOB)throw Error('Live Rules are not the reviewed Rules');
 const before=readSwitch(await call('db',path));
 if(!apply||before.enabled===enable)return {before:before.enabled,after:before.enabled,changed:false};
 const q=new URLSearchParams([['updateMask.fieldPaths',field],['currentDocument.updateTime',before.updateTime]]);
 await call('db',path+'?'+q,'PATCH',{fields:{[field]:{booleanValue:enable}}});
 const after=readSwitch(await call('db',path));
 if(after.enabled!==enable)throw Error('Readback failed; do not retry');
 return {before:before.enabled,after:after.enabled,changed:true};
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const [mode,flag,...rest]=process.argv.slice(2);
 if(!['on','off'].includes(mode)||(flag!==undefined&&flag!=='--apply')||rest.length)throw Error('Usage: on|off [--apply]');
 const token=execFileSync('gcloud',['auth','print-access-token'],{encoding:'utf8'}).trim();
 const call=async(service,p,method='GET',body)=>{
  const r=await fetch((service==='rules'?'https://firebaserules.googleapis.com/v1/':'https://firestore.googleapis.com/v1/')+p,{method,redirect:'error',signal:AbortSignal.timeout(30000),
   headers:{Authorization:'Bearer '+token,'x-goog-user-project':project,'Content-Type':'application/json'},...(body?{body:JSON.stringify(body)}:{})});
  if(!r.ok)throw Error(service+' '+method+' HTTP '+r.status+'; nothing more was written');
  return r.json();
 };
 const r=await switchOnlineResult({call,enable:mode==='on',apply:flag==='--apply'});
 console.log('ONLINE RESULT PUBLISHING, school '+sid+': '+(r.after?'ON':'OFF')+(r.changed?' (changed and verified)':r.before===(mode==='on')?' (already so, nothing written)':' (PREVIEW ONLY, run again with --apply)'));
}
