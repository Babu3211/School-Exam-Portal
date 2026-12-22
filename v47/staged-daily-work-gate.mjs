// Daily-work staged Hosting is distinct from full production certification.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>JSON.parse(readFileSync(p,'utf8'));
export function selectRuns(data,sha){
 assert.match(sha,/^[a-f0-9]{40}$/);
 const find=name=>{
  const rows=data.workflow_runs.filter(r=>r.name===name&&r.head_sha===sha&&r.head_branch==='smss-v47-multischool-work'&&r.event==='push'&&r.status==='completed'&&r.run_attempt===1&&Number.isSafeInteger(r.id)&&r.path?.startsWith('.github/workflows/'));
  assert.equal(rows.length,1,'Require exactly one completed same-head first-attempt '+name);
  return rows[0];
 };
 const full=find('V47 Full Verification (No Deployment)'),browser=find('V47 real browser emulator E2E (No Deployment)');
 assert.ok(['success','failure'].includes(full.conclusion));
 assert.equal(browser.conclusion,'success');
 return [full.id,browser.id];
}
export function requireJobs(full,browser){
 const require=(data,name)=>{
  const rows=data.jobs.filter(j=>j.name===name);
  assert.equal(rows.length,1,'Expected exact job '+name);
  assert.equal(rows[0].status,'completed');assert.equal(rows[0].conclusion,'success');
 };
 require(full,'full-v47');require(browser,'chromium-two-schools');
 // The full release gate remains independent and is intentionally NOT certified here.
}
export function firstRelease(r){
 assert.deepEqual(r,{project:'smss-exam-portal-v47',channel:'live',prior:null,previousHttpStatus:404,firstRelease:true},'Staged path only allows first live release with no prior version');
}
export function updateRelease(r){
 assert.deepEqual(Object.keys(r).sort(),['channel','firstRelease','previousHttpStatus','prior','project'].sort());
 assert.equal(r.project,'smss-exam-portal-v47');assert.equal(r.channel,'live');
 assert.equal(r.previousHttpStatus,200);assert.equal(r.firstRelease,false);
 assert.ok(r.prior&&typeof r.prior==='object','Verified previous version required');
 assert.deepEqual(Object.keys(r.prior).sort(),['release','version']);
 assert.match(r.prior.release,/^sites\/smss-exam-portal-v47\/(?:channels\/live\/)?releases\/[A-Za-z0-9_-]+$/);
 assert.match(r.prior.version,/^sites\/smss-exam-portal-v47\/versions\/[A-Za-z0-9_-]+$/);
}
export function schoolEvidence(log){
 const get=prefix=>{const lines=log.split('\n').filter(l=>l.startsWith(prefix));assert.equal(lines.length,1,'Missing or ambiguous '+prefix);return JSON.parse(lines[0].slice(prefix.length))};
 const auth=get('MEMBER AUTH COVERAGE: ');
 for(const role of ['school_admin','teacher','viewer']){assert.ok(auth.active[role]>0);assert.equal(auth.active[role],auth.enabledAuthByRole[role])}
 for(const key of ['invalid','activeMissingAuth','activeDisabledAuth','authUnaccounted'])assert.equal(auth[key],0);
 assert.ok(log.includes('ROSTER MODE: ready'));
 for(const cls of ['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))])assert.equal(get('COMPACT ROSTER CLASS '+cls+': ').exactManifest,true);
 const settings=get('SETTINGS COVERAGE (configured scopes only, not required curriculum): ');
 for(const key of ['invalidSubjectRecords','unscopedSettings','orphanSettings'])assert.equal(settings[key],0);
 let configured=0,missing=0;
 for(const cls of Object.values(settings.coverage))for(const term of ['1st','2nd','final']){
  const scope=cls.terms[term];assert.equal(scope.invalid,0);assert.equal(scope.duplicate,0);configured+=scope.valid;missing+=scope.missing;
 }
 assert.ok(configured>0,'At least one configured Mark Entry scope required');
 assert.ok(log.includes('AUDIT COMPLETE: target school only; no writes;'));
 console.log('STAGED school evidence: active Auth matches, exact ready rosters, '+configured+' configured and '+missing+' missing subject-term settings. Only configured scopes can save; Admin must confirm and add missing settings. No live role sign-in, quota capacity or publication certified.');
}
// A distinct limited Hosting update for the explicitly activated school.
export function adminInternalSchoolEvidence(log){
 schoolEvidence(log);
 const prefix='INTERNAL SAVE STATUS: ',rows=log.split('\n').filter(l=>l.startsWith(prefix));
 assert.equal(rows.length,1,'Exact internal Save status required');
 assert.deepEqual(JSON.parse(rows[0].slice(prefix.length)),{schoolId:'300160003',active:true,ready:true,freezeClear:true,adminEnabled:true,teacherDisabled:true},'School Admin Save must be active and direct Teacher Save must remain disabled');
 console.log('Verified limited Admin internal ledger scope; no official publication or Teacher direct Save approval.');
}
// Admin and assigned-Teacher direct Main Ledger Save, both explicitly enabled for the activated school.
export function teacherInternalSchoolEvidence(log){
 schoolEvidence(log);
 const prefix='INTERNAL SAVE STATUS: ',rows=log.split('\n').filter(l=>l.startsWith(prefix));
 assert.equal(rows.length,1,'Exact internal Save status required');
 assert.deepEqual(JSON.parse(rows[0].slice(prefix.length)),{schoolId:'300160003',active:true,ready:true,freezeClear:true,adminEnabled:true,teacherDisabled:false},'School Admin Save and assigned-Teacher direct Save must both be explicitly enabled, with no Term freeze');
 console.log('Verified Admin and assigned-Teacher internal Main Ledger scope; no official publication approval.');
}
const args=process.argv.slice(2);
if(args[0]==='--select')console.log(selectRuns(read(args[1]),args[2]).join(' '));
else if(args[0]==='--jobs')requireJobs(read(args[1]),read(args[2]));
else if(args[0]==='--first-release')firstRelease(read(args[1]));
else if(args[0]==='--update-release')updateRelease(read(args[1]));
else if(args[0]==='--school')schoolEvidence(readFileSync(args[1],'utf8'));
else if(args[0]==='--admin-internal-school')adminInternalSchoolEvidence(readFileSync(args[1],'utf8'));
else if(args[0]==='--teacher-internal-school')teacherInternalSchoolEvidence(readFileSync(args[1],'utf8'));
else if(args[0]==='--self-test'){
 const sha='a'.repeat(40),common={head_sha:sha,head_branch:'smss-v47-multischool-work',event:'push',status:'completed',run_attempt:1,path:'.github/workflows/test.yml'};
 const f={...common,id:1,name:'V47 Full Verification (No Deployment)',conclusion:'failure'},b={...common,id:2,name:'V47 real browser emulator E2E (No Deployment)',conclusion:'success'};
 assert.deepEqual(selectRuns({workflow_runs:[f,b]},sha),[1,2]);
 for(const bad of [{...b,head_sha:'b'.repeat(40)},{...b,conclusion:'failure'},{...b,run_attempt:2},{...b,status:'in_progress'}])assert.throws(()=>selectRuns({workflow_runs:[f,bad]},sha));
 const job=name=>({name,status:'completed',conclusion:'success'});
 requireJobs({jobs:[job('full-v47')]},{jobs:[job('chromium-two-schools')]});
 assert.throws(()=>requireJobs({jobs:[{...job('full-v47'),conclusion:'failure'}]},{jobs:[job('chromium-two-schools')]}));
 assert.throws(()=>requireJobs({jobs:[job('full-v47')]},{jobs:[]}));
 const first={project:'smss-exam-portal-v47',channel:'live',prior:null,previousHttpStatus:404,firstRelease:true};
 firstRelease(first);assert.throws(()=>firstRelease({...first,prior:{version:'old'},firstRelease:false}));assert.throws(()=>firstRelease({...first,project:'exam-portal-smss-95016'}));
 const update={...first,prior:{release:'sites/smss-exam-portal-v47/channels/live/releases/example',version:'sites/smss-exam-portal-v47/versions/example'},previousHttpStatus:200,firstRelease:false};
 updateRelease(update);assert.throws(()=>firstRelease(update));assert.throws(()=>updateRelease(first));
 for(const bad of [{...update,previousHttpStatus:404},{...update,project:'exam-portal-smss-95016'},{...update,prior:{...update.prior,version:'sites/other/versions/example'}},{...update,firstRelease:true},{...update,prior:null}])assert.throws(()=>updateRelease(bad));
 const roles={school_admin:1,teacher:1,viewer:1};
 const auth={active:roles,enabledAuthByRole:roles,invalid:0,activeMissingAuth:0,activeDisabledAuth:0,authUnaccounted:0};
 const terms={'1st':{valid:1,missing:0,duplicate:0,invalid:0},'2nd':{valid:0,missing:1,duplicate:0,invalid:0},final:{valid:0,missing:1,duplicate:0,invalid:0}};
 const settings={invalidSubjectRecords:0,unscopedSettings:0,orphanSettings:0,coverage:{'1':{terms}}};
 const log=(a=auth,s=settings)=>['MEMBER AUTH COVERAGE: '+JSON.stringify(a),'ROSTER MODE: ready',...['ECD','LKG','UKG',...Array.from({length:12},(_,i)=>String(i+1))].map(cls=>'COMPACT ROSTER CLASS '+cls+': {"exactManifest":true}'),'SETTINGS COVERAGE (configured scopes only, not required curriculum): '+JSON.stringify(s),'AUDIT COMPLETE: target school only; no writes;'].join('\n');
 schoolEvidence(log());assert.throws(()=>schoolEvidence(log({...auth,activeMissingAuth:1})));assert.throws(()=>schoolEvidence(log().replace('ROSTER MODE: ready','ROSTER MODE: locked')));assert.throws(()=>schoolEvidence(log(auth,{...settings,orphanSettings:1})));
 const internal={schoolId:'300160003',active:true,ready:true,freezeClear:true,adminEnabled:true,teacherDisabled:true};
 const withInternal=(status=internal)=>log()+'\nINTERNAL SAVE STATUS: '+JSON.stringify(status);
 adminInternalSchoolEvidence(withInternal());
 assert.throws(()=>adminInternalSchoolEvidence(log()));
 for(const key of ['active','ready','freezeClear','adminEnabled','teacherDisabled'])assert.throws(()=>adminInternalSchoolEvidence(withInternal({...internal,[key]:false})));
 assert.throws(()=>adminInternalSchoolEvidence(withInternal({...internal,schoolId:'other'})));
 const teacherOn={...internal,teacherDisabled:false};
 teacherInternalSchoolEvidence(withInternal(teacherOn));
 assert.throws(()=>teacherInternalSchoolEvidence(withInternal(internal)),'Teacher mode requires the Teacher flag on');
 assert.throws(()=>adminInternalSchoolEvidence(withInternal(teacherOn)),'Admin-only mode still refuses an enabled Teacher flag');
 for(const key of ['active','ready','freezeClear','adminEnabled'])assert.throws(()=>teacherInternalSchoolEvidence(withInternal({...teacherOn,[key]:false})));
 assert.throws(()=>teacherInternalSchoolEvidence(withInternal({...teacherOn,schoolId:'other'})));
 assert.throws(()=>teacherInternalSchoolEvidence(log()));
 console.log('PASS exact staged daily-work evidence, no prior-release overwrite, Auth/roster/Settings fail-closed guards');
}else throw Error('Explicit staged evidence operation required');
