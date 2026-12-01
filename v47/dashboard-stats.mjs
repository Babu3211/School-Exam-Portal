// V47 read-only dashboard aggregates, scoped to an independently verified school.
// Active membership is NOT equivalent to users online or currently logged in.
import {SCHOOL_CLASSES} from './class-catalog.mjs';
import {verifySchoolSession} from './verified-school-session.mjs';
export const DASHBOARD_STATS_COLLECTIONS=Object.freeze(['students','staff','subjects','exams']);
export async function loadVerifiedSchoolStats({schoolId,uid,role,readDocument,readCount,assertSession}){
 if(typeof readDocument!=='function'||typeof readCount!=='function'||typeof assertSession!=='function')
  throw new TypeError('Verified school count readers and session check required');
 assertSession();
 const before=await verifySchoolSession({schoolId,uid,readDocument});
 assertSession();
 if(before.role!==role)throw new Error('School membership changed before statistics');
 const collections=[...DASHBOARD_STATS_COLLECTIONS];
 if(role==='school_admin')collections.push('members');
 const values=await Promise.all(collections.map(async name=>{
  assertSession();
  const count=await readCount(name);
  assertSession();
  if(!Number.isSafeInteger(count)||count<0)throw new Error('Invalid school count: '+name);
  return [name,count];
 }));
 assertSession();
 const after=await verifySchoolSession({schoolId,uid,readDocument});
 assertSession();
 if(after.role!==role)throw new Error('School membership changed while loading statistics');
 const result=Object.fromEntries(values);
 if(role==='school_admin'){
  const activeMembers=await readCount('members',{activeOnly:true});
  assertSession();
  if(!Number.isSafeInteger(activeMembers)||activeMembers<0||activeMembers>result.members)
   throw new Error('Invalid active membership count');
  const final=await verifySchoolSession({schoolId,uid,readDocument});
  assertSession();
  if(final.role!==role)throw new Error('School membership changed');
  result.activeMembers=activeMembers;
 }
 return Object.freeze({schoolId,role,...result});
}
export function dashboardStatsText(value){
 if(!value||typeof value!=='object')throw new TypeError('Statistics required');
 const labels=[['students','Students'],['staff','Staff / Teachers'],['subjects','Subjects'],['exams','Exam Terms']];
 if(value.role==='school_admin')labels.push(['members','Accounts'],['activeMembers','Active Memberships (not online)']);
 return labels.map(([key,label])=>{
  const count=value[key];
  if(!Number.isSafeInteger(count)||count<0)throw new TypeError('Invalid dashboard statistic: '+key);
  return label+': '+count;
 }).join(' · ');
}

/**
 * Refresh dashboard aggregates when a verified school tab returns to focus,
 * without polling Firestore in the background. Neither a school ID nor
 * activity data is persisted here. This does NOT count online users.
 */
export const DASHBOARD_FOREGROUND_INTERVAL_MS=5*60_000;
export function createForegroundStatsGate(minIntervalMs=DASHBOARD_FOREGROUND_INTERVAL_MS){
 if(!Number.isSafeInteger(minIntervalMs)||minIntervalMs<1000)
  throw new TypeError('Valid foreground refresh interval required');
 let key=null,at=-1;
 const valid=({schoolId,uid,now})=>typeof schoolId==='string'&&schoolId.length>0&&
  typeof uid==='string'&&uid.length>0&&Number.isFinite(now)&&now>=0;
 return Object.freeze({
  seed(input){
   if(!valid(input))throw new TypeError('Verified school session required');
   key=input.schoolId+'\u0000'+input.uid;at=input.now;
  },
  shouldRefresh(input){
   if(input?.visible!==true||!valid(input))return false;
   const selected=input.schoolId+'\u0000'+input.uid;
   if(selected!==key||input.now<at||input.now-at>=minIntervalMs){
    key=selected;at=input.now;return true;
   }
   return false;
  },
  reset(){key=null;at=-1;}
 });
}

// Reuse the trusted compact active roster; never infer zeros for missing classes.
// The returned UI payload contains counts only, not names or IDs.
export async function loadDashboardClassCounts({schoolId,uid,role,readDocument,assertSession}){
 if(!['school_admin','teacher'].includes(role))throw Error('Roster role required');
 const check=async()=>{assertSession();const session=await verifySchoolSession({schoolId,uid,readDocument});assertSession();if(session.role!==role)throw Error('School role changed')};
 await check();
 const registry=await readDocument('schools/'+schoolId);assertSession();
 if(registry?.id!==schoolId||registry.active!==true||registry.rosterManifestMode!=='ready')return null;
 const seen=new Set();
 const rows=await Promise.all(SCHOOL_CLASSES.map(async classId=>{
  assertSession();const m=await readDocument('schools/'+schoolId+'/class_roster_manifests/'+classId);assertSession();
  if(!m||m.schoolId!==schoolId||m.classId!==classId||!Number.isSafeInteger(m.version)||m.version<1||!Array.isArray(m.ids)||m.ids.length>2000)throw Error('Roster requires verification');
  for(const id of m.ids){if(typeof id!=='string'||!/^[A-Za-z0-9_-]{1,128}$/.test(id)||seen.has(id))throw Error('Invalid or duplicate roster enrollment');seen.add(id)}
  return Object.freeze({classId,students:m.ids.length});
 }));
 if(seen.size>2000)throw Error('Roster inventory exceeds reviewed limit');
 await check();
 return Object.freeze({rows:Object.freeze(rows),total:seen.size,readOnly:true});
}

// Viewer needs the V46-style class chart without receiving compact roster IDs.
// Count explicitly active records only; never present missing active flags as verified enrollment.
export async function loadViewerDashboardClassCounts({schoolId,uid,role,readDocument,readClassCount,assertSession}){
 if(role!=='viewer'||typeof readClassCount!=='function')throw Error('Viewer aggregate required');
 const check=async()=>{assertSession();const session=await verifySchoolSession({schoolId,uid,readDocument});assertSession();if(session.role!==role)throw Error('School role changed')};
 await check();
 const rows=await Promise.all(SCHOOL_CLASSES.map(async classId=>{
  assertSession();const students=await readClassCount({schoolId,classId,active:true});assertSession();
  if(!Number.isSafeInteger(students)||students<0)throw Error('Invalid class count');
  return Object.freeze({classId,students});
 }));
 const total=rows.reduce((n,r)=>n+r.students,0);if(!Number.isSafeInteger(total))throw Error('Invalid total count');
 await check();return Object.freeze({rows:Object.freeze(rows),total,readOnly:true,explicitActiveRecords:true});
}
