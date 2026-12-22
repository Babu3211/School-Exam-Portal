import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {switchOnlineResult,readSwitch} from './cloud-shell-v47-online-result-switch.mjs';
const path='projects/smss-exam-portal-v47/databases/(default)/documents/schools/300160003',field='onlineResultPublishingEnabled';
const rules=readFileSync(new URL('../firestore.rules',import.meta.url),'utf8');
const school=(extra={},updateTime='2026-12-22T00:00:00.000000Z')=>({name:path,updateTime,fields:{id:{stringValue:'300160003'},active:{booleanValue:true},...extra}});
// Fake Firestore REST: applies only masked fields, only when updateTime matches.
function server(doc,{content=rules,race=false}={}){
 const writes=[];
 return {writes,call:async(service,p,method='GET',body)=>{
  if(service==='rules')return p.endsWith('/releases/cloud.firestore')?{rulesetName:'projects/smss-exam-portal-v47/rulesets/x'}:{source:{files:[{content}]}};
  if(method==='GET'){const d=structuredClone(doc);if(race)doc.updateTime='2026-12-22T00:00:09.000000Z';return d}
  const q=new URLSearchParams(p.split('?')[1]);assert.equal(p.split('?')[0],path);
  if(q.get('currentDocument.updateTime')!==doc.updateTime)throw Error('HTTP 400');
  writes.push({mask:q.getAll('updateMask.fieldPaths'),body});
  for(const f of q.getAll('updateMask.fieldPaths'))doc.fields[f]=body.fields[f];
  doc.updateTime='2026-12-22T00:00:05.000000Z';return doc;
 }};
}
let s=server(school());
assert.deepEqual(await switchOnlineResult({call:s.call,enable:true}),{before:false,after:false,changed:false});assert.equal(s.writes.length,0);
assert.deepEqual(await switchOnlineResult({call:s.call,enable:true,apply:true}),{before:false,after:true,changed:true});
assert.deepEqual(s.writes,[{mask:[field],body:{fields:{[field]:{booleanValue:true}}}}]);
assert.equal((await switchOnlineResult({call:s.call,enable:true,apply:true})).changed,false);assert.equal(s.writes.length,1);
assert.deepEqual(await switchOnlineResult({call:s.call,enable:false,apply:true}),{before:true,after:false,changed:true});
s=server(school(),{race:true});await assert.rejects(switchOnlineResult({call:s.call,enable:true,apply:true}),/400/);assert.equal(s.writes.length,0);
s=server(school(),{content:'other'});await assert.rejects(switchOnlineResult({call:s.call,enable:true,apply:true}),/reviewed Rules/);assert.equal(s.writes.length,0);
assert.throws(()=>readSwitch(school({active:{booleanValue:false}})));assert.throws(()=>readSwitch(school({[field]:{stringValue:'true'}})));
assert.throws(()=>readSwitch({...school(),name:path+'x'}));
console.log('PASS Online Result switch: preview by default, one masked field, changed-document and Rules-drift refusal, on/off/no-op');
