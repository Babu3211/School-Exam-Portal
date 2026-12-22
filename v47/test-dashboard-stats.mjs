import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {loadVerifiedSchoolStats,dashboardStatsText,DASHBOARD_STATS_COLLECTIONS,createForegroundStatsGate,DASHBOARD_FOREGROUND_INTERVAL_MS} from './dashboard-stats.mjs';
const schoolId='300160003',uid='user1',counts={students:384,staff:23,subjects:12,exams:6,members:27,activeMembers:24};
const make=(role,memberOverride={})=>{
 const member={schoolId,uid,role,active:true,...memberOverride};
 const calls=[];
 const context={
  schoolId,uid,role,
  readDocument:async path=>path==='schools/'+schoolId?{id:schoolId,active:true}:path==='schools/'+schoolId+'/members/'+uid?member:null,
  readCount:async(name,{activeOnly=false}={})=>{calls.push({name,activeOnly});return activeOnly?counts.activeMembers:counts[name]},
  assertSession:()=>{}
 };
 return {context,calls};
};
const admin=make('school_admin');
const a=await loadVerifiedSchoolStats(admin.context);
assert.deepEqual(DASHBOARD_STATS_COLLECTIONS,['students','staff','subjects','exams']);
assert.equal(a.students,384);assert.equal(a.activeMembers,24);
assert.equal(admin.calls.length,6);
assert.match(dashboardStatsText(a),/Active Memberships \(not online\): 24/);
const viewer=make('viewer');
const v=await loadVerifiedSchoolStats(viewer.context);
assert.equal(v.members,undefined);assert.equal(viewer.calls.length,4);
assert.doesNotMatch(dashboardStatsText(v),/Accounts|Memberships/);
await assert.rejects(loadVerifiedSchoolStats(make('viewer',{role:'teacher'}).context),/changed/);
await assert.rejects(loadVerifiedSchoolStats({...viewer.context,readCount:async()=>-1}),/Invalid school count/);
await assert.rejects(loadVerifiedSchoolStats({...admin.context,readCount:async(name,{activeOnly=false}={})=>activeOnly?999:counts[name]}),/Invalid active membership/);
await assert.rejects(loadVerifiedSchoolStats({...admin.context,assertSession:()=>{throw Error('logout')}}),/logout/);
let revoked=false;
await assert.rejects(loadVerifiedSchoolStats({...admin.context,readCount:async(name)=>{revoked=true;return counts[name]},assertSession:()=>{if(revoked)throw Error('auth switched')}}),/auth switched/);
const html=readFileSync(new URL('./index.html',import.meta.url),'utf8');
const src=readFileSync(new URL('./dashboard-console.mjs',import.meta.url),'utf8');
assert.match(html,/id="dashboardStats"/);
assert.match(html,/id="dashboardRefreshStats" disabled/);
assert.match(src,/loadVerifiedSchoolStats\(/);
assert.match(src,/api\.getCountFromServer\(query\)/);
assert.match(src,/verifySchoolSession/);
assert.match(src,/if\(!await enforceSchoolIdle\(auth,authSdk\)\)/);
assert.match(src,/void refreshStats\(\)/);
assert.match(src,/statsRequest\+\+/);
for(const id of ['students','staff','subjects','exams','members','activeMembers'])assert.match(html,new RegExp('data-metric="'+id+'"'));
assert.match(html,/data-admin-metric hidden/);
assert.match(src,/function resetMetricCards\(\)/);
assert.match(src,/function showMetricCards\(stats\)/);
assert.match(src,/if\(adminOnly&&stats\.role!=='school_admin'\)/);
assert.match(src,/resetMetricCards\(\);\$\('dashboardStats'\)\.textContent/);
assert.match(src,/showMetricCards\(loaded\)/);
console.log('PASS V47 dashboard counts: verified tenant, role-limited members, session revocation, no online-user claims');

const foreground=createForegroundStatsGate(60_000);
const a0={schoolId,uid,now:100_000,visible:true};
foreground.seed(a0);
assert.equal(foreground.shouldRefresh({...a0,now:110_000}),false,'No immediate duplicate queries');
assert.equal(foreground.shouldRefresh({...a0,now:200_000,visible:false}),false,'No background polling');
assert.equal(foreground.shouldRefresh({...a0,now:160_000}),true,'Foreground after throttle refreshes');
assert.equal(foreground.shouldRefresh({...a0,now:160_001}),false,'Focus and visibility events deduplicated');
assert.equal(foreground.shouldRefresh({...a0,uid:'other',now:160_002}),true,'New session is separately scoped');
foreground.reset();
assert.equal(foreground.shouldRefresh({...a0,now:160_003}),true,'Logout clears previous session');
assert.throws(()=>createForegroundStatsGate(0),/interval/);
assert.equal(foreground.shouldRefresh({...a0,now:NaN}),false);
assert.match(src,/window\.addEventListener\('focus'/);
assert.match(src,/refreshOnForeground\(\)/);
assert.match(src,/foregroundStatsGate\.reset\(\)/);
assert.match(src,/foregroundStatsGate\.seed\(/);

{
 const {loadPrimaryAssessmentCounts}=await import('./dashboard-assessment-counts.mjs');
 const {context}=make('school_admin');let calls=[];
 const args={...context,readCount:async(name,filters)=>{calls.push([name,filters]);return name==='cdc_observations'?5:0}};
 const a=await loadPrimaryAssessmentCounts(args);
 assert.equal(a.observations,5);assert.equal(a.indicatorBlocks,0);assert.equal(a.officialAssessmentApproved,false);
 assert.deepEqual(calls,[['cdc_observations',{schoolId,academicYear:'2083'}],['cdc_serofero_indicators',{schoolId,academicYear:'2083'}]]);
 await assert.rejects(loadPrimaryAssessmentCounts({...args,role:'viewer'}),/School Admin/);
 await assert.rejects(loadPrimaryAssessmentCounts({...args,readDocument:make('teacher').context.readDocument}),/role changed/);
 await assert.rejects(loadPrimaryAssessmentCounts({...args,readCount:async()=>-1}),/Invalid assessment count/);
 let stale=false;
 await assert.rejects(loadPrimaryAssessmentCounts({...args,readCount:async()=>{stale=true;return 0},assertSession:()=>{if(stale)throw Error('Stale')}}),/Stale/);
 assert.match(html,/id="assessmentOverview" hidden/);
 assert.match(src,/resetAssessmentCounts\(\)/);
 assert.match(src,/api\.where\('schoolId','==',filters\.schoolId\)/);
 assert.match(src,/api\.where\('academicYear','==',filters\.academicYear\)/);
 console.log('PASS school-admin assessment counts: scoped year, separate record categories, role and stale-session guards');
}

{
 const {loadPrimaryAssessmentClassCounts}=await import('./dashboard-assessment-counts.mjs');
 const {context}=make('school_admin');const calls=[];
 const args={...context,readCount:async(name,f)=>{calls.push([name,f]);return name==='cdc_observations'?3:1}};
 const result=await loadPrimaryAssessmentClassCounts(args);
 assert.equal(result.rows.length,5);assert.equal(calls.length,10);assert.equal(result.rows[4].observations,3);
 assert.ok(calls.every(([,f])=>f.schoolId===schoolId&&f.academicYear==='2083'&&f.classNames.length===10));
 assert.equal(result.officialAssessmentApproved,false);
 await assert.rejects(loadPrimaryAssessmentClassCounts({...args,role:'viewer'}),/School Admin/);
 await assert.rejects(loadPrimaryAssessmentClassCounts({...args,readCount:async()=>-1}),/Invalid assessment count/);
 let changed=false;await assert.rejects(loadPrimaryAssessmentClassCounts({...args,readCount:async()=>{changed=true;return 0},assertSession:()=>{if(changed)throw Error('changed')}}),/changed/);
 assert.match(html,/id="assessmentClassLoad"/);assert.match(src,/loadPrimaryAssessmentClassCounts\(/);
 assert.match(html,/data-required-role="school_admin"[^>]*href="\.\/primary-assessment\.html#portfolioArea"/);
}

{
 const {loadDashboardClassCounts}=await import('./dashboard-stats.mjs');
 const {SCHOOL_CLASSES}=await import('./class-catalog.mjs');
 const {context}=make('school_admin');
 const readDocument=async path=>{
  if(path==='schools/'+schoolId)return {id:schoolId,active:true,rosterManifestMode:'ready'};
  if(path.includes('/class_roster_manifests/')){const classId=path.split('/').at(-1);return {schoolId,classId,version:1,ids:classId==='1'?['p1','p2']:classId==='6'?['p3']:[]}}
  return context.readDocument(path);
 };
 const data=await loadDashboardClassCounts({...context,readDocument});
 assert.equal(data.rows.length,SCHOOL_CLASSES.length);assert.equal(data.total,3);assert.equal(data.rows.find(r=>r.classId==='1').students,2);
 assert.doesNotMatch(JSON.stringify(data),/p1|p2|p3/);
 assert.equal(await loadDashboardClassCounts(context),null);
 await assert.rejects(loadDashboardClassCounts({...context,role:'viewer'}),/Roster role/);
 await assert.rejects(loadDashboardClassCounts({...context,readDocument:async path=>path.endsWith('/6')?{schoolId,classId:'6',version:1,ids:['p1']}:readDocument(path)}),/duplicate/);
 await assert.rejects(loadDashboardClassCounts({...context,readDocument:async path=>path.endsWith('/6')?null:readDocument(path)}),/verification/);
 console.log('PASS class chart: trusted roster counts only, missing/duplicate rejected, no viewer roster access');
}

{
 const {assessmentClassChart}=await import('./dashboard-assessment-counts.mjs');
 const data={academicYear:'2083',readOnly:true,officialAssessmentApproved:false,rows:Array.from({length:5},(_,i)=>({grade:String(i+1),observations:i*2,indicatorBlocks:i}))};
 const chart=assessmentClassChart(data);
 assert.equal(chart[0].observationPercent,0);assert.equal(chart[4].observationPercent,100);assert.equal(chart[4].indicatorPercent,50);
 assert.throws(()=>assessmentClassChart({...data,officialAssessmentApproved:true}),/Verified/);
 assert.throws(()=>assessmentClassChart({...data,rows:data.rows.slice(1)}),/Verified/);
 assert.throws(()=>assessmentClassChart({...data,rows:data.rows.map(r=>({...r,observations:-1}))}),/Invalid/);
 assert.match(html,/id="assessmentClassChart" hidden/);assert.match(src,/clearAssessmentChart\(\)/);
 console.log('PASS assessment chart uses same five verified class aggregates, no fabricated student completion or grades');
}

assert.match(html,/id="dashboardClassBars" class="analytics-bars"/);assert.match(html,/id="assessmentIndicatorChartRows" class="analytics-bars"/);assert.match(src,/bar\.style\.height=\(count\?Math\.max\(3,pct\):0\)/);const analyticsCss=readFileSync(new URL('./dashboard-layout.css',import.meta.url),'utf8');assert.match(analyticsCss,/linear-gradient\(180deg,#75b7ff,#1769d2\)/);assert.match(analyticsCss,/\.verified-school \.analytics-bar-track\{height:142px/);console.log('PASS V46 vertical analytics chart style and separated assessment record measures');

assert.match(html,/id="dashboardActiveClassCount"/);
assert.match(html,/id="dashboardCurrentAttendance"/);
assert.match(html,/id="dashboardResultPanel"/);
assert.ok(html.indexOf('aria-label="Quick Menu"')<html.indexOf('id="dashboardMetricCards"'));
assert.match(html,/href="\.\/subject-manager\.html"/);assert.match(html,/hidden data-school-module[^>]*href="\.\/marks-entry\.html#settingsCreateArea"/);
assert.match(html,/Question Paper Builder<small class="tile-state">Not released/);
assert.match(src,/dashboardActiveClassCount.*String\(rows.length\)/);
console.log('PASS V46 dashboard source order and retained V47 scope gates');

{
 const {loadViewerDashboardClassCounts}=await import('./dashboard-stats.mjs');
 const {SCHOOL_CLASSES}=await import('./class-catalog.mjs');
 const {context}=make('viewer');const calls=[];
 const args={...context,readClassCount:async f=>{calls.push(f);return f.classId==='1'?2:f.classId==='9'?3:0}};
 const result=await loadViewerDashboardClassCounts(args);
 assert.equal(result.total,5);assert.equal(result.rows.length,SCHOOL_CLASSES.length);assert.equal(result.explicitActiveRecords,true);
 assert.equal(calls.length,SCHOOL_CLASSES.length);assert.ok(calls.every(f=>f.schoolId===schoolId&&f.active===true));
 await assert.rejects(loadViewerDashboardClassCounts({...args,role:'school_admin'}),/Viewer aggregate/);
 await assert.rejects(loadViewerDashboardClassCounts({...args,readClassCount:async()=>-1}),/Invalid class count/);
 await assert.rejects(loadViewerDashboardClassCounts({...args,readDocument:make('teacher').context.readDocument}),/role changed/);
 let stale=false;await assert.rejects(loadViewerDashboardClassCounts({...args,readClassCount:async()=>{stale=true;return 1},assertSession:()=>{if(stale)throw Error('stale')}}),/stale/);
 assert.match(src,/loadViewerDashboardClassCounts\(/);
 console.log('PASS Viewer V46-style class chart: count-only school-scoped active records, role and stale-session checks; no roster IDs');
}

// Spark read reduction: initial/manual refresh remains immediate, foreground bursts are deduplicated.
assert.equal(DASHBOARD_FOREGROUND_INTERVAL_MS,1_800_000);
const sparkGate=createForegroundStatsGate();sparkGate.seed(a0);
for(let ms=1;ms<1_800_000;ms+=1000)assert.equal(sparkGate.shouldRefresh({...a0,now:a0.now+ms}),false);
assert.equal(sparkGate.shouldRefresh({...a0,now:a0.now+1_800_000}),true);
assert.equal(sparkGate.shouldRefresh({...a0,now:a0.now+1_800_001}),false);
assert.match(src,/dashboardRefreshStats'\)\.onclick=\(\)=>\{void refreshStats\(\)\}/);
assert.match(src,/if\(document\.hidden\|\|workspaceFrame\|\|workspaceNativeDispose\|\|!verified\|\|!auth\?\.currentUser\|\|\$\('dashboardRefreshStats'\)\.disabled\)return/);
assert.equal((src.match(/void showRecentActivity\(\)/g)??[]).length,1);
assert.match(src,/new IntersectionObserver/);assert.match(src,/workObserver\.observe\(\$\('schoolWorkProgress'\)\)/);
assert.match(src,/workSession=selected;stopWorkObserver\(\)/);assert.match(src,/sessionStartedAt=null;workSession=null;stopWorkObserver\(\)/);
console.log('PASS Spark dashboard request controls: immediate manual refresh, thirty-minute foreground dedupe, one activity read, near-viewport progress and observer cleanup');

{
 const {context}=make('school_admin');
 let checks=0,release,started=[];
 const hold=new Promise(resolve=>{release=resolve});
 const pending=loadVerifiedSchoolStats({...context,
  readDocument:async path=>{checks++;return context.readDocument(path)},
  readCount:async(name,{activeOnly=false}={})=>{started.push(activeOnly?'activeMembers':name);await hold;return counts[activeOnly?'activeMembers':name]}
 });
 // All six independent queries must start before any of their results return.
 await new Promise(resolve=>setImmediate(resolve));
 const concurrent=started.length,initialChecks=checks;
 release();
 const actual=await pending;
 assert.equal(concurrent,6);assert.equal(initialChecks,2);assert.equal(checks,4);
 assert.equal(actual.activeMembers,24);assert.equal(actual.members,27);
 let changed=false;
 await assert.rejects(loadVerifiedSchoolStats({...context,readCount:async(name,{activeOnly=false}={})=>{changed=true;return counts[activeOnly?'activeMembers':name]},readDocument:async path=>{const row=await context.readDocument(path);return changed&&path.includes('/members/')?{...row,role:'viewer'}:row}}),/membership changed/);
 console.log('PASS dashboard parallel count batch: six concurrent aggregates, two fresh session verifications, role change rejected');
}

// Verified dashboard results are prepared off-DOM, then committed once per list.
assert.match(src,/const classBars=document\.createDocumentFragment\(\)/);
assert.match(src,/classBars\.append\(item\);\s*\}\s*assertSession\(\);\$\('dashboardClassBars'\)\.replaceChildren\(classBars\)/);
assert.match(src,/check\(\);for\(const \[target,fragment\] of Object\.entries\(assessmentFragments\)\)\$\(target\)\.replaceChildren\(fragment\)/);
assert.match(src,/\$\('assessmentClassRows'\)\.replaceChildren\(assessmentRows\);\s*\$\('assessmentClassChart'\)\.hidden=false/);
assert.match(src,/fragment\.append\(li\)\}\s*check\(\);\$\(target\)\.replaceChildren\(fragment\)/);
assert.match(src,/check\(\);\$\('dashboardResultBars'\)\.replaceChildren\(resultBars\)/);
for(const target of ['dashboardClassBars','assessmentClassRows','dashboardResultBars'])assert.ok(!src.includes("$('"+target+"').append("));
console.log('PASS batched dashboard charts and work lists: session guard before commit, no per-row live insertion');
