import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareOperatorPublicationPackets} from './server-operator-publication-packets.mjs';
const schoolId='12345',school={collection:()=>({orderBy(){return this},limit(){return this},select(){return this}})};
let reads=0;
const db={doc:path=>{assert.equal(path,'schools/'+schoolId);return school},runTransaction:async(fn,opts)=>{assert.deepEqual(opts,{readOnly:true});return fn({get:async ref=>{reads++;return ref===school?{exists:true,data:()=>({id:schoolId,active:true,rosterManifestMode:'ready'})}:{docs:[]}}})}};
const result=await prepareOperatorPublicationPackets({firestore:db,schoolId});
assert.equal(result.nextDraftId,null);assert.equal(reads,2);assert.equal(result.ready,0);assert.equal(result.inspected,0);assert.equal(result.writeAuthorized,false);assert.equal(result.publicationAuthorized,false);
await assert.rejects(prepareOperatorPublicationPackets({firestore:db,schoolId,maxDrafts:6}),/Bounded/);
const source=readFileSync(new URL('./server-operator-publication-packets.mjs',import.meta.url),'utf8');
assert.match(source,/requirePrivateReview:true/);assert.match(source,/fingerprintConfiguredClassReview\(input\)/);
assert.doesNotMatch(source,/stageTrustedClassMarks|commitTrustedOfficialClassPublication|\.set\(|\.delete\(|\.update\(/);
console.log('PASS operator packets read-only empty inventory, bounded reads and strict review integration');

await assert.rejects(prepareOperatorPublicationPackets({firestore:db,schoolId,afterDraftId:'../other'}),/cursor/);
assert.equal(reads,2,'Invalid inputs must not read Firestore');

const diagnostic=readFileSync(new URL('./diagnostics/check-operator-publication-packets.mjs',import.meta.url),'utf8');
const pure=readFileSync(new URL('./server-github-publication-approval-request.mjs',import.meta.url),'utf8');
assert.match(diagnostic,/server-github-publication-approval-request\.mjs/);
assert.doesNotMatch(diagnostic,/from ['"]\.\.\/server-github-publication-approval\.mjs/);
assert.doesNotMatch(pure,/executeReviewedOperatorPacket|stageTrustedClassMarks|commitTrustedOfficialClassPublication|runTransaction|firebase-admin/);
assert.match(source,/matching_current_pointer_no_new_request/);
console.log('PASS read-only approval request generation has no executor import; matching pointer blocks a new request');
