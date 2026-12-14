// Observed document operations are NOT exact billable quota.
// https://firebase.google.com/docs/firestore/monitor-usage
// https://cloud.google.com/monitoring/api/metrics_gcp_d_h
export const projectId='smss-exam-portal-v47';
export const sourceProjectId='exam-portal-smss-95016';
function requireKnownProject(id){if(id!==projectId&&id!==sourceProjectId)throw Error('Exact SMSS observation project required');}
export const resourceType='firestore.googleapis.com/Database';
export const metrics=Object.freeze({reads:'firestore.googleapis.com/document/read_ops_count',writes:'firestore.googleapis.com/document/write_ops_count',deletes:'firestore.googleapis.com/document/delete_ops_count'});
const dayFormat=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const parts=n=>Object.fromEntries(dayFormat.formatToParts(new Date(n)).filter(x=>x.type!=='literal').map(x=>[x.type,x.value]));
export function pacificDayWindow(now){
 const end=Date.parse(now);
 if(!Number.isFinite(end))throw Error('Invalid observation time');
 const date=parts(end);
 const candidates=[7,8].map(h=>Date.UTC(+date.year,+date.month-1,+date.day,h)).filter(n=>{const p=parts(n);return p.year===date.year&&p.month===date.month&&p.day===date.day&&p.hour==='00'&&p.minute==='00'});
 if(candidates.length!==1||candidates[0]>end)throw Error('Pacific midnight unavailable');
 return {startTime:new Date(candidates[0]).toISOString(),endTime:new Date(end).toISOString(),timeZone:'America/Los_Angeles'};
}
export function summarizeObservedMetric({metric,window,series,expectedProject=projectId}){
 requireKnownProject(expectedProject);
 if(!Object.values(metrics).includes(metric)||!Array.isArray(series)||series.length>100)throw Error('Unexpected metric inventory');
 const start=Date.parse(window.startTime),end=Date.parse(window.endTime);
 if(!Number.isFinite(start)||!Number.isFinite(end)||start>end||end-start>26*3600000)throw Error('Invalid time interval');
 let total=0,pointCount=0,newest=null;
 const seen=new Set();
 for(const s of series){
  const labels=s.resource?.labels;
  if(s.metric?.type!==metric||s.resource?.type!==resourceType||labels?.project_id!==expectedProject||labels?.database_id!=='(default)'||s.metricKind!=='DELTA'||s.valueType!=='INT64'||!Array.isArray(s.points))throw Error('Unexpected metric scope or type');
  const key=JSON.stringify([Object.entries(labels).sort(),Object.entries(s.metric.labels??{}).sort()]);
  for(const p of s.points){
   const a=Date.parse(p.interval?.startTime),b=Date.parse(p.interval?.endTime),n=p.value?.int64Value;
   // Monitoring list intervals are end-time based. Ignore intervals crossing
   // midnight rather than pretending their full value belongs to this day.
   if(!Number.isFinite(a)||!Number.isFinite(b)||b<=a||b>end||b<=start||typeof n!=='string'||!/^(0|[1-9]\d*)$/.test(n)||!Number.isSafeInteger(Number(n)))throw Error('Invalid metric point');
   const id=key+'|'+a+'|'+b;if(seen.has(id))throw Error('Duplicate metric point');seen.add(id);
   if(seen.size>100000)throw Error('Metric point cap');
   if(a<start)continue;
   pointCount++;total+=Number(n);if(!Number.isSafeInteger(total))throw Error('Metric total overflow');
   newest=newest===null?b:Math.max(newest,b);
  }
 }
 return {observed:pointCount?total:null,pointCount,latestPointEnd:newest===null?null:new Date(newest).toISOString(),completeBillingEvidence:false};
}
export function summarizeSparkObservedUsage({window,results,expectedProject=projectId}){
 requireKnownProject(expectedProject);
 const limits={reads:50000,writes:20000,deletes:20000};
 const operations=Object.fromEntries(Object.keys(limits).map(k=>{
  const v=results[k];if(!v||!(v.observed===null||Number.isSafeInteger(v.observed)&&v.observed>=0))throw Error('Missing observation');
  return [k,{...v,freeDailyLimit:limits[k],observedAtOrAboveLimit:v.observed===null?null:v.observed>=limits[k]}];
 }));
 return {projectId:expectedProject,database:'(default)',window,operations,metricVisibilityDelaySeconds:240,
  actualBillableUsageVerified:false,liveQuotaVerified:false,remainingQuota:null,publicationAuthorized:false,writeAuthorized:false};
}
